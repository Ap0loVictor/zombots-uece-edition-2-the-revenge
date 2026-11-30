import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formatDuration, summaryStats } from '../src/game/end_screens.js';
import { Level } from '../src/game/level.js';
import { Helmet } from '../src/game/helmet.js';
import { Player } from '../src/game/player.js';
import { WeaponSystem, WEAPON_DEFINITIONS } from '../src/game/weapons.js';
import { WeaponPickups } from '../src/game/pickups.js';
import { AMMO_RULES, AmmoDrops } from '../src/game/ammo_drops.js';
import { Game } from '../src/game/game_main.js';

const gl = { ARRAY_BUFFER: 0, STATIC_DRAW: 0, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} };
const data = JSON.parse(await readFile(new URL('../assets/map/test_level.json', import.meta.url), 'utf8'));
const mesh = () => ({ draw() {}, dispose() {} });

test('formatDuration mostra mm:ss e tolera valores inválidos', () => {
    assert.equal(formatDuration(0), '00:00');
    assert.equal(formatDuration(59.9), '00:59');
    assert.equal(formatDuration(252), '04:12');
    assert.equal(formatDuration(-3), '00:00');
    assert.equal(formatDuration(NaN), '00:00');
});

test('summaryStats formata o resumo da partida', () => {
    assert.deepEqual(summaryStats({ time: 75, kills: 12, phase: 2, phases: 2, phaseName: 'Campus' }),
        { time: '01:15', kills: '12', phase: '2/2 · Campus' });
    assert.deepEqual(summaryStats(), { time: '00:00', kills: '0', phase: '1/1' });
});

test('lockDoors recoloca as portas abertas por unlockDoors (e é idempotente)', () => {
    const level = new Level(gl, data);
    const [{ item, collider }] = level.locks;
    level.unlockDoors();
    assert.equal(level.lockDoors(), 1);
    assert.ok(level.items.includes(item) && level.colliders.includes(collider));
    assert.equal(level.locks.length, 1);
    assert.equal(level.lockDoors(), 0);
    assert.equal(level.colliders.filter(box => box === collider).length, 1);
});

test('reset das armas: nada recolhido, pentes cheios, melee equipado e reserva nova', () => {
    const weapons = new WeaponSystem(WEAPON_DEFINITIONS.map(mesh), mesh());
    weapons.collect(1);
    weapons.equipped.ammo = 3;
    weapons.reload();
    weapons.melee.cycle();
    weapons.melee.swing();
    weapons.projectiles.push({});
    weapons.reset(2);
    assert.ok(weapons.weapons.every(weapon => !weapon.owned && weapon.ammo === weapon.magazineSize));
    assert.equal(weapons.meleeEquipped, true);
    assert.equal(weapons.selected, 0);
    assert.equal(weapons.reloading, false);
    assert.equal(weapons.projectiles.length, 0);
    assert.equal(weapons.magazines, 2);
    assert.equal(weapons.melee.equipped.name, 'Soco');
    assert.equal(weapons.melee.attacking, false);
});

test('reset do capacete e dos pentes no chão', () => {
    const helmet = new Helmet(gl, data.helmet, 0);
    Object.assign(helmet, { state: 'worn', t: 1, sincePickup: 4 });
    helmet.reset();
    assert.deepEqual([helmet.state, helmet.t, helmet.sincePickup], ['floor', 0, Infinity]);
    const drops = new AmmoDrops(gl);
    drops.kills = 14;
    drops.drop({ x: 0, y: 0, z: 0 });
    drops.reset();
    assert.deepEqual([drops.kills, drops.items.length], [0, 0]);
});

// Partida montada com o mapa real e fakes só para o que depende do navegador.
const makeGame = () => {
    const ui = Object.fromEntries(['menu', 'hud', 'crosshair', 'status', 'damageFlash', 'prompt', 'objective']
        .map(key => [key, { hidden: false, textContent: '', dataset: {}, style: {} }]));
    const game = new Game({}, ui);
    const level = new Level(gl, data);
    game.level = level;
    game.groundHeightAt = (x, z, y) => level.groundHeight(x, z, y);
    game.player = new Player(level.spawn, null);
    game.weapons = new WeaponSystem(WEAPON_DEFINITIONS.map(mesh), mesh());
    game.weaponPickups = new WeaponPickups(level.weaponPickups, game.weapons, game.groundHeightAt);
    game.helmet = new Helmet(gl, level.helmet, 0);
    game.ammoDrops = new AmmoDrops(gl);
    game.input = { locks: 0, lock() { this.locks++; } };
    game.menu = { opened: [], isOpen: false, open(options) { this.opened.push(options); this.isOpen = true; } };
    game.endScreens = { hidden: 0, hide() { this.hidden++; } };
    return game;
};

test('newRun devolve a partida ao começo: spawn, vida cheia, portas trancadas e fase 1', () => {
    const game = makeGame();
    game.newRun();
    const initialEnemies = game.enemies.length;
    // Simula uma partida avançada.
    game.player.position = { x: 10, y: 0, z: 10 };
    game.player.health = 0;
    game.weapons.collect(2);
    game.helmet.state = 'worn';
    game.ammoDrops.drop({ x: 1, y: 0, z: 1 });
    game.level.unlockDoors();
    game.enemies = [];
    game.phases.advance();
    game.run = { time: 300, kills: 40 };

    game.newRun();
    assert.deepEqual({ x: game.player.position.x, z: game.player.position.z }, { x: data.spawn.x, z: data.spawn.z });
    assert.equal(game.player.health, game.player.maxHealth);
    assert.ok(game.weapons.weapons.every(weapon => !weapon.owned));
    assert.equal(game.weapons.magazines, AMMO_RULES.startingMagazines);
    assert.equal(game.helmet.state, 'floor');
    assert.equal(game.ammoDrops.items.length, 0);
    assert.equal(game.level.locks.length, 1);
    assert.equal(game.phases.number, 1);
    assert.equal(game.enemies.length, initialEnemies);
    assert.ok(initialEnemies > 0);
    assert.deepEqual(game.run, { time: 0, kills: 0 });
});

test('"Tentar novamente" recomeça e já captura o mouse; "Menu principal" recomeça e abre o menu inicial', () => {
    const game = makeGame();
    game.newRun();
    game.state = 'dead';
    game.restart();
    assert.equal(game.state, 'ready');
    assert.equal(game.input.locks, 1);
    assert.equal(game.menu.opened.length, 0);
    assert.equal(game.endScreens.hidden, 1);

    game.state = 'won';
    game.player.health = 0;
    game.backToMenu();
    assert.equal(game.state, 'ready');
    assert.equal(game.player.health, game.player.maxHealth);
    assert.deepEqual(game.menu.opened, [undefined]);
    assert.equal(game.ui.hud.hidden, true);
    assert.equal(game.ui.status.textContent, 'MENU');
});
