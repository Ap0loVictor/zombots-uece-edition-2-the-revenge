// Dificuldades do jogo: modelo puro (sem DOM). O Normal é o jogo como ele sempre foi.
// Cada dificuldade só altera dois números dos inimigos:
//   speedDelta  → somado à velocidade base do inimigo (m/s)
//   damageBonus → somado ao dano de contato do inimigo
export const DIFFICULTIES = {
    easy: { id: 'easy', label: 'Fácil', description: 'Inimigos mais lentos.', speedDelta: -1, damageBonus: 0 },
    normal: { id: 'normal', label: 'Normal', description: 'A experiência original.', speedDelta: 0, damageBonus: 0 },
    hard: { id: 'hard', label: 'Difícil', description: 'Inimigos mais rápidos e que causam mais dano.', speedDelta: 0.25, damageBonus: 5 },
};

export const DEFAULT_DIFFICULTY = 'normal';

// Aceita qualquer valor e devolve uma dificuldade válida.
export function getDifficulty(id) {
    return DIFFICULTIES[id] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
}

// Ajusta um inimigo recém-criado. Parte sempre dos valores base, então aplicar duas vezes não acumula.
export function applyDifficulty(enemy, id) {
    const difficulty = getDifficulty(id);
    enemy.baseSpeed ??= enemy.speed;
    enemy.baseContactDamage ??= enemy.contactDamage;
    enemy.speed = Math.max(0, enemy.baseSpeed + difficulty.speedDelta);
    enemy.contactDamage = Math.max(0, enemy.baseContactDamage + difficulty.damageBonus);
    return enemy;
}