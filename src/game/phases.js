import { createEnemy, ENEMY_TYPES } from './enemy.js';

// O jogo é uma sequência de FASES. Cada fase é um objeto com esta interface (usada pelo PhaseManager):
//   dropsAmmo               → mortes nesta fase contam para o drop de pentes (ver ammo_drops.js)
//   enter(game)             → chamado uma vez, ao começar
//   update(dt, game)        → chamado a cada frame enquanto for a fase atual
//   isComplete(game)        → true quando o jogo deve passar para a próxima fase
//   objective(game)         → texto do HUD
// Para criar uma fase nova: escreva uma classe com essa interface, registre em PHASE_TYPES e acrescente
// uma entrada em STAGES. Nada mais no jogo precisa mudar.

const shuffle = list => {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
};

const inside = (rect, { x, z }) => x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;

// Fase 1: limpar o prédio. Os inimigos vêm de "enemies" no mapa; matar todos abre a porta azul e a fase
// termina quando o jogador sai do prédio.
export class ClearBuildingPhase {
    constructor({ id, name, building, dropsAmmo = false }) {
        Object.assign(this, { id, name, building, dropsAmmo });
        this.unlocked = false;
        this.total = 0;
    }

    enter(game) {
        game.spawnEnemies(game.level.enemySpawns);
        this.total = game.enemies.length;
    }

    update(dt, game) {
        if (!this.unlocked && game.enemies.length === 0) {
            game.level.unlockDoors();
            this.unlocked = true;
            game.notify('A porta azul se abriu');
        }
    }

    isComplete(game) {
        const rect = game.level.buildingRects[this.building];
        return this.unlocked && !!rect && !inside(rect, game.player.position);
    }

    objective(game) {
        return this.unlocked
            ? `Saia do ${this.building}: a porta azul foi aberta`
            : `Elimine os inimigos para abrir a porta azul · restam ${game.enemies.length} de ${this.total}`;
    }
}

// Fase 2 (e outras de horda): inimigos surgindo aos poucos em pontos do mapa (grupo "spawnGroup"), longe do
// jogador, e perseguindo-o. Termina quando todos tiverem sido gerados e mortos.
export class WavePhase {
    constructor({ id, name, spawnGroup, perType = 10, types = Object.keys(ENEMY_TYPES), maxAlive = 8,
        interval = 2.5, minDistance = 16, dropsAmmo = false }) {
        Object.assign(this, { id, name, spawnGroup, perType, types, maxAlive, interval, minDistance, dropsAmmo });
        this.queue = [];
        this.timer = 0;
        this.total = 0;
        this.spawned = 0;
    }

    enter(game) {
        this.queue = shuffle(this.types.flatMap(type => Array(this.perType).fill(type)));   // tipos misturados
        this.total = this.queue.length;
        this.spawned = 0;
        this.timer = 0;
        game.notify(`Fase: ${this.name}`);
    }

    // Sorteia entre os pontos que estão longe o bastante; se o jogador estiver cercado, usa o mais distante.
    pickPoint(game) {
        const points = game.level.spawnPoints[this.spawnGroup] ?? [];
        if (!points.length) throw new Error(`Grupo de spawn desconhecido ou vazio no mapa: ${this.spawnGroup}`);
        const distance = point => Math.hypot(point.x - game.player.position.x, point.z - game.player.position.z);
        const far = points.filter(point => distance(point) >= this.minDistance);
        if (far.length) return far[Math.floor(Math.random() * far.length)];
        return points.reduce((best, point) => (distance(point) > distance(best) ? point : best));
    }

    update(dt, game) {
        this.timer -= dt;
        if (this.timer > 0 || !this.queue.length || game.enemies.length >= this.maxAlive) return;
        const point = this.pickPoint(game);
        game.spawnEnemies([{ type: this.queue.shift(), x: point.x, z: point.z, y: point.y ?? 0 }]);
        this.spawned++;
        this.timer = this.interval;
    }

    isComplete(game) {
        return this.total > 0 && this.queue.length === 0 && game.enemies.length === 0;
    }

    objective(game) {
        const remaining = this.queue.length + game.enemies.length;
        return `Sobreviva · restam ${remaining} de ${this.total} inimigos`;
    }
}

export const PHASE_TYPES = { clear: ClearBuildingPhase, waves: WavePhase };

// Definição das fases, em ordem. As próximas fases entram aqui.
export const STAGES = [
    { type: 'clear', id: 'nc2a', name: 'NC2A', building: 'NC2A', dropsAmmo: true },
    { type: 'waves', id: 'campus', name: 'Campus', spawnGroup: 'campus', perType: 10, maxAlive: 8, unlocks: ['katana'],
        interval: 2.5, minDistance: 16, dropsAmmo: true },
];

export class PhaseManager {
    constructor(game, definitions = STAGES) {
        this.game = game;
        this.phases = definitions.map(definition => {
            const Phase = PHASE_TYPES[definition.type];
            if (!Phase) throw new Error(`Tipo de fase desconhecido: ${definition.type}`);
            const phase = new Phase(definition);
            phase.unlocks = definition.unlocks ?? [];   // o que esta fase libera ao começar (ver Game.grantUnlock)
            return phase;
        });
        this.index = -1;
        this.finished = false;
    }

    get current() { return this.phases[this.index] ?? null; }
    get number() { return this.index + 1; }

    start() {
        this.index = -1;
        this.finished = false;
        this.advance();
    }

    advance() {
        this.index++;
        if (this.index >= this.phases.length) {
            this.finished = true;
            this.game.notify('Todas as fases concluídas');
            return;
        }
        this.current.enter(this.game);
        for (const id of this.current.unlocks ?? []) this.game.grantUnlock?.(id);
    }

    update(dt) {
        if (this.finished || !this.current) return;
        this.current.update(dt, this.game);
        if (this.current.isComplete(this.game)) this.advance();
    }

    objective() {
        if (this.finished) return 'Todas as fases concluídas';
        return `Fase ${this.number}/${this.phases.length} · ${this.current.objective(this.game)}`;
    }
}