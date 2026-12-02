import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, WALK_SPEED, RUN_SPEED } from '../src/game/player.js';
import { ENEMY_TYPES, ROBOT_CONTACT_DAMAGE, ROBOT_HEALTH, createEnemy } from '../src/game/enemy.js';
import { CONTACT_DAMAGE, MAX_HEALTH, applyContactDamage } from '../src/game/combat.js';

const make = type => createEnemy({ type, x: 0, z: 0, y: 0 });

test('o jogador usa as constantes de velocidade que os inimigos tomam como referência', () => {
    const player = new Player({ x: 0, y: 0, z: 0 }, null);
    assert.equal(player.walkSpeed, WALK_SPEED);
    assert.equal(player.runSpeed, RUN_SPEED);
    assert.ok(WALK_SPEED < RUN_SPEED);
});

test('zumbi anda na velocidade do jogador correndo', () => {
    assert.equal(make('zumbi').speed, RUN_SPEED);
});

test('robô anda entre a velocidade do jogador andando e correndo', () => {
    const { speed } = make('robo');
    assert.ok(speed > WALK_SPEED && speed < RUN_SPEED, `speed = ${speed}`);
});

test('zombot tem a velocidade do zumbi', () => {
    assert.equal(make('zombot').speed, make('zumbi').speed);
});

test('nenhum inimigo é mais lento que o jogador andando', () => {
    for (const type of Object.keys(ENEMY_TYPES)) assert.ok(make(type).speed > WALK_SPEED, type);
});

test('robô tem mais vida e mais dano que o zumbi', () => {
    const robot = make('robo'), zombie = make('zumbi');
    assert.ok(robot.maxHealth > zombie.maxHealth && robot.health === robot.maxHealth);
    assert.ok(robot.contactDamage > zombie.contactDamage);
    assert.equal(robot.maxHealth, ROBOT_HEALTH);
    assert.equal(robot.contactDamage, ROBOT_CONTACT_DAMAGE);
});

test('zombot tem o dano do robô e a vida do zumbi', () => {
    const zombot = make('zombot');
    assert.equal(zombot.contactDamage, make('robo').contactDamage);
    assert.equal(zombot.maxHealth, make('zumbi').maxHealth);
});

test('zumbi mantém os valores originais de vida e dano', () => {
    const zombie = make('zumbi');
    assert.equal(zombie.maxHealth, MAX_HEALTH);
    assert.equal(zombie.contactDamage, CONTACT_DAMAGE);
});

test('o dano de contato de cada tipo é o que chega ao jogador', () => {
    for (const [type, damage] of [['zumbi', CONTACT_DAMAGE], ['robo', ROBOT_CONTACT_DAMAGE], ['zombot', ROBOT_CONTACT_DAMAGE]]) {
        const player = new Player({ x: 0, y: 0, z: 0 }, null);
        applyContactDamage(player, [make(type)]);
        assert.equal(player.maxHealth - player.health, damage, type);
    }
});

test('Enemy criado sem atributos mantém os padrões antigos (compatibilidade)', async () => {
    const { Enemy } = await import('../src/game/enemy.js');
    const enemy = new Enemy('Zumbi', { x: 0, y: 0, z: 0 }, [1, 1, 1, 1]);
    assert.deepEqual([enemy.speed, enemy.maxHealth, enemy.contactDamage], [1.1, MAX_HEALTH, CONTACT_DAMAGE]);
});

test('robô morre só depois de absorver o dobro de dano', () => {
    const robot = make('robo'), zombie = make('zumbi');
    robot.takeDamage(MAX_HEALTH);
    zombie.takeDamage(MAX_HEALTH);
    assert.equal(robot.alive, true);
    assert.equal(zombie.alive, false);
    robot.takeDamage(MAX_HEALTH);
    assert.equal(robot.alive, false);
});