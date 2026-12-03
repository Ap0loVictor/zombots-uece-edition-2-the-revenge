import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/game/player.js';
import { Enemy } from '../src/game/enemy.js';
import { WeaponSystem, WEAPON_DEFINITIONS } from '../src/game/weapons.js';
import { MeleeSystem } from '../src/game/melee.js';
import { Game } from '../src/game/game_main.js';
import { applyContactDamage, firstImpact } from '../src/game/combat.js';
import { createAABB, intersectsAABB, segmentAABB } from '../src/engine/collision.js';

const origin = { x: 0, y: 0, z: 0 };
const player = () => new Player(origin, null);
const enemy = (x = 0, z = -3, y = 0) => new Enemy('Zumbi', { x, y, z }, [1, 1, 1, 1]);
const controls = (...keys) => {
    const pressed = new Set(keys);
    return { consumePress: key => pressed.delete(key), isPressed: () => false, getMouseDelta: () => ({ x: 0, y: 0 }) };
};
// Os testes de combate abaixo simulam as armas já recolhidas.
const weapons = () => {
    const result = new WeaponSystem(WEAPON_DEFINITIONS.map(() => ({})), {});
    result.weapons.forEach((_, index) => result.collect(index));
    result.select(0);
    return result;
};
const wall = (z = -2) => createAABB({ x: 0, y: 1.5, z }, { x: 5, y: 1.5, z: 0.01 });
const bullet = (damage = 20, x = 0, z = 0) => ({ position: [x, 1.5, z], direction: [0, 0, -1], damage, age: 0, distance: 0 });

test('contato físico causa dano em 30/60/144 FPS; vários inimigos compartilham a invulnerabilidade', () => {
    for (const fps of [30, 60, 144]) {
        const p = player(), a = enemy(), b = enemy(0, 3);
        for (let frame = 0; frame < fps * 3; frame++) {
            p.update(controls(), 1 / fps, [a.collider, b.collider]);
            for (const e of [a, b]) e.update(1 / fps, p.position, [p.collider]);
            applyContactDamage(p, [a, b]);
        }
        assert.equal(intersectsAABB(p.collider, a.collider), false);
        assert.equal(p.health, 85);
        assert.equal(p.invulnerable, true);
        for (let frame = 0; frame < fps * 1.2; frame++) {
            p.update(controls(), 1 / fps, [a.collider, b.collider]);
            applyContactDamage(p, [a, b]);
        }
        assert.equal(p.health, 70);
    }
});

test('proximidade, parede e separação vertical não causam dano de contato', () => {
    const p = player(), e = enemy(0, -1.1);
    applyContactDamage(p, [e]);
    assert.equal(p.health, 100);
    e.position.z = -1.3; // Começa fora da parede, como exige a resolução física.
    for (let i = 0; i < 180; i++) e.update(1 / 60, p.position, [p.collider, wall(-0.8)]);
    applyContactDamage(p, [e]);
    assert.equal(p.health, 100);
    e.position = { x: 0, y: 3, z: 0 };
    applyContactDamage(p, [e]);
    assert.equal(p.health, 100);
});

test('vida é limitada a zero; piscar só dura a proteção; morto não anda nem recebe mais dano', () => {
    const p = player();
    for (const damage of [0, -20, NaN, Infinity]) assert.equal(p.takeDamage(damage), false);
    p.takeDamage(15);
    assert.equal(p.blinkHidden, true);
    p.update(controls(), 0.13, []);
    assert.equal(p.blinkHidden, false);
    assert.equal(p.takeDamage(100), false);
    p.update(controls(), 1.07, []);
    assert.equal(p.invulnerable, false);
    assert.equal(p.blinkHidden, false);
    p.takeDamage(500);
    assert.equal(p.health, 0);
    assert.equal(p.alive, false);
    p.update({ ...controls(), isPressed: () => true }, 1, []);
    assert.deepEqual(p.position, origin);
    assert.equal(p.takeDamage(1), false);
});

test('segmento captura parede fina, faces, origem interna e eixos paralelos', () => {
    const box = wall();
    assert.ok(segmentAABB({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -20 }, box) < 0.11);
    assert.equal(segmentAABB({ x: 6, y: 1, z: 0 }, { x: 6, y: 1, z: -20 }, box), null);
    assert.equal(segmentAABB({ x: 0, y: 1, z: -2 }, { x: 0, y: 1, z: -2 }, box), 0);
    assert.equal(segmentAABB(box.max, box.max, box), 0);
});

