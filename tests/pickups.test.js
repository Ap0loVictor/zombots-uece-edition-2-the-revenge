import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { WeaponSystem, WEAPON_DEFINITIONS } from '../src/game/weapons.js';
import { WeaponPickups, canReachPickup } from '../src/game/pickups.js';
import { Helmet } from '../src/game/helmet.js';
import { Level } from '../src/game/level.js';
import { Player } from '../src/game/player.js';
import { Game } from '../src/game/game_main.js';
import { intersectsAABB, createAABB } from '../src/engine/collision.js';
import { Matrix4 } from '../src/engine/matrix.js';

const gl = { createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} };
const data = JSON.parse(await readFile(new URL('../assets/map/test_level.json', import.meta.url), 'utf8'));
const level = new Level(gl, data);
const controls = (...keys) => {
    const pressed = new Set(keys);
    return { consumePress: key => pressed.delete(key), isPressed: () => false, getMouseDelta: () => ({ x: 0, y: 0 }) };
};
const mesh = () => ({ centerX: 0, centerZ: 0, minY: -2, maxY: 2,
    modelMatrix: Matrix4.identity(), emissive: [0, 0, 0], draws: 0,
    draw() { assert.ok(this.modelMatrix.every(Number.isFinite)); this.draws++; }, dispose() {} });
const inventory = () => new WeaponSystem(WEAPON_DEFINITIONS.map(mesh), mesh());
const makeGame = () => {
    const game = new Game({}, { prompt: {}, status: {} });
    game.state = 'playing';
    game.level = level;
    game.player = new Player(data.spawn, null);
    game.weapons = inventory();
    game.weaponPickups = new WeaponPickups(level.weaponPickups, game.weapons, level.groundHeight.bind(level));
    game.helmet = new Helmet(gl, data.helmet, data.spawn.y);
    game.input = controls();
    return game;
};
const move = (game, position) => {
    game.player.position = { ...position };
    game.player.syncCamera();
};

test('inventário inicial só permite soco e katana; atalhos não liberam armas de fogo', () => {
    const game = makeGame(), weapons = game.weapons;
    assert.equal(weapons.showingMelee, true);
    assert.ok(weapons.weapons.every(weapon => !weapon.owned));
    weapons.update(0, controls('Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyR', 'MouseLeft'), game.player.camera);
    assert.equal(weapons.melee.equipped.name, 'Soco');
    assert.equal(weapons.melee.attacking, true);
    assert.equal(weapons.reloading, false);
    assert.equal(weapons.shoot(game.player.camera), false);
    weapons.update(1, controls('KeyQ', 'MouseLeft'), game.player.camera);
    assert.equal(weapons.melee.equipped.name, 'Katana');
    assert.equal(weapons.melee.attacking, true);
    weapons.update(1, controls(), game.player.camera);
    assert.equal(weapons.showingMelee, true);
    assert.equal(weapons.projectiles.length, 0);
    const fresh = inventory();
    assert.ok(fresh.weapons.every(weapon => !weapon.owned), 'nova partida começa sem armas de fogo');
});

test('mapa contém cada arma uma vez, em pontos livres e nos pisos corretos do NC2A', () => {
    const game = makeGame();
    assert.deepEqual(data.weaponPickups.map(item => item.weapon).sort(), WEAPON_DEFINITIONS.map(weapon => weapon.id).sort());
    for (const [index, item] of game.weaponPickups.items.entries()) {
        const { x, y, z } = item.position;
        assert.ok(Math.abs(y - data.weaponPickups[index].y) < 1e-9);
        assert.ok(x > -22.5 && x < -7.5 && z > -50 && z < -10.5);
        move(game, item.position);
        assert.equal(level.colliders.some(box => intersectsAABB(game.player.collider, box)), false);
        assert.equal(game.weaponPickups.nearest(game.player, level.colliders), item);
    }
    const pistol = data.weaponPickups.find(item => item.weapon === 'pistol');
    assert.equal(pistol.y, data.spawn.y);
    for (const point of [pistol, data.helmet]) {
        assert.ok(point.x > -12.3 && point.x < -7.8 && point.z > -15.08 && point.z < -10.8);
    }
});

