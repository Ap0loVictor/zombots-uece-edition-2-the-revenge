import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Level } from '../src/game/level.js';
import { Enemy, ENEMY_TYPES, createEnemy } from '../src/game/enemy.js';
import { intersectsAABB } from '../src/engine/collision.js';

const gl = { ARRAY_BUFFER: 0, STATIC_DRAW: 0, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} };
const data = JSON.parse(await readFile(new URL('../assets/map/test_level.json', import.meta.url), 'utf8'));
const freshLevel = () => new Level(gl, data);
const level = freshLevel();
const spawns = level.enemySpawns;
const ground = (x, z, y) => level.groundHeight(x, z, y);
const enemies = () => spawns.map(spawn => createEnemy(spawn, ground));

const FIRST_FLOOR = 0.15, SECOND_FLOOR = 3.55;
const CORRIDOR_X = [-17.19, -12.5];            // entre as paredes do corredor
const inCorridor = spawn => spawn.x > CORRIDOR_X[0] && spawn.x < CORRIDOR_X[1];

test('mapa define 9 inimigos: 3 de cada tipo', () => {
    assert.equal(spawns.length, 9);
    for (const type of Object.keys(ENEMY_TYPES)) {
        assert.equal(spawns.filter(spawn => spawn.type === type).length, 3, type);
    }
});

test('distribuição: 3 no 2º andar (salas); 1º andar com 2 nas pontas do corredor e 4 em salas', () => {
    const upstairs = spawns.filter(spawn => spawn.y === SECOND_FLOOR);
    const downstairs = spawns.filter(spawn => spawn.y === FIRST_FLOOR);
    assert.equal(upstairs.length, 3);
    assert.equal(downstairs.length, 6);
    assert.ok(upstairs.every(spawn => !inCorridor(spawn)));                       // 2º andar: dentro de salas
    const ends = downstairs.filter(inCorridor);
    assert.equal(ends.length, 2);
    assert.ok(ends.some(spawn => spawn.z > -13) && ends.some(spawn => spawn.z < -47));   // uma em cada ponta
    assert.equal(downstairs.filter(spawn => !inCorridor(spawn)).length, 4);       // 4 em salas
});

test('inimigos nascem dentro do prédio, no andar certo e fora de qualquer colisor', () => {
    for (const enemy of enemies()) {
        const { x, y, z } = enemy.position;
        assert.ok(x > -22.2 && x < -7.8 && z > -49.7 && z < -10.8, `${enemy.name} fora do NC2A`);
        assert.ok([FIRST_FLOOR, SECOND_FLOOR].some(floor => Math.abs(y - floor) < 1e-9), `y = ${y}`);
        assert.equal(level.colliders.some(box => intersectsAABB(enemy.collider, box)), false, `${enemy.name} em (${x}, ${z})`);
    }
});

test('nenhum inimigo nasce em sala trancada: todos conseguem sair para o corredor', () => {
    const target = { x: -14.85, z: 0 };
    for (const enemy of enemies()) {
        target.z = enemy.position.z;
        const obstacles = [...level.colliders, ...enemies().filter(other => other.position.x !== enemy.position.x || other.position.z !== enemy.position.z).map(other => other.collider)];
        for (let i = 0; i < 600; i++) enemy.update(1 / 60, target, obstacles, ground);
        assert.ok(Math.abs(enemy.position.x - target.x) < 0.8, `${enemy.name} preso em x = ${enemy.position.x}, z = ${enemy.position.z}`);
    }
});

test('createEnemy usa o tipo do mapa e rejeita tipos desconhecidos', () => {
    const robot = createEnemy({ type: 'robo', x: -19.8, y: SECOND_FLOOR, z: -23.62 }, ground);
    assert.ok(robot instanceof Enemy);
    assert.equal(robot.name, 'Robô');
    assert.ok(Math.abs(robot.position.y - SECOND_FLOOR) < 1e-9);
    assert.throws(() => createEnemy({ type: 'dragao', x: 0, z: 0 }), /desconhecido/);
});

test('unlockDoors remove o colisor e o visual da porta azul', () => {
    const lv = freshLevel();
    const [{ item, collider }] = lv.locks;
    assert.ok(lv.colliders.includes(collider) && lv.items.includes(item));
    assert.equal(lv.unlockDoors(), 1);
    assert.equal(lv.colliders.includes(collider), false);
    assert.equal(lv.items.includes(item), false);
    assert.equal(lv.locks.length, 0);
    assert.equal(lv.unlockDoors(), 0);                // idempotente
});