test('bala atinge somente o primeiro inimigo, independentemente da ordem e do FPS', () => {
    for (const fps of [30, 60, 144]) {
        const w = weapons(), near = enemy(), far = enemy(0, -5);
        w.projectiles.push(bullet());
        for (let i = 0; i < fps; i++) w.updateProjectiles(1 / fps, { enemies: [far, near] });
        assert.equal(near.health, 80);
        assert.equal(far.health, 100);
        assert.equal(w.projectiles.length, 0);
    }
});

test('paredes bloqueiam tiros, inclusive com frame longo e cano atravessando a parede', () => {
    const p = player(), w = weapons(), e = enemy();
    w.projectiles.push(bullet());
    w.updateProjectiles(1, { enemies: [e], colliders: [wall()] });
    assert.equal(e.health, 100);
    assert.equal(w.projectiles.length, 0);
    w.shoot(p.camera, { enemies: [e], colliders: [wall(-0.2)] });
    assert.equal(w.equipped.ammo, 11);
    assert.equal(w.projectiles.length, 0);
    assert.equal(e.health, 100);
});

test('raio do projétil captura raspão; não há acerto após alcance máximo', () => {
    const w = weapons(), e = enemy();
    w.projectiles.push(bullet(20, e.halfSize.x + 0.04));
    w.updateProjectiles(0.3, { enemies: [e] });
    assert.equal(e.health, 80);
    const far = enemy(0, -62);
    w.projectiles.push(bullet());
    w.updateProjectiles(10, { enemies: [far] });
    assert.equal(far.health, 100);
    assert.equal(w.projectiles.length, 0);
});

test('dano pertence à bala disparada, mesmo após trocar de arma; sniper mata com um acerto', () => {
    const p = player(), w = weapons(), e = enemy();
    w.select(3);
    w.shoot(p.camera);
    w.select(0);
    w.updateProjectiles(0.5, { enemies: [e] });
    assert.equal(e.health, 0);
    const before = { ...e.position };
    e.update(1, origin, []);
    assert.deepEqual(e.position, before);
    assert.equal(e.takeDamage(1), false);
    assert.equal(firstImpact(p.camera.position, { x: 0, y: 1.6, z: -10 }, [e]), null);
});

test('cada chumbo da escopeta causa só seu dano; dispersão permite acertos parciais', () => {
    const p = player(), w = weapons();
    w.select(2);
    w.shoot(p.camera);
    assert.equal(w.equipped.ammo, 7);
    assert.equal(w.projectiles.length, 8);
    const pellet = w.projectiles[0];
    const point = pellet.position.map((v, i) => v + pellet.direction[i] * 12);
    const box = createAABB({ x: point[0], y: point[1], z: point[2] }, { x: 0.01, y: 0.01, z: 0.01 });
    const e = enemy();
    Object.defineProperty(e, 'collider', { get: () => box });
    w.updateProjectiles(0.6, { enemies: [e] });
    assert.equal(e.health, 86);
    assert.equal(w.projectiles.length, 7);
    const close = enemy(0, -1.5);
    const shotgun = weapons();
    shotgun.select(2);
    shotgun.shoot(p.camera, { enemies: [close] });
    shotgun.updateProjectiles(0.2, { enemies: [close] });
    assert.equal(close.health, 0);
});

test('soco e katana acertam uma vez por alvo na janela da animação em qualquer FPS', () => {
    for (const fps of [30, 60, 144]) for (const index of [0, 1]) {
        const p = player(), e = enemy(0, -1.2), melee = new MeleeSystem();
        melee.selected = index;
        const damage = melee.equipped.damage;
        melee.swing();
        melee.cycle();
        melee.update(0.05, p.camera, { enemies: [e] });
        assert.equal(e.health, 100);
        for (let i = 0; i < fps; i++) melee.update(1 / fps, p.camera, { enemies: [e] });
        assert.equal(e.health, 100 - damage);
        melee.selected = index;
        melee.swing();
        melee.update(1, p.camera, { enemies: [e] });
        assert.equal(e.health, Math.max(0, 100 - damage * 2));
    }
});

