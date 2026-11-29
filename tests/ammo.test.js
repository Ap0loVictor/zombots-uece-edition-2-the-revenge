import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/game/player.js';
import { Enemy } from '../src/game/enemy.js';
import { WeaponSystem, WEAPON_DEFINITIONS } from '../src/game/weapons.js';
import { Game } from '../src/game/game_main.js';
import { AMMO_RULES, AmmoDrops } from '../src/game/ammo_drops.js';

const gl = { ARRAY_BUFFER: 0, STATIC_DRAW: 0, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} };
const player = (x = 0, z = 0, y = 0) => new Player({ x, y, z }, null);
const controls = (...keys) => {
    const pressed = new Set(keys);
    return { consumePress: key => pressed.delete(key), isPressed: () => false, getMouseDelta: () => ({ x: 0, y: 0 }) };
};
const weapons = magazines => {
    const result = new WeaponSystem(WEAPON_DEFINITIONS.map(() => ({})), {}, WEAPON_DEFINITIONS, undefined, null, magazines);
    result.weapons.forEach((_, index) => result.collect(index));
    result.select(0);
    return result;
};
const finishReload = (w, p) => w.update(5, controls(), p.camera);

test('reserva padrão é ilimitada (compatível com o comportamento anterior)', () => {
    const w = new WeaponSystem(WEAPON_DEFINITIONS.map(() => ({})), {});
    assert.equal(w.magazines, Infinity);
});

test('recarregar gasta 1 pente e enche o pente da arma equipada', () => {
    const w = weapons(2), p = player();
    w.equipped.ammo = 3;
    w.reload();
    assert.equal(w.reloading, true);
    assert.equal(w.magazines, 2);               // ainda não gastou: só ao terminar
    finishReload(w, p);
    assert.equal(w.equipped.ammo, w.equipped.magazineSize);
    assert.equal(w.magazines, 1);
});

test('sem pentes não há recarga; arma vazia fica vazia', () => {
    const w = weapons(0), p = player();
    w.equipped.ammo = 0;
    w.reload();
    assert.equal(w.reloading, false);
    assert.equal(w.canReload, false);
    assert.equal(w.shoot(p.camera), false);
    assert.equal(w.equipped.ammo, 0);
    assert.equal(w.magazines, 0);
});

test('pente cheio não é desperdiçado: arma cheia não recarrega', () => {
    const w = weapons(2);
    w.reload();
    assert.equal(w.reloading, false);
    assert.equal(w.magazines, 2);
});

test('trocar de arma durante a recarga cancela sem gastar o pente', () => {
    const w = weapons(1), p = player();
    w.equipped.ammo = 1;
    w.reload();
    w.select(1);
    finishReload(w, p);
    assert.equal(w.magazines, 1);
    assert.equal(w.weapons[0].ammo, 1);
});

test('o jogador escolhe a arma que recebe o pente', () => {
    const w = weapons(1), p = player();
    w.weapons[0].ammo = 2; w.weapons[3].ammo = 0;   // pistola e sniper quase vazias
    w.select(3);
    w.reload();
    finishReload(w, p);
    assert.equal(w.weapons[3].ammo, w.weapons[3].magazineSize);   // sniper recebeu
    assert.equal(w.weapons[0].ammo, 2);                            // pistola continua como estava
    assert.equal(w.magazines, 0);
});

test('disparar até esvaziar recarrega automaticamente se houver pente', () => {
    const w = weapons(1), p = player();
    w.equipped.ammo = 1;
    w.shoot(p.camera);
    assert.equal(w.equipped.ammo, 0);
    assert.equal(w.reloading, true);
});

test('addMagazines soma à reserva', () => {
    const w = weapons(0);
    w.addMagazines(2);
    assert.equal(w.magazines, 2);
});

const dead = (x = 0, z = 0, y = 0) => { const e = new Enemy('Zumbi', { x, y, z }, [1, 1, 1, 1]); e.health = 0; return e; };

test('cai 1 pente a cada 15 inimigos mortos, no lugar da 15ª morte', () => {
    const drops = new AmmoDrops(gl);
    assert.equal(drops.registerKills(Array.from({ length: 14 }, () => dead())), 0);
    assert.equal(drops.items.length, 0);
    assert.equal(drops.registerKills([dead(7, 3, 0.15)]), 1);
    assert.deepEqual({ x: drops.items[0].x, y: drops.items[0].y, z: drops.items[0].z }, { x: 7, y: 0.15, z: 3 });
    drops.registerKills(Array.from({ length: 14 }, () => dead()));
    assert.equal(drops.items.length, 1);
    drops.registerKills([dead(1, 1)]);
    assert.equal(drops.items.length, 2);                      // 30ª morte
    assert.equal(drops.kills, 30);
});

