import { Matrix4 } from '../engine/matrix.js';
import { createAABB, moveAABB } from '../engine/collision.js';
import { MAX_HEALTH, CONTACT_DAMAGE } from './combat.js';
import { WALK_SPEED, RUN_SPEED } from './player.js';
import { applyDifficulty } from './difficulty.js';

const HIT_FLASH_DURATION = 0.18;

// Atributos do robô (mais resistente e mais forte que o zumbi). O Zombot usa o mesmo dano do robô.
export const ROBOT_HEALTH = 160;
export const ROBOT_CONTACT_DAMAGE = 15;
export const SCIENTIST_HEALTH = 800;

// Tipos usados no mapa ("enemies" em test_level.json). name casa com as malhas carregadas em game_main.js;
// color só aparece se o modelo OBJ não estiver disponível.
// Velocidades relativas ao jogador: zumbi e Zombot = correndo; robô = ponto médio entre andar e correr.
export const ENEMY_TYPES = {
    zumbi: { name: 'Zumbi', color: [0.12, 0.68, 0.22, 1],
        speed: (WALK_SPEED + RUN_SPEED)/2, maxHealth: MAX_HEALTH, contactDamage: CONTACT_DAMAGE },
    robo: { name: 'Robô', color: [0.12, 0.38, 0.9, 1],
        speed: WALK_SPEED, maxHealth: ROBOT_HEALTH, contactDamage: ROBOT_CONTACT_DAMAGE },
    zombot: { name: 'Zombot', color: [0.04, 0.04, 0.05, 1],
        speed: (WALK_SPEED + RUN_SPEED)/2, maxHealth: MAX_HEALTH, contactDamage: ROBOT_CONTACT_DAMAGE },
};

// Chefe final: aguenta bastante dano, corre atrás do jogador e causa mais dano ao contato.
export const SCIENTIST_TYPE = {
    name: 'O Cientista', color: [0.48, 0.12, 0.12, 1],
    speed: WALK_SPEED + (RUN_SPEED - WALK_SPEED) * 0.7,
    maxHealth: SCIENTIST_HEALTH, contactDamage: 25, modelHeight: 2.2,
    halfSize: { x: 0.8, y: 1.15, z: 0.6 },
};

// Cria o inimigo de um ponto de nascimento do mapa; o chão é consultado na altura (y) do andar indicado.
export function createEnemy(spawn, groundHeightAt = () => 0, difficulty = 'normal') {
    const type = spawn.type === 'cientista' ? SCIENTIST_TYPE : ENEMY_TYPES[spawn.type];
    if (!type) throw new Error(`Tipo de inimigo desconhecido no mapa: ${spawn.type}`);
    const y = groundHeightAt(spawn.x, spawn.z, spawn.y ?? 0);
    return applyDifficulty(new Enemy(type.name, { x: spawn.x, y, z: spawn.z }, type.color, type), difficulty);
}
    if (!type) throw new Error(`Tipo de inimigo desconhecido no mapa: ${spawn.type}`);
    const y = groundHeightAt(spawn.x, spawn.z, spawn.y ?? 0);
    return applyDifficulty(new Enemy(type.name, { x: spawn.x, y, z: spawn.z }, type.color, type), difficulty);
}

export class Enemy {
    // stats (opcional): { speed, maxHealth, contactDamage }. Sem ele valem os padrões antigos.
    constructor(name, position, color, stats = {}) {
        this.name = name;
        this.position = { ...position };
        this.color = color;
        this.maxHealth = stats.maxHealth ?? MAX_HEALTH;
        this.health = this.maxHealth;
        this.contactDamage = stats.contactDamage ?? CONTACT_DAMAGE;
        this.modelHeight = stats.modelHeight ?? 1.8;
        this.hitFlash = 0;
        this.speed = stats.speed ?? 1.1;
        this.stopDistance = 0;
        this.halfSize = stats.halfSize ?? { x: 0.46, y: 1.05, z: 0.4 };
        this.yaw = 0;
    }

    get collider() {
        return createAABB({ x: this.position.x, y: this.position.y + this.halfSize.y, z: this.position.z }, this.halfSize);
    }

    get alive() { return this.health > 0; }

    takeDamage(damage) {
        if (!this.alive || !Number.isFinite(damage) || damage <= 0) return false;
        this.health = Math.max(0, this.health - damage);
        this.hitFlash = HIT_FLASH_DURATION;
        return true;
    }

    update(dt, target, obstacles, groundHeightAt = () => 0) {
        if (!this.alive) return;
        this.hitFlash = Math.max(0, this.hitFlash - dt);
        this.position.y = groundHeightAt(this.position.x, this.position.z, this.position.y);
        const dx = target.x - this.position.x;
        const dz = target.z - this.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance === 0) return;
        this.yaw = Math.atan2(dx, dz);
        // Encosta no jogador; os AABBs impedem atravessar cenário e outros corpos.
        const step = Math.min(this.speed * dt, Math.max(0, distance - this.stopDistance));
        if (step === 0) return;
        const center = moveAABB(
            { x: this.position.x, y: this.position.y + this.halfSize.y, z: this.position.z },
            this.halfSize,
            { x: dx / distance * step, y: 0, z: dz / distance * step },
            obstacles,
        );
        this.position.x = center.x;
        this.position.z = center.z;
        this.position.y = groundHeightAt(this.position.x, this.position.z, this.position.y);
    }

    draw(mesh, programInfo, elapsed) {
        if (!this.alive) return;
        const flash = this.hitFlash / HIT_FLASH_DURATION;
        // Vermelho suave que desaparece gradualmente, visível também nas partes escuras.
        mesh.emissive = [0.12 * flash, 0, 0];
        if (mesh.maxY !== undefined) {
            const scale = this.modelHeight / Math.max(mesh.maxY - mesh.minY, 1e-6);
            mesh.color = [1, 1 - 0.35 * flash, 1 - 0.35 * flash, 1];
            mesh.modelMatrix = Matrix4.multiply(
                Matrix4.translation(this.position.x, this.position.y, this.position.z),
                Matrix4.multiply(Matrix4.rotationY(this.yaw),
                    Matrix4.multiply(Matrix4.scaling(scale, scale, scale),
                        Matrix4.translation(-mesh.centerX, -mesh.minY, -mesh.centerZ))),
            );
            mesh.draw(programInfo);
            return;
        }
        // Animação ociosa do modelo de fallback.
        const bob = Math.sin(elapsed * 2 + this.position.x) * 0.035;
        mesh.color = [
            this.color[0] + (1 - this.color[0]) * 0.35 * flash,
            this.color[1] * (1 - 0.35 * flash),
            this.color[2] * (1 - 0.35 * flash),
            this.color[3],
        ];
        mesh.modelMatrix = Matrix4.multiply(Matrix4.translation(this.position.x, 0.8 + bob, this.position.z),
            Matrix4.multiply(Matrix4.rotationY(this.yaw), Matrix4.scaling(0.85, 1.55, 0.62)));
        mesh.draw(programInfo);
        mesh.modelMatrix = Matrix4.multiply(Matrix4.translation(this.position.x, 1.8 + bob, this.position.z),
            Matrix4.multiply(Matrix4.rotationY(this.yaw), Matrix4.scaling(0.58, 0.5, 0.58)));
        mesh.draw(programInfo);
    }
}