test('melee respeita alcance, frente, altura, orientação da câmera, paredes e cancelamento', () => {
    const p = player();
    for (const [e, colliders] of [[enemy(0, 1), []], [enemy(0, -4), []], [enemy(0, -1, 4), []], [enemy(0, -1.2), [wall(-0.8)]]]) {
        const melee = new MeleeSystem();
        melee.swing();
        melee.update(0.2, p.camera, { enemies: [e], colliders });
        assert.equal(e.health, 100);
    }
    const melee = new MeleeSystem(), e = enemy(1.2, 0);
    p.camera.yaw = -Math.PI / 2;
    melee.swing();
    melee.update(0.2, p.camera, { enemies: [e] });
    assert.equal(e.health, 65);
    melee.cancel();
    melee.swing();
    melee.cancel();
    melee.update(1, p.camera, { enemies: [e] });
    assert.equal(e.health, 65);
});

const ui = () => Object.fromEntries(['menu', 'hud', 'overlay', 'crosshair', 'status', 'title', 'description',
    'health', 'healthCount', 'healthBar', 'healthHint', 'damageFlash', 'restart'].map(key => [key, {
    dataset: {}, style: {}, attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, focus() { this.focused = true; },
}]));
const game = () => {
    const g = new Game({}, ui());
    g.player = player(); g.weapons = weapons(); g.enemies = [];
    g.level = { colliders: [] }; g.groundHeightAt = () => 0;
    g.weaponPickups = { nearest: () => null };
    g.helmet = { update() {}, canPickup: () => false }; g.audio = { setPlaying() {}, muted: false };
    g.input = { ...controls(), unlock: () => g.setPlaying(false) };
    g.endScreens = { shown: [], showDeath(summary) { this.shown.push(['death', summary]); },
        showVictory(summary) { this.shown.push(['victory', summary]); }, hide() {} };
    g.state = 'playing';
    return g;
};

test('loop remove inimigos mortos antes do contato; morte pausa combate e bloqueia retomada', () => {
    const g = game(), e = enemy(0, -g.player.halfSize.z - 0.4);
    g.enemies = [e];
    g.weapons.projectiles.push(bullet(120));
    g.update(0.05);
    assert.equal(g.enemies.length, 0);
    assert.equal(g.player.health, 100);
    g.enemies = [enemy(0, -g.player.halfSize.z - 0.4)];
    g.player.health = 10;
    g.update(0.05);
    assert.equal(g.player.health, 0);
    assert.equal(g.state, 'dead');
    assert.equal(g.endScreens.shown.length, 1);
    const [screen, summary] = g.endScreens.shown[0];
    assert.equal(screen, 'death');
    assert.equal(summary.kills, 1);
    assert.ok(Math.abs(summary.time - 0.1) < 1e-9);
    assert.equal(g.ui.hud.hidden, true);
    assert.equal(g.ui.damageFlash.hidden, true);
    assert.equal(g.ui.crosshair.hidden, true);
    assert.equal(g.ui.healthCount.textContent, '0 / 100');
    g.setPlaying(true);
    assert.equal(g.state, 'dead');
});

test('HUD reflete vida e proteção, oculta efeitos na pausa e preserva o relógio ao retomar', () => {
    const g = game();
    g.player.takeDamage(75);
    g.updateHealthHUD();
    assert.equal(g.ui.healthCount.textContent, '25 / 100');
    assert.equal(g.ui.healthBar.style.transform, 'scaleX(0.25)');
    assert.equal(g.ui.health.dataset.low, 'true');
    assert.equal(g.ui.health.attributes['aria-valuenow'], '25');
    assert.equal(g.ui.damageFlash.hidden, false);
    const remaining = g.player.invulnerabilityRemaining;
    g.setPlaying(false);
    assert.equal(g.ui.health.hidden, true);
    assert.equal(g.ui.damageFlash.hidden, true);
    g.setPlaying(true);
    assert.equal(g.ui.health.hidden, false);
    assert.equal(g.player.invulnerabilityRemaining, remaining);
});

test('concluir todas as fases encerra a partida com a tela de vitória', () => {
    const g = game();
    g.phases = { finished: true, index: 2, phases: [{ name: 'NC2A' }, { name: 'Campus' }], current: null,
        update() {}, objective: () => 'Todas as fases concluídas' };
    g.update(0.05);
    assert.equal(g.state, 'won');
    const [screen, summary] = g.endScreens.shown[0];
    assert.equal(screen, 'victory');
    assert.deepEqual({ phase: summary.phase, phases: summary.phases, phaseName: summary.phaseName },
        { phase: 2, phases: 2, phaseName: 'Campus' });
    assert.equal(g.ui.hud.hidden, true);
    g.setPlaying(true);   // capturar o mouse de novo não retoma uma partida vencida
    assert.equal(g.state, 'won');
});
