import { Game } from './src/game/game_main.js';

const game = new Game(document.getElementById('game-canvas'), {
    menu: document.getElementById('main-menu'),
    hud: document.getElementById('hud'),
    hints: document.getElementById('hud-hints'),
    overlay: document.getElementById('overlay'),
    title: document.getElementById('overlay-title'),
    description: document.getElementById('overlay-description'),
    crosshair: document.getElementById('crosshair'),
    status: document.getElementById('status'),
    ammo: document.getElementById('ammo'),
    ammoWeapon: document.getElementById('ammo-weapon'),
    ammoCount: document.getElementById('ammo-count'),
    ammoCapacity: document.getElementById('ammo-capacity'),
    ammoProgress: document.getElementById('ammo-progress'),
    prompt: document.getElementById('prompt'),
    objective: document.getElementById('objective'),
    bossHealth: document.getElementById('boss-health'),
    bossHealthCount: document.getElementById('boss-health-count'),
    bossHealthBar: document.getElementById('boss-health-bar'),
    ammoReserve: document.getElementById('ammo-reserve'),
    ammoHint: document.getElementById('ammo-hint'),
    health: document.getElementById('health'),
    healthCount: document.getElementById('health-count'),
    healthBar: document.getElementById('health-bar'),
    healthHint: document.getElementById('health-hint'),
    damageFlash: document.getElementById('damage-flash'),
    deathScreen: document.getElementById('death-screen'),
    victoryScreen: document.getElementById('victory-screen'),
});

game.init().catch(error => game.fail(error));
