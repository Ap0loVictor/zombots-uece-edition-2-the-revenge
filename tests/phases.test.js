import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Level } from '../src/game/level.js';
import { createEnemy } from '../src/game/enemy.js';
import { PhaseManager, STAGES, WavePhase, ClearBuildingPhase } from '../src/game/phases.js';
import { createAABB, intersectsAABB } from '../src/engine/collision.js';

const gl = { ARRAY_BUFFER: 0, STATIC_DRAW: 0, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} };
const data = JSON.parse(await readFile(new URL('../assets/map/test_level.json', import.meta.url), 'utf8'));

// Jogo mínimo: o que as fases usam (level, player, enemies, spawnEnemies, notify).
const fakeGame = (player = { x: -9, y: 0.15, z: -31.75 }) => {
    const level = new Level(gl, data);
    const game = {
        level, player: { position: { ...player } }, enemies: [], notices: [],
        groundHeightAt: (x, z, y) => level.groundHeight(x, z, y),
        spawnEnemies(list) { for (const spawn of list) this.enemies.push(createEnemy(spawn, this.groundHeightAt)); },
        notify(text) { this.notices.push(text); },
    };
    return game;
};
const kill = (game, count = game.enemies.length) => game.enemies.splice(0, count);
const OUTSIDE = { x: -5, y: 0.15, z: -31.75 };

test('fase 1 cria os 9 inimigos do NC2A e mostra o objetivo', () => {
    const game = fakeGame(), phases = new PhaseManager(game);
    phases.start();
    assert.equal(game.enemies.length, 9);
    assert.equal(phases.number, 1);
    assert.match(phases.objective(), /Fase 1\/2 · .*restam 9 de 9/);
});

test('fase 1: a porta azul só abre com o último inimigo morto; a fase só acaba quando o jogador sai', () => {
    const game = fakeGame(), phases = new PhaseManager(game);
    phases.start();
    kill(game, 8);
    phases.update(0.016);
    assert.equal(game.level.locks.length, 1);                 // ainda trancada
    kill(game);
    phases.update(0.016);
    assert.equal(game.level.locks.length, 0);                 // aberta
    assert.ok(game.notices.includes('A porta azul se abriu'));
    assert.equal(phases.number, 1);                           // dentro do prédio: continua na fase 1
    assert.match(phases.objective(), /Saia do NC2A/);
    game.player.position = { ...OUTSIDE };
    phases.update(0.016);
    assert.equal(phases.number, 2);                           // saiu: fase 2
});

test('fase 1 não termina se o jogador sair com a porta ainda trancada (não consegue; e mesmo assim não avança)', () => {
    const game = fakeGame(OUTSIDE), phases = new PhaseManager(game);
    phases.start();
    phases.update(0.016);
    assert.equal(phases.number, 1);
});

const startWaves = (player = OUTSIDE) => {
    const game = fakeGame(), phases = new PhaseManager(game);   // jogador começa dentro do prédio
    phases.start(); kill(game); phases.update(0.016);
    game.player.position = { ...player }; phases.update(0.016);
    kill(game);                                               // zera o que a fase 2 já tiver criado
    return { game, phases, wave: phases.current };
};

test('fase 2: 30 inimigos, 10 de cada tipo, gerados aos poucos', () => {
    const { game, phases, wave } = startWaves();
    assert.ok(wave instanceof WavePhase);
    assert.equal(wave.total, 30);
    assert.equal(wave.queue.filter(t => t === 'zumbi').length, 10);
    assert.equal(wave.queue.filter(t => t === 'robo').length, 10);
    assert.equal(wave.queue.filter(t => t === 'zombot').length, 10);
    wave.timer = 0; wave.spawned = 0;
    const before = game.enemies.length;
    phases.update(0.016);
    assert.equal(game.enemies.length, before + 1);            // um por vez
    phases.update(0.016);
    assert.equal(game.enemies.length, before + 1);            // intervalo ainda não passou
    phases.update(wave.interval);
    assert.equal(game.enemies.length, before + 2);
});

test('fase 2: respeita o máximo de vivos, o spawn longe do jogador e fora do NC2A', () => {
    const { game, phases, wave } = startWaves();
    const seen = [];
    for (let i = 0; i < 400; i++) {
        phases.update(wave.interval);
        assert.ok(game.enemies.length <= wave.maxAlive);
        for (const enemy of game.enemies) {
            if (!seen.includes(enemy)) {
                seen.push(enemy);
                const d = Math.hypot(enemy.position.x - game.player.position.x, enemy.position.z - game.player.position.z);
                assert.ok(d >= wave.minDistance, `nasceu a ${d.toFixed(1)} m do jogador`);
                const r = game.level.buildingRects.NC2A;
                assert.ok(!(enemy.position.x >= r.x0 && enemy.position.x <= r.x1 && enemy.position.z >= r.z0 && enemy.position.z <= r.z1));
            }
        }
        if (game.enemies.length === wave.maxAlive) kill(game, 4);   // o jogador vai matando
        if (phases.finished) break;
    }
    assert.equal(wave.spawned, 30);
});

test('fase 2 termina quando todos foram gerados e mortos; depois o jogo mostra o fim das fases definidas', () => {
    const { game, phases, wave } = startWaves();
    while (wave.queue.length) { phases.update(wave.interval); kill(game); }
    phases.update(0.016);
    assert.equal(phases.finished, true);
    assert.match(phases.objective(), /concluídas/);
    phases.update(1);                                         // seguro após o fim
});

test('pontos de spawn do campus: livres, fora do NC2A e suficientes', () => {
    const level = new Level(gl, data);
    const points = level.spawnPoints.campus;
    assert.ok(points.length >= 10);
    const r = level.buildingRects.NC2A;
    for (const { x, z } of points) {
        const y = level.groundHeight(x, z, 0.2);
        assert.equal(level.colliders.some(box => intersectsAABB(createAABB({ x, y: y + 1.05, z }, { x: 0.46, y: 1.05, z: 0.4 }), box)), false, `(${x}, ${z}) em colisor`);
        assert.ok(x < r.x0 - 1 || x > r.x1 + 1 || z < r.z0 - 1 || z > r.z1 + 1, `(${x}, ${z}) dentro do NC2A`);
    }
});

test('definição das fases: tipos conhecidos e erros claros', () => {
    assert.deepEqual(STAGES.map(stage => stage.id), ['nc2a', 'campus']);
    assert.ok(new PhaseManager(fakeGame()).phases[0] instanceof ClearBuildingPhase);
    assert.throws(() => new PhaseManager(fakeGame(), [{ type: 'inexistente' }]), /desconhecido/);
    const game = fakeGame();
    const bad = new WavePhase({ id: 'x', name: 'x', spawnGroup: 'nada' });
    assert.throws(() => bad.pickPoint(game), /spawn/);
});

test('uma fase nova entra só com classe + registro: avança em ordem', () => {
    const log = [];
    class Instant { constructor({ id }) { this.id = id; } enter() { log.push(`enter ${this.id}`); } update() {} isComplete() { return true; } objective() { return this.id; } }
    const game = fakeGame();
    const phases = new PhaseManager(game, []);
    phases.phases = ['a', 'b'].map(id => new Instant({ id }));
    phases.start();
    phases.update(0.016);
    phases.update(0.016);
    assert.deepEqual(log, ['enter a', 'enter b']);
    assert.equal(phases.finished, true);
});