test('mortes contadas em lotes (vários no mesmo frame) também respeitam o múltiplo de 15', () => {
    const drops = new AmmoDrops(gl);
    assert.equal(drops.registerKills(Array.from({ length: 31 }, () => dead())), 2);
});

test('pente é coletado ao passar por perto, no mesmo andar, e só uma vez', () => {
    const drops = new AmmoDrops(gl), w = weapons(0);
    drops.drop({ x: 5, y: 0.15, z: 0 });
    assert.equal(drops.update(player(0, 0, 0.15), w), 0);                                  // longe
    assert.equal(drops.update(player(5, 0, 3.55), w), 0);                                  // outro andar
    assert.equal(drops.update(player(5 - AMMO_RULES.pickupRadius + 0.1, 0, 0.15), w), 1);  // perto
    assert.equal(w.magazines, 1);
    assert.equal(drops.update(player(5, 0, 0.15), w), 0);
    assert.equal(drops.items.length, 0);
});

test('draw não quebra e restaura o emissivo da malha compartilhada', () => {
    const drops = new AmmoDrops(gl);
    drops.drop({ x: 0, y: 0, z: 0 });
    const calls = [];
    drops.meshes.box.draw = () => calls.push(drops.meshes.box.emissive.join());
    drops.draw({}, 1.5);
    assert.equal(calls.length, 3);
    assert.deepEqual(drops.meshes.box.emissive, [0, 0, 0]);
});

// ---------- integração com o laço do jogo ----------
const ui = () => Object.fromEntries(['menu', 'hud', 'overlay', 'crosshair', 'status', 'title', 'description',
    'health', 'healthCount', 'healthBar', 'healthHint', 'damageFlash', 'restart', 'prompt', 'objective', 'ammo', 'ammoWeapon', 'ammoCount',
    'ammoCapacity', 'ammoProgress', 'ammoHint', 'ammoReserve'].map(key => [key, {
    dataset: {}, style: {}, hidden: false, textContent: '', setAttribute() {}, focus() {},
}]));
const gameWith = ({ magazines = 1, dropsAmmo = true } = {}) => {
    const g = new Game({}, ui());
    g.player = player(); g.weapons = weapons(magazines); g.enemies = [];
    g.level = { colliders: [] }; g.groundHeightAt = () => 0;
    g.weaponPickups = { nearest: () => null };
    g.helmet = { update() {}, canPickup: () => false, state: 'worn', sincePickup: 99 };
    g.audio = { setPlaying() {}, muted: false };
    g.input = { ...controls(), unlock() {} };
    g.ammoDrops = new AmmoDrops(gl);
    g.phases = { current: { dropsAmmo }, update() {}, objective: () => 'Fase teste' };
    g.state = 'playing';
    return g;
};

test('laço do jogo: 15 mortes em fase com dropsAmmo soltam um pente; o jogador o pega andando', () => {
    const g = gameWith();
    g.enemies = Array.from({ length: 15 }, (_, i) => dead(10 + i * 0.01, 10, 0));
    g.update(0.016);
    assert.equal(g.enemies.length, 0);
    assert.equal(g.ammoDrops.items.length, 1);
    g.player.position.x = 10; g.player.position.z = 10;
    g.update(0.016);
    assert.equal(g.ammoDrops.items.length, 0);
    assert.equal(g.weapons.magazines, 2);
    assert.equal(g.notice.text, '+1 pente de munição');
});

test('laço do jogo: fases sem dropsAmmo não contam mortes', () => {
    const g = gameWith({ dropsAmmo: false });
    g.enemies = Array.from({ length: 15 }, () => dead(10, 10, 0));
    g.update(0.016);
    assert.equal(g.ammoDrops.items.length, 0);
    assert.equal(g.ammoDrops.kills, 0);
});

test('HUD mostra os pentes guardados e avisa quando acabam', () => {
    const g = gameWith({ magazines: 3 });
    g.weapons.meleeEquipped = false;
    g.updateAmmoHUD();
    assert.equal(g.ui.ammoReserve.textContent, 'Pentes: 3');
    g.weapons.magazines = 0; g.weapons.equipped.ammo = 1;
    g.updateAmmoHUD();
    assert.equal(g.ui.ammoReserve.textContent, 'Pentes: 0');
    assert.equal(g.ui.ammoHint.textContent, 'Sem pentes!');
});

test('objetivo do HUD vem da fase atual e some fora do jogo', () => {
    const g = gameWith();
    g.updateObjective();
    assert.equal(g.ui.objective.textContent, 'Fase teste');
    assert.equal(g.ui.objective.hidden, false);
    g.state = 'paused';
    g.updateObjective();
    assert.equal(g.ui.objective.hidden, true);
});