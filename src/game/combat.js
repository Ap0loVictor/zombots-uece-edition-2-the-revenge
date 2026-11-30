import { segmentAABB, touchesAABB } from '../engine/collision.js';

export const MAX_HEALTH = 100;
export const CONTACT_DAMAGE = 15;
export const INVULNERABILITY_DURATION = 1.2;

// Paredes ganham empates; uma bala só atinge o primeiro corpo sólido.
export function firstImpact(start, end, enemies = [], colliders = [], radius = 0) {
    let impact = null;
    for (const collider of colliders) {
        const fraction = segmentAABB(start, end, collider, radius);
        if (fraction !== null && (!impact || fraction < impact.fraction)) impact = { fraction, enemy: null };
    }
    for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const fraction = segmentAABB(start, end, enemy.collider, radius);
        if (fraction !== null && (!impact || fraction < impact.fraction)) impact = { fraction, enemy };
    }
    return impact;
}

export function applyContactDamage(player, enemies) {
    for (const enemy of enemies) {
        if (enemy.alive && touchesAABB(player.collider, enemy.collider)) player.takeDamage(enemy.contactDamage);
    }
}

// Volume de alcance à frente da câmera, limitado pelo ângulo, altura e cenário.
export function meleeHits(camera, weapon, enemies, colliders) {
    const origin = camera.position;
    const forward = { x: -Math.sin(camera.yaw) * Math.cos(camera.pitch),
        y: Math.sin(camera.pitch), z: -Math.cos(camera.yaw) * Math.cos(camera.pitch) };
    return enemies.filter(enemy => {
        if (!enemy.alive) return false;
        const box = enemy.collider;
        const point = Object.fromEntries(['x', 'y', 'z'].map(axis =>
            [axis, Math.max(box.min[axis], Math.min(box.max[axis], origin[axis]))]));
        const delta = { x: point.x - origin.x, y: point.y - origin.y, z: point.z - origin.z };
        const distance = Math.hypot(delta.x, delta.y, delta.z);
        const projection = delta.x * forward.x + delta.y * forward.y + delta.z * forward.z;
        return distance <= weapon.range && projection > 0 && projection >= distance * Math.cos(weapon.halfAngle) &&
            !firstImpact(origin, point, [], colliders);
    });
}
