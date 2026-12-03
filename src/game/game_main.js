import { initGL, resizeCanvas } from '../engine/gl.js';
import { Shaders } from '../engine/shaders.js';
import { PlayerBody } from './character_model.js';
import { InputHandler } from '../engine/input.js';
import { intersectsAABB } from '../engine/collision.js';
import { applyContactDamage } from './combat.js';
import { Level } from './level.js';
import { Player } from './player.js';
import { WeaponSystem } from './weapons.js';
import { GameAudio } from '../engine/audio.js';
import { createEnemy } from './enemy.js';
import { AMMO_RULES, AmmoDrops } from './ammo_drops.js';
import { HealthDrops } from './health_drops.js';
import { PhaseManager } from './phases.js';
import { OBJLoader } from '../engine/obj_loader.js';
import { applyLighting } from '../engine/lighting.js';
import { Helmet } from './helmet.js';
import { WeaponPickups, pickupDistance } from './pickups.js';
import { GAME_CLEAR_COLOR, MENU_CLEAR_COLOR, VIEWMODEL_AMBIENT, VIEWMODEL_LIGHT_SCALE, gameLighting, menuLighting } from './lighting.js';
import { MenuCamera } from './menu_camera.js';
import { MenuController } from './menu.js';
import { DEFAULT_DIFFICULTY, getDifficulty } from './difficulty.js';
import { EndScreens } from './end_screens.js';
import { DEFAULT_SETTINGS, fovRadians, loadSettings, lookSpeedFor, saveSettings } from './settings.js';

export class Game {
    constructor(canvas, ui) {
        this.canvas = canvas;
        this.ui = ui;
        this.state = 'loading';
        this.menuCamera = new MenuCamera();
        this.settings = { ...DEFAULT_SETTINGS };
        this.difficulty = DEFAULT_DIFFICULTY;       // escolhida no menu ao clicar em Jogar
        this.notice = { text: '', remaining: 0 };   // aviso curto na tela (ver notify)
        this.run = { time: 0, kills: 0 };            // resumo da partida para as telas de fim
        this.events = new AbortController();
        this.frame = this.frame.bind(this);
    }

