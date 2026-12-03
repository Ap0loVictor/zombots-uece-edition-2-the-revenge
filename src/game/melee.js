import { meleeHits } from './combat.js';

export const MELEE_DEFINITIONS = [
    { name: 'Soco', sound: 'soco', duration: 0.38, damage: 35, range: 1.3,
        halfAngle: Math.PI / 6, hitStart: 0.10, hitEnd: 0.18 },
    { name: 'Katana', sound: 'katana', duration: 0.62, damage: 100, range: 2.1,
        halfAngle: Math.PI / 3, hitStart: 0.16, hitEnd: 0.30 },
];

export class MeleeSystem {
    constructor(view = null) {
        this.view = view;
        this.selected = 0;
        this.katanaOwned = false;
        this.attack = null;
        this.onSwing = () => {};
    }

    get equipped() { return MELEE_DEFINITIONS[this.selected]; }
    get attacking() { return this.attack !== null; }

    cycle() {
        this.selected = (this.selected + 1) % MELEE_DEFINITIONS.length;
    }

    swing() {
        if (this.attacking) return;
        // Trocar a seleção durante o golpe não troca sua animação nem seu som.
        this.attack = { index: this.selected, elapsed: 0, hitTargets: new Set() };
        this.onSwing(this.equipped);
    }

    update(dt, camera, { enemies = [], colliders = [], katanaDamage } = {}) {
        if (!this.attack) return;
        const previous = this.attack.elapsed;
        this.attack.elapsed += dt;
        const weapon = MELEE_DEFINITIONS[this.attack.index];
        const damage = weapon.name === 'Katana' && Number.isFinite(katanaDamage)
            ? Math.max(0, katanaDamage)
            : weapon.damage;
        // Interseção de intervalos também captura um frame que atravessa toda a janela do golpe.
        if (camera && dt > 0 && previous <= weapon.hitEnd && this.attack.elapsed >= weapon.hitStart) {
            for (const enemy of meleeHits(camera, weapon, enemies, colliders)) {
                if (this.attack.hitTargets.has(enemy)) continue;
                enemy.takeDamage(damage);
                this.attack.hitTargets.add(enemy);
            }
        }
        if (this.attack.elapsed + 1e-9 >= weapon.duration) this.attack = null;
    }

    cancel() { this.attack = null; }

    // Novo jogo: volta ao soco, sem golpe em andamento.
    reset() {
        this.cancel();
        this.selected = 0;
        this.katanaOwned = false;
    }

    draw(programInfo) {
        const index = this.attack?.index ?? this.selected;
        const progress = this.attack ? this.attack.elapsed / MELEE_DEFINITIONS[index].duration : null;
        this.view?.draw(programInfo, index, progress);
    }

    dispose() {
        this.cancel();
        this.view?.dispose();
    }
}
