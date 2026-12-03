import { Matrix4 } from '../engine/matrix.js';
import { Mesh } from '../engine/mesh.js';

export const HEALTH_DROP_RULES = {
    chance: 0.2,          // 1 em cada 5 inimigos, em média
    healAmount: 20,
    pickupRadius: 1.1,
};

// Kits médicos deixados aleatoriamente pelos inimigos.
export class HealthDrops {
    constructor(gl, rules = HEALTH_DROP_RULES) {
        this.rules = rules;
        this.items = [];
        this.mesh = Mesh.box(gl);
    }

    reset() {
        this.items = [];
    }

    registerKills(enemies, chance = this.rules.chance) {
        let dropped = 0;
        const probability = Math.max(0, Math.min(1, chance));
        for (const enemy of enemies) {
            if (Math.random() >= probability) continue;
            this.items.push({ ...enemy.position });
            dropped++;
        }
        return dropped;
    }

    update(player) {
        let restored = 0;
        this.items = this.items.filter(item => {
            const close = Math.hypot(player.position.x - item.x, player.position.z - item.z) <= this.rules.pickupRadius &&
                Math.abs(player.position.y - item.y) < 1.5;
            if (!close) return true;
            const amount = player.heal(this.rules.healAmount);
            if (!amount) return true;
            restored += amount;
            return false;
        });
        return restored;
    }

    draw(programInfo, elapsed) {
        for (const item of this.items) {
            const bob = Math.sin(elapsed * 2.4 + item.x) * 0.05;
            const base = Matrix4.multiply(
                Matrix4.translation(item.x, item.y + 0.42 + bob, item.z),
                Matrix4.rotationY(elapsed * 1.4),
            );
            this.mesh.color = [1, 0.22, 0.18, 1];
            this.mesh.emissive = [0.85, 0.09, 0.04];
            this.mesh.modelMatrix = Matrix4.multiply(base, Matrix4.scaling(0.13, 0.42, 0.13));
            this.mesh.draw(programInfo);
            this.mesh.modelMatrix = Matrix4.multiply(base, Matrix4.scaling(0.42, 0.13, 0.13));
            this.mesh.draw(programInfo);
        }
        this.mesh.emissive = [0, 0, 0];
    }

    dispose() {
        this.mesh.dispose();
    }
}
