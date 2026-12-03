import { Matrix4 } from '../engine/matrix.js';
import { firstImpact } from './combat.js';

export function pickupDistance(player, position) {
    return Math.hypot(player.position.x - position.x, player.position.z - position.z);
}

export function canReachPickup(player, position, colliders = []) {
    if (pickupDistance(player, position) >= 1.4 || Math.abs(player.position.y - position.y) >= 1.5) return false;
    const eye = player.camera?.position ?? { ...player.position, y: player.position.y + 1.6 };
    return !firstImpact(eye, { ...position, y: position.y + 0.55 }, [], colliders);
}

export class WeaponPickups {
    constructor(spots, weapons, groundHeight, katanaSpot = null) {
        this.weapons = weapons;
        this.items = spots.map(spot => {
            const index = weapons.weapons.findIndex(weapon => weapon.id === spot.weapon);
            if (index < 0) throw new Error(`Arma desconhecida no mapa: ${spot.weapon}`);
            return { index, yaw: spot.yaw ?? 0,
                position: { x: spot.x, y: groundHeight(spot.x, spot.z, spot.y), z: spot.z } };
        });
        this.katanaItem = katanaSpot ? { name: 'Katana', yaw: katanaSpot.yaw ?? 0,
            position: { x: katanaSpot.x, y: groundHeight(katanaSpot.x, katanaSpot.z, katanaSpot.y), z: katanaSpot.z } } : null;
    }

    nearest(player, colliders) {
        const available = this.items.filter(item => !this.weapons.weapons[item.index].owned &&
            canReachPickup(player, item.position, colliders));
        if (this.katanaItem && !this.weapons.melee.katanaOwned &&
            canReachPickup(player, this.katanaItem.position, colliders)) available.push(this.katanaItem);
        return available
            .sort((a, b) => pickupDistance(player, a.position) - pickupDistance(player, b.position))[0] ?? null;
    }

    collect(item) {
        if (item === this.katanaItem) return this.weapons.collectKatana();
        return this.items.includes(item) && this.weapons.collect(item.index);
    }

    draw(programInfo, elapsed) {
        if (this.katanaItem && !this.weapons.melee.katanaOwned) {
            this.weapons.melee.view?.drawPickup(programInfo, this.katanaItem.position, this.katanaItem.yaw, elapsed);
        }
        for (const item of this.items) {
            const weapon = this.weapons.weapons[item.index];
            if (weapon.owned) continue;
            const mesh = weapon.mesh, { x, y, z } = item.position;
            // Reutiliza o modelo da arma, centralizado e suspenso pouco acima do piso.
            const previousMatrix = mesh.modelMatrix, previousEmissive = mesh.emissive;
            mesh.modelMatrix = Matrix4.multiply(Matrix4.translation(x, y + 0.55 + Math.sin(elapsed * 2) * 0.04, z),
                Matrix4.multiply(Matrix4.rotationY(item.yaw),
                    Matrix4.multiply(Matrix4.scaling(weapon.scale, weapon.scale, weapon.scale),
                        Matrix4.translation(-mesh.centerX, -(mesh.minY + mesh.maxY) / 2, -mesh.centerZ))));
            mesh.emissive = [0.08, 0.07, 0.04];
            mesh.draw(programInfo);
            mesh.modelMatrix = previousMatrix;
            mesh.emissive = previousEmissive;
        }
    }
}
