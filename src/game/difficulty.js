// Atributos aplicados uma única vez a cada inimigo criado e chances de itens por morte.
export const DIFFICULTIES = {
    easy: {
        id: 'easy', label: 'Fácil', description: 'Inimigos mais lentos.',
        speedMultiplier: 0.78, healthMultiplier: 0.72, damageMultiplier: 0.85,
        bossHealth: 400, katanaDamage: 45, ammoDropChance: 0.10, healthDropChance: 0.12,
    },
    medium: {
        id: 'medium', label: 'Médio', description: 'A experiência original.',
        speedMultiplier: 1.05, healthMultiplier: 1.10, damageMultiplier: 1.05,
        bossHealth: 600, katanaDamage: 55, ammoDropChance: 0.16, healthDropChance: 0.20,
    },
    hard: {
        id: 'hard', label: 'Difícil', description: 'Inimigos mais rápidos e resistentes.',
        speedMultiplier: 1.22, healthMultiplier: 1.35, damageMultiplier: 1.20,
        bossHealth: 800, katanaDamage: 79, ammoDropChance: 0.24, healthDropChance: 0.30,
    },
};

export const DEFAULT_DIFFICULTY = 'medium';

// Compatibilidade com chamadas antigas que ainda enviem "normal".
const LEGACY_NORMAL = {
    id: 'normal', speedMultiplier: 1, healthMultiplier: 1, damageMultiplier: 1,
    bossHealth: 800, katanaDamage: 100, ammoDropChance: 1 / 15, healthDropChance: 0.20,
};

export function getDifficulty(id) {
    if (id === 'normal') return LEGACY_NORMAL;
    return DIFFICULTIES[id] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
}

// Aplica os multiplicadores sobre os atributos-base, sem acumular se chamado novamente.
export function applyDifficulty(enemy, id) {
    const difficulty = getDifficulty(id);
    enemy.baseSpeed ??= enemy.speed;
    enemy.baseMaxHealth ??= enemy.maxHealth;
    enemy.baseContactDamage ??= enemy.contactDamage;
    enemy.speed = Math.max(0, enemy.baseSpeed * difficulty.speedMultiplier);
    enemy.maxHealth = enemy.name === 'O Cientista'
        ? difficulty.bossHealth
        : Math.max(1, Math.round(enemy.baseMaxHealth * difficulty.healthMultiplier));
    enemy.health = enemy.maxHealth;
    enemy.contactDamage = Math.max(0, Math.round(enemy.baseContactDamage * difficulty.damageMultiplier));
    return enemy;
}
