import { Matrix4 } from '../engine/matrix.js';
import { Mesh } from '../engine/mesh.js';

// Regras de munição (ajuste aqui).
export const AMMO_RULES = {
    startingMagazines: 2,   // pentes guardados no começo do jogo
    killsPerDrop: 15,       // a cada N inimigos mortos (nas fases com dropsAmmo) cai 1 pente
    pickupRadius: 1.1,      // distância horizontal para pegar o pente (automático, ao passar por cima)
};

// Pentes de munição largados pelos inimigos. Cada um vale 1 pente na reserva do jogador, que ele escolhe
// em qual arma usar (selecione a arma e recarregue com R).
export class AmmoDrops {
    constructor(gl, rules = AMMO_RULES) {
        this.rules = rules;
        this.kills = 0;      // inimigos mortos contados para o drop
        this.items = [];     // { x, y, z, born }
        this.meshes = { box: Mesh.box(gl) };
    }

    // Novo jogo: contagem zerada e nenhum pente no chão.
    reset() {
        this.kills = 0;
        this.items = [];
    }

    // Com chance definida, sorteia por morte; sem ela, mantém o modo antigo de 1 pente a cada N mortes.
    registerKills(enemies, chance = undefined) {
        let dropped = 0;
        if (Number.isFinite(chance)) {
            const probability = Math.max(0, Math.min(1, chance));
            for (const enemy of enemies) {
                if (Math.random() < probability) {
                    this.drop(enemy.position);
                    dropped++;
                }
            }
            return dropped;
        }
        for (const enemy of enemies) {
            this.kills++;
            if (this.kills % this.rules.killsPerDrop === 0) {
                this.drop(enemy.position);
                dropped++;
            }
        }
        return dropped;
    }

    drop({ x, y, z }) {
        this.items.push({ x, y, z, born: null });
    }

    // Recolhe os pentes ao alcance do jogador. Devolve quantos foram pegos.
    update(player, weapons) {
        let collected = 0;
        this.items = this.items.filter(item => {
            const close = Math.hypot(player.position.x - item.x, player.position.z - item.z) <= this.rules.pickupRadius &&
                Math.abs(player.position.y - item.y) < 1.5;
            if (close) {
                weapons.addMagazines(1);
                collected++;
            }
            return !close;
        });
        return collected;
    }

    // Pente girando e flutuando (translação + rotação) com um facho de luz para ser visto no escuro.
    draw(programInfo, elapsed) {
        const mesh = this.meshes.box;
        const T = (x, y, z) => Matrix4.translation(x, y, z), S = (x, y, z) => Matrix4.scaling(x, y, z);
        const parts = [
            { matrix: S(0.07, 0.2, 0.14), color: [0.2, 0.21, 0.23, 1], emissive: [0.05, 0.05, 0.02] },                   // corpo
            { matrix: Matrix4.multiply(T(0, 0.125, 0), S(0.072, 0.05, 0.142)), color: [0.9, 0.65, 0.15, 1], emissive: [0.9, 0.55, 0.1] }, // cartuchos
            { matrix: Matrix4.multiply(T(0, 0.9, 0), S(0.018, 1.6, 0.018)), color: [1, 0.8, 0.3, 1], emissive: [0.8, 0.5, 0.12], fixed: true }, // facho
        ];
        for (const item of this.items) {
            const base = Matrix4.multiply(T(item.x, item.y + 0.45 + Math.sin(elapsed * 2.2 + item.x) * 0.06, item.z),
                Matrix4.rotationY(elapsed * 1.6));
            for (const part of parts) {
                // O facho fica parado no chão; o pente gira e flutua.
                mesh.modelMatrix = Matrix4.multiply(part.fixed ? T(item.x, item.y + 0.2, item.z) : base, part.matrix);
                mesh.color = part.color;
                mesh.specular = 0.4;
                mesh.shininess = 30;
                mesh.emissive = part.emissive;
                mesh.draw(programInfo);
            }
        }
        mesh.emissive = [0, 0, 0];
    }

    dispose() {
        Object.values(this.meshes).forEach(mesh => mesh.dispose());
    }
}