    async init() {
        this.gl = initGL(this.canvas);
        this.programInfo = Shaders.createProgram(this.gl);
        // O menu é montado antes do carregamento dos assets: Jogar fica desabilitado até tudo estar pronto.
        this.settings = loadSettings();
        this.menu = new MenuController(this.ui.menu, {
            settings: this.settings,
            onSettingsChange: settings => this.updateSettings(settings),
            onStart: difficulty => this.start(difficulty),
        });
        if (this.ui.deathScreen && this.ui.victoryScreen) {
            this.endScreens = new EndScreens({ death: this.ui.deathScreen, victory: this.ui.victoryScreen }, {
                onRestart: () => this.restart(),
                onMenu: () => this.backToMenu(),
            });
        }
        this.menu.setLoading(true);
        this.canvas.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            this.fail(new Error('O contexto gráfico foi perdido. Recarregue a página para continuar.'));
        }, { signal: this.events.signal });

        const level = await Level.load(this.gl, new URL('../../assets/map/test_level.json', import.meta.url));
        this.level = level;
        this.player = new Player(level.spawn, new PlayerBody(this.gl));
        this.groundHeightAt = (x, z, y) => this.level.groundHeight(x, z, y);
        this.player.position.y = this.groundHeightAt(this.player.position.x, this.player.position.z);
        this.player.syncCamera();
        // O capacete fica no chão do mesmo andar do spawn.
        const helmetSpot = level.helmet;
        this.helmet = new Helmet(this.gl, helmetSpot, this.groundHeightAt(helmetSpot.x, helmetSpot.z, level.spawn.y));
        this.applySettings();
        const [weapons, zombieMesh, robotMesh, zombotMesh, scientistMesh] = await Promise.all([
            WeaponSystem.load(this.gl),
            OBJLoader.load(this.gl, new URL('../../assets/enemies/zumbi_zomot/zumbi_zomot.obj', import.meta.url)),
            OBJLoader.load(this.gl, new URL('../../assets/enemies/robo/robo.obj', import.meta.url)),
            OBJLoader.load(this.gl, new URL('../../assets/enemies/zombot/zombot.obj', import.meta.url)),
            OBJLoader.load(this.gl, new URL('../../assets/enemies/cientista/cientista.obj', import.meta.url)),
        ]);
        this.weapons = weapons;
        this.weaponPickups = new WeaponPickups(level.weaponPickups, weapons, this.groundHeightAt, level.katanaPickup);
        // Projéteis brilham no escuro.
        this.weapons.bulletMesh.emissive = [1, 0.8, 0.35];
        this.enemyMeshes = { Zumbi: zombieMesh, 'Robô': robotMesh, Zombot: zombotMesh, 'O Cientista': scientistMesh };
        this.audio = new GameAudio();
        this.bindPlayerAudio();
        this.helmet.onPickup = () => this.audio.play('pickup');
        // O navegador libera áudio automático depois do primeiro gesto do usuário.
        document.addEventListener('pointerdown', () => {
            if (!this.over && !this.boss?.alive) this.audio.playLoop('ambience');
        }, { once: true, signal: this.events.signal });
        this.applySettings();
        this.weapons.onShoot = weapon => this.audio.play(weapon.sound);
        this.weapons.melee.onSwing = weapon => this.audio.play(weapon.sound);
        // Munição limitada: pentes guardados + drops dos inimigos. Os inimigos nascem conforme as fases.
        this.weapons.magazines = AMMO_RULES.startingMagazines;
        this.ammoDrops = new AmmoDrops(this.gl);
        this.healthDrops = new HealthDrops(this.gl);
        this.enemies = [];
        this.boss = null;
        this.bossSpawned = false;
        if (level.colliders.some(box => intersectsAABB(this.player.collider, box))) {
            throw new Error('A posição inicial do jogador está dentro de um obstáculo.');
        }
        if (this.state === 'error') return;
        this.phases = new PhaseManager(this);
        this.phases.start();   // fase 1: cria os inimigos do NC2A

        this.input = new InputHandler(this.canvas, {
            onLockChange: locked => this.setPlaying(locked),
            // P pausa e retoma; no menu inicial só o botão Jogar começa a partida.
            onPause: () => {
                if (this.state === 'playing') this.pause();
                else if (this.state === 'paused') this.enter();
            },
            onError: message => {
                if (this.state === 'error') return;
                this.pause();
                // Ex.: "Tentar novamente" sem captura do mouse: o jogador cai no menu para clicar em Jogar.
                if (!this.menu.isOpen) this.openMainMenu();
                this.menu.notify(message);
            },
        });
        this.state = 'ready';
        // Menu principal: o campus é desenhado ao fundo (câmera em órbita) até o jogador clicar em Jogar.
        this.menu.setLoading(false);
        this.ui.status.textContent = 'MENU';

        this.lastTime = performance.now();
        this.animationFrame = requestAnimationFrame(this.frame);
    }

    // Jogar: com dificuldade escolhida, recomeça a partida (os inimigos nascem com os valores dela);
    // Continuar (pausa) chega sem dificuldade e só retoma.
    start(difficulty) {
        if (!this.boss?.alive) this.audio?.playLoop?.('ambience');
        if (difficulty && this.state === 'ready') {
            this.difficulty = getDifficulty(difficulty).id;
            this.newRun();
        }
        this.enter();
    }

    enter() {
        if (this.state === 'ready' || this.state === 'paused') {
            this.input.lock();
        }
    }

    // Partida encerrada (ou erro): soltar/capturar o mouse não retoma o jogo.
    get over() {
        return this.state === 'error' || this.state === 'dead' || this.state === 'won';
    }

    setPlaying(playing) {
        this.audio?.setPlaying(playing && !this.over);
        if (playing) this.audio?.playLoop?.(this.boss?.alive ? 'boss' : 'ambience');
        else if (!this.over && !this.boss?.alive) this.audio?.playLoop?.('ambience');
        if (!playing) this.weapons?.melee.cancel();
        if (this.over) {
            if (playing) this.input?.unlock();
            return;
        }
        if (playing) {
            this.state = 'playing';
            this.lastTime = performance.now();
            this.menu?.close();
            this.ui.hud.hidden = false;
            this.ui.crosshair.hidden = false;
            this.updateAmmoHUD();
            this.updateHealthHUD();
            this.updateObjective();
            this.updateBossHUD();
            this.ui.status.textContent = 'EM JOGO';
        } else if (this.state === 'playing') {
            this.state = 'paused';
            if (this.ui.ammo) this.ui.ammo.hidden = true;
            this.ui.crosshair.hidden = true;
            if (this.ui.prompt) this.ui.prompt.hidden = true;
            if (this.ui.objective) this.ui.objective.hidden = true;
            this.ui.status.textContent = 'PAUSADO';
            this.menu?.open({ paused: true });
            this.updateHealthHUD();
            this.updateBossHUD();
        }
    }

    pause() {
        this.input?.unlock();
        this.setPlaying(false);
    }

    // Tela de erro fatal (o menu e a pausa usam MenuController; morte e vitória usam EndScreens).
    showOverlay(title, description) {
        this.ui.title.textContent = title;
        this.ui.description.textContent = description;
        this.menu?.close();
        this.ui.menu.hidden = true;
        this.ui.overlay.hidden = false;
        this.ui.crosshair.hidden = true;
        if (this.ui.ammo) this.ui.ammo.hidden = true;
        if (this.ui.prompt) this.ui.prompt.hidden = true;
        if (this.ui.objective) this.ui.objective.hidden = true;
        if (this.ui.bossHealth) this.ui.bossHealth.hidden = true;
        this.updateHealthHUD();
    }

    // Esconde o HUD de jogo (morte, vitória, volta ao menu).
    hideHUD() {
        this.ui.hud.hidden = true;
        this.ui.crosshair.hidden = true;
        if (this.ui.bossHealth) this.ui.bossHealth.hidden = true;
        if (this.ui.damageFlash) this.ui.damageFlash.hidden = true;
    }

    // Menu inicial (sem "Pausado"): o campus volta a girar ao fundo.
    openMainMenu() {
        this.state = 'ready';
        if (!this.boss?.alive) this.audio?.playLoop?.('ambience');
        this.endScreens?.hide();
        this.hideHUD();
        this.ui.status.textContent = 'MENU';
        this.menu?.open();
    }

    // Volta tudo ao começo: jogador no spawn com vida cheia, armas e capacete no chão, pentes iniciais,
    // portas trancadas e a fase 1 com os inimigos do NC2A. Reaproveita meshes e o mapa já carregados.
    newRun() {
        const level = this.level;
        this.player = new Player(level.spawn, this.player.mesh);
        this.bindPlayerAudio();
        this.player.position.y = this.groundHeightAt(this.player.position.x, this.player.position.z);
        this.player.syncCamera();
        this.applySettings();
        this.helmet.reset();
        this.weapons.reset(AMMO_RULES.startingMagazines);
        this.ammoDrops.reset();
        this.healthDrops.reset();
        level.lockDoors();
        this.enemies = [];
        this.boss = null;
        this.bossSpawned = false;
        this.interactionTarget = null;
        this.notice = { text: '', remaining: 0 };
        this.run = { time: 0, kills: 0 };
        this.phases = new PhaseManager(this);
        this.phases.start();
    }

    bindPlayerAudio() {
        if (this.player && this.audio) this.player.onDamage = () => this.audio.play('damage');
    }

    // "Tentar novamente" na tela de morte: recomeça do zero e já entra no jogo (o clique captura o mouse).
    restart() {
        this.newRun();
        this.endScreens?.hide();
        this.state = 'ready';
        this.enter();
    }

    // "Menu principal" / "Voltar ao menu": recomeça do zero e mostra o menu inicial.
    backToMenu() {
        this.newRun();
        this.openMainMenu();
    }

    updateSettings(settings) {
        this.settings = settings;
        saveSettings(settings);
        this.applySettings();
    }

    // Aplica as configurações ao que já existe; pode ser chamado de novo quando player/áudio forem criados.
    applySettings() {
        const settings = this.settings;
        if (this.player) {
            this.player.camera.lookSpeed = lookSpeedFor(settings);
            this.player.camera.fov = fovRadians(settings);
        }
        this.audio?.setMasterVolume(settings.volume / 100);
        if (this.ui.hints) this.ui.hints.hidden = !settings.showHints;
    }

    frame(time) {
        if (this.state === 'error') return;
        // Evita saltos após uma aba suspensa ou um frame excessivamente demorado.
        const dt = Math.max(0, Math.min((time - this.lastTime) / 1000, 0.05));
        this.lastTime = time;
        try {
            if (this.state === 'playing') this.update(dt);
            this.render(time / 1000);
        } catch (error) {
            this.fail(error);
            return;
        }
        this.animationFrame = requestAnimationFrame(this.frame);
    }

    update(dt) {
        if (!this.player.alive) return;
        this.audio?.update?.(dt);
        if (this.boss?.alive) this.audio?.playLoop?.('boss');
        else if (!this.bossSpawned) this.audio?.playLoop?.('ambience');
        // Ambos os lados recebem os mesmos AABBs, portanto ninguém atravessa o outro.
        this.player.update(this.input, dt, [...this.level.colliders, ...this.enemies.map(enemy => enemy.collider)], this.groundHeightAt);
        if (this.input.consumePress('KeyM')) this.audio.toggleMute();
        this.updateInteractions(dt);
        this.updatePrompt();
        this.weapons.update(dt, this.input, this.player.camera, {
            enemies: this.enemies,
            colliders: this.level.colliders,
            katanaDamage: getDifficulty(this.difficulty).katanaDamage,
        });
        // Mortos deixam de desenhar, perseguir, causar dano e bloquear a movimentação.
        const defeated = this.enemies.filter(enemy => !enemy.alive);
        this.enemies = this.enemies.filter(enemy => enemy.alive);
        this.run.time += dt;
        this.run.kills += defeated.length;
        const difficulty = getDifficulty(this.difficulty);
        if (defeated.length && this.phases?.current?.dropsAmmo) {
            this.ammoDrops?.registerKills(defeated, difficulty.ammoDropChance);
        }
        if (defeated.length) this.healthDrops?.registerKills(defeated, difficulty.healthDropChance);
        this.phases?.update(dt);
        if (this.phases?.finished && !this.bossSpawned) this.spawnBoss();
        const ammoCollected = this.ammoDrops?.update(this.player, this.weapons) ?? 0;
        if (ammoCollected) {
            this.notify('+1 pente de munição');
            this.audio.play('pickup');
        }
        const restored = this.healthDrops?.update(this.player) ?? 0;
        if (restored) {
            this.notify(`+${restored} de vida`);
            this.audio.play('pickup');
        }
        this.notice.remaining = Math.max(0, this.notice.remaining - dt);
        this.updateObjective();
        this.updateBossHUD();
        this.updateAmmoHUD();
        const held = this.weapons.showingMelee ? this.weapons.melee.equipped.name : `${this.weapons.selected + 1} · ${this.weapons.equipped.name}`;
        this.ui.status.textContent = `${held} · Q / F: ${this.weapons.melee.equipped.name} · SOM ${this.audio.muted ? 'DESLIGADO' : 'LIGADO'}`;
        for (const enemy of this.enemies) {
            const obstacles = [
                ...this.level.colliders,
                this.player.collider,
                ...this.enemies.filter(other => other !== enemy).map(other => other.collider),
            ];
            enemy.update(dt, this.player.position, obstacles, this.groundHeightAt);
        }
        this.updateEnemySounds(dt);
        if (this.boss && !this.boss.alive) this.audio?.stopLoop?.('boss');
        applyContactDamage(this.player, this.enemies);
        this.updateHealthHUD();
        if (!this.player.alive) this.die();
        else if (this.phases?.finished && !this.boss?.alive) this.win();
    }

    updateEnemySounds(dt) {
        // O Cientista já está na lista principal e usa sua trilha própria enquanto vive.
        const enemies = this.enemies.filter(enemy => enemy !== this.boss);
        for (const enemy of enemies) {
            enemy.voiceTimer ??= 3 + Math.random() * 7;
            enemy.voiceTimer -= dt;
            if (enemy.voiceTimer > 0) continue;
            const distance = Math.hypot(enemy.position.x - this.player.position.x,
                enemy.position.y - this.player.position.y, enemy.position.z - this.player.position.z);
            this.audio.playEnemyVoice(distance);
            enemy.voiceTimer = 7 + Math.random() * 10;
        }
    }

    // Resumo mostrado nas telas de fim (ver end_screens.js).
    runSummary() {
        const phases = this.phases?.phases.length ?? 1;
        const index = Math.min(Math.max(this.phases?.index ?? 0, 0), phases - 1);
        return { time: this.run.time, kills: this.run.kills, phase: index + 1, phases,
            phaseName: this.phases?.phases[index]?.name ?? '' };
    }

    // Encerra a partida (morte ou vitória): para o combate, solta o mouse e esconde o HUD.
    endRun(state, status) {
        this.state = state;
        this.audio?.setPlaying(false);
        this.weapons.melee.cancel();
        this.input?.unlock();
        this.hideHUD();
        this.ui.status.textContent = status;
    }

    die() {
        this.endRun('dead', 'VOCÊ MORREU');
        this.endScreens?.showDeath(this.runSummary());
    }

    win() {
        this.endRun('won', 'VITÓRIA');
        this.endScreens?.showVictory(this.runSummary());
    }

    // Cria inimigos a partir de pontos { type, x, y, z } (ver ENEMY_TYPES).
    spawnEnemies(spawns) {
        for (const spawn of spawns) this.enemies.push(createEnemy(spawn, this.groundHeightAt, this.difficulty));
    }

    spawnBoss() {
        this.bossSpawned = true;
        // Canteiro circular com três árvores: nasce perto da árvore central, sem sobrepor o tronco.
        this.spawnEnemies([{ type: 'cientista', x: -34, z: 3.2 }]);
        this.boss = this.enemies.find(enemy => enemy.name === 'O Cientista');
        this.audio?.stopLoop?.('ambience');
        this.audio?.playLoop?.('boss');
        this.notify('O Cientista apareceu. Derrote-o!', 5);
    }

    // Aviso curto no centro da tela (usa o mesmo espaço da dica de interação).
    notify(text, seconds = 3) {
        this.notice = { text, remaining: seconds };
    }

    updateObjective() {
        const objective = this.ui.objective;
        if (!objective || !this.phases) return;
        objective.textContent = this.boss?.alive ? 'Derrote O Cientista' : this.phases.objective();
        objective.hidden = this.state !== 'playing';
    }

    updateBossHUD() {
        const panel = this.ui.bossHealth;
        if (!panel) return;
        const active = this.state === 'playing' && this.boss?.alive;
        panel.hidden = !active;
        if (!active) return;
        const ratio = this.boss.health / this.boss.maxHealth;
        this.ui.bossHealthCount.textContent = `${this.boss.health} / ${this.boss.maxHealth}`;
        this.ui.bossHealthBar.style.transform = `scaleX(${ratio})`;
        panel.dataset.low = String(ratio <= 0.3);
        panel.setAttribute('aria-valuenow', String(this.boss.health));
        panel.setAttribute('aria-valuemax', String(this.boss.maxHealth));
    }

    updateHealthHUD() {
        if (!this.ui.health || !this.player) return;
        const player = this.player;
        this.ui.health.hidden = this.state !== 'playing' && this.state !== 'dead';
        this.ui.healthCount.textContent = `${player.health} / ${player.maxHealth}`;
        this.ui.healthBar.style.transform = `scaleX(${player.health / player.maxHealth})`;
        this.ui.health.dataset.low = String(player.health <= 30);
        this.ui.health.dataset.invulnerable = String(player.invulnerable);
        this.ui.healthHint.textContent = player.alive ? '' : 'Sem vida';
        this.ui.health.setAttribute('aria-valuenow', String(player.health));
        this.ui.health.setAttribute('aria-valuemax', String(player.maxHealth));
        if (this.ui.damageFlash) this.ui.damageFlash.hidden = this.state !== 'playing' || !player.blinkHidden;
    }

    updateInteractions(dt) {
        const colliders = this.level.colliders;
        let target = this.weaponPickups.nearest(this.player, colliders);
        if (this.helmet.canPickup(this.player, colliders) && (!target ||
            pickupDistance(this.player, this.helmet.position) <= pickupDistance(this.player, target.position))) {
            target = this.helmet;
        }
        // Uma tecla, um item: capacete e armas compartilham a interação mais próxima.
        const pressed = this.input.consumePress('KeyE');
        this.helmet.update(dt, this.player, { consumePress: () => pressed && target === this.helmet }, colliders);
        this.interactionTarget = target;
        if (pressed && target) {
            if (target !== this.helmet && this.weaponPickups.collect(target)) this.audio.play('pickup');
            this.interactionTarget = null;
        }
    }

    // A dica e a tecla E sempre se referem ao mesmo item.
    updatePrompt() {
        const prompt = this.ui.prompt;
        if (!prompt) return;
        const helmet = this.helmet;
        let text = '';
        const target = this.interactionTarget;
        if (target) text = target === helmet ? 'E · Pegar o capacete' : `E · Pegar ${target.name ?? this.weapons.weapons[target.index].name}`;
        else if (this.notice.remaining > 0) text = this.notice.text;
        else if (helmet.state === 'floor') text = 'Algo brilha no chão da sala…';
        else if (helmet.sincePickup < 3.5) text = 'Lanterna do capacete ligada';
        prompt.textContent = text;
        prompt.hidden = !text || this.state !== 'playing';
    }

    updateAmmoHUD() {
        if (!this.ui.ammo) return;
        this.ui.ammo.hidden = this.state !== 'playing' || this.weapons.showingMelee;
        if (this.ui.ammo.hidden) return;
        const weapon = this.weapons.equipped;
        this.ui.ammoWeapon.textContent = weapon.name;
        const low = weapon.ammo <= Math.ceil(weapon.magazineSize * 0.25);
        this.ui.ammoCount.textContent = String(weapon.ammo);
        this.ui.ammoCapacity.textContent = String(weapon.magazineSize);
        this.ui.ammo.dataset.low = String(low);
        this.ui.ammo.dataset.reloading = String(this.weapons.reloading);
        this.ui.ammoProgress.style.transform = `scaleX(${this.weapons.reloadProgress})`;
        this.ui.ammo.setAttribute('aria-label', `${weapon.name}: ${weapon.ammo} de ${weapon.magazineSize} munições`);
        const magazines = this.weapons.magazines;
        if (this.ui.ammoReserve) this.ui.ammoReserve.textContent = Number.isFinite(magazines) ? `Pentes: ${magazines}` : '';
        this.ui.ammoHint.textContent = this.weapons.reloading
            ? 'Recarregando'
            : low ? (magazines <= 0 ? 'Sem pentes!' : 'R · Recarregar') : '';
    }

    render(elapsed) {
        const gl = this.gl;
        resizeCanvas(gl);
        // Menu inicial e vitória: câmera em órbita sobre o campus, sem primeira pessoa.
        const inMenu = (this.state === 'ready' && this.menu?.isOpen !== false) || this.state === 'won';
        gl.clearColor(...(inMenu ? MENU_CLEAR_COLOR : GAME_CLEAR_COLOR));
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(this.programInfo.program);
        const camera = inMenu ? this.menuCamera.at(elapsed) : this.player.camera;
        const uniforms = this.programInfo.uniforms;
        gl.uniformMatrix4fv(uniforms.u_view, false, camera.getViewMatrix());
        gl.uniformMatrix4fv(uniforms.u_projection, false,
            camera.getProjectionMatrix(gl.canvas.width / gl.canvas.height));
        const lighting = inMenu ? menuLighting(camera) : gameLighting(camera, this.helmet, elapsed);
        applyLighting(gl, uniforms, lighting);
        this.level.draw(this.programInfo);
        for (const enemy of this.enemies) enemy.draw(this.enemyMeshes[enemy.name], this.programInfo, elapsed);
        if (inMenu) return; // sem capacete, corpo, armas ou projéteis de primeira pessoa no menu
        this.helmet.draw(this.programInfo, camera);
        this.weaponPickups.draw(this.programInfo, elapsed);
        this.ammoDrops.draw(this.programInfo, elapsed);
        this.healthDrops.draw(this.programInfo, elapsed);
        this.player.draw(this.programInfo);
        this.weapons.drawProjectiles(this.programInfo);
        // Passagem FPS: armas e braços são desenhados em coordenadas de câmera (u_view = identidade),
        // então a luz é convertida para o espaço da câmera e ganha um pouco de ambiente extra.
        const light = { ...lighting.light, color: lighting.light.color.map(value => value * VIEWMODEL_LIGHT_SCALE) };
        applyLighting(gl, uniforms, { ...lighting, ambient: VIEWMODEL_AMBIENT, light }, camera.getViewMatrix());
        if (this.player.alive && !this.player.blinkHidden) this.weapons.drawWeapon(gl, this.programInfo);
    }

    fail(error) {
        console.error(error);
        this.state = 'error';
        this.audio?.setPlaying(false);
        cancelAnimationFrame(this.animationFrame);
        this.input?.unlock();
        this.showOverlay('Não foi possível iniciar ou continuar', error.message);
        this.ui.status.textContent = 'ERRO';
    }

    dispose() {
        cancelAnimationFrame(this.animationFrame);
        this.events.abort();
        this.input?.dispose();
        this.menu?.dispose();
        this.endScreens?.dispose();
        this.level?.dispose();
        this.helmet?.dispose();
        this.ammoDrops?.dispose();
        this.healthDrops?.dispose();
        this.player?.mesh.dispose();
        Object.values(this.enemyMeshes ?? {}).forEach(mesh => mesh.dispose());
        this.weapons?.dispose();
        this.audio?.dispose();
        if (this.programInfo) this.gl.deleteProgram(this.programInfo.program);
    }
}