test('E pega apenas o item indicado, mesmo com pistola e capacete ao alcance', () => {
    for (const helmetFirst of [true, false]) {
        const game = makeGame();
        move(game, { x: helmetFirst ? -10 : -9.8, y: 3.55, z: -14 });
        game.updateInteractions(0);
        game.updatePrompt();
        assert.match(game.ui.prompt.textContent, helmetFirst ? /capacete/ : /Pistola/);
        game.input = controls('KeyE');
        game.updateInteractions(0);
        assert.equal(game.helmet.state, helmetFirst ? 'flying' : 'floor');
        assert.equal(game.weapons.weapons[0].owned, !helmetFirst);
        game.updateInteractions(0.1); // Segurar E não recolhe o segundo item.
        assert.equal(game.weapons.weapons[0].owned, !helmetFirst);
        assert.equal(game.helmet.state, helmetFirst ? 'flying' : 'floor');
        game.input = controls('KeyE');
        game.updateInteractions(0);
        assert.equal(game.helmet.state, 'flying');
        assert.equal(game.weapons.equipped.name, 'Pistola');
        assert.equal(game.weapons.showingMelee, false);
        assert.equal(game.weapons.weapons.filter(weapon => weapon.owned).length, 1);
        game.weapons.select(1);
        assert.equal(game.weapons.selected, 0, 'AKM continua bloqueada');
        game.weapons.shoot(game.player.camera);
        assert.equal(game.weapons.equipped.ammo, 11);
        assert.equal(game.weaponPickups.collect(game.weaponPickups.items[0]), false);
        assert.equal(game.weapons.equipped.ammo, 11, 'coleta repetida não repõe munição');
    }
});

test('coleta exige proximidade e caminho livre; E longe não fica pendente', () => {
    const game = makeGame(), item = game.weaponPickups.items[0];
    game.input = controls('KeyE');
    game.updateInteractions(0);
    move(game, item.position);
    game.updateInteractions(0);
    assert.equal(game.weapons.weapons[0].owned, false);
    move(game, { ...item.position, y: 0.15 });
    assert.equal(game.weaponPickups.nearest(game.player, level.colliders), null);
    move(game, { x: item.position.x + 1, y: item.position.y, z: item.position.z });
    const wall = createAABB({ x: item.position.x + 0.5, y: 4.8, z: item.position.z }, { x: 0.05, y: 1.5, z: 2 });
    assert.equal(canReachPickup(game.player, item.position), true);
    assert.equal(canReachPickup(game.player, item.position, [wall]), false);
});

test('armas coletadas somem do cenário e preservam malhas e materiais para a passagem FPS', () => {
    const game = makeGame(), pickups = game.weaponPickups;
    const pistol = game.weapons.weapons[0], originalMatrix = pistol.mesh.modelMatrix, originalEmission = pistol.mesh.emissive;
    pickups.draw({}, 0);
    assert.ok(game.weapons.weapons.every(weapon => weapon.mesh.draws === 1));
    assert.equal(pistol.mesh.modelMatrix, originalMatrix);
    assert.equal(pistol.mesh.emissive, originalEmission);
    pickups.collect(pickups.items[0]);
    pickups.draw({}, 1);
    assert.equal(pistol.mesh.draws, 1);
    assert.ok(game.weapons.weapons.slice(1).every(weapon => weapon.mesh.draws === 2));
    game.weapons.drawWeapon({ clear() {}, uniformMatrix4fv() {} }, { uniforms: {} });
    assert.equal(pistol.mesh.draws, 2);
    assert.deepEqual(pistol.mesh.modelMatrix, pistol.localMatrix);
});
