// Telas de fim de partida: morte ("Você morreu") e vitória (todas as fases concluídas).
// Como o menu, é HTML/CSS comum; a marcação fica em index.html e este módulo só preenche e liga os botões.
//   data-end-action="restart" → onRestart (recomeça da fase 1, direto no jogo)
//   data-end-action="menu"    → onMenu    (recomeça e volta ao menu inicial)
//   data-stat="time|kills|phase" → preenchidos com o resumo da partida

// Tempo (s) até os botões da tela de morte aparecerem: igual ao fim da animação do título no CSS.
export const DEATH_REVEAL_SECONDS = 3;

export function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const minutes = Math.floor(total / 60), rest = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

// summary: { time, kills, phase, phases, phaseName } (ver Game.runSummary)
export function summaryStats({ time = 0, kills = 0, phase = 1, phases = 1, phaseName = '' } = {}) {
    return {
        time: formatDuration(time),
        kills: String(kills),
        phase: `${phase}/${phases}${phaseName ? ` · ${phaseName}` : ''}`,
    };
}

export class EndScreens {
    constructor({ death, victory }, { onRestart = () => {}, onMenu = () => {} } = {}) {
        this.screens = { death, victory };
        this.onRestart = onRestart;
        this.onMenu = onMenu;
        this.revealTimer = null;
        this.events = new AbortController();
        const options = { signal: this.events.signal };
        for (const screen of Object.values(this.screens)) {
            screen?.addEventListener('click', event => this.onClick(event), options);
        }
    }

    get current() {
        return Object.keys(this.screens).find(name => this.screens[name] && !this.screens[name].hidden) ?? null;
    }

    onClick(event) {
        const button = event.target.closest('[data-end-action]');
        if (!button || button.disabled) return;
        const action = button.dataset.endAction;
        if (action === 'restart') this.onRestart();
        else if (action === 'menu') this.onMenu();
    }

    showDeath(summary) {
        this.show('death', summary);
        const screen = this.screens.death;
        const actions = screen.querySelector('[data-end-actions]');
        // Os botões só aparecem depois do título, para um clique perdido não pular a tela.
        actions.inert = true;
        screen.classList.remove('is-ready');
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        this.revealTimer = setTimeout(() => {
            this.revealTimer = null;
            actions.inert = false;
            screen.classList.add('is-ready');
            screen.querySelector('[data-end-action="restart"]')?.focus({ preventScroll: true });
        }, reduced ? 0 : DEATH_REVEAL_SECONDS * 1000);
    }

    showVictory(summary) {
        this.show('victory', summary);
        this.screens.victory.querySelector('[data-end-action="menu"]')?.focus({ preventScroll: true });
    }

    show(name, summary) {
        this.hide();
        const screen = this.screens[name];
        const stats = summaryStats(summary);
        for (const node of screen.querySelectorAll('[data-stat]')) node.textContent = stats[node.dataset.stat] ?? '';
        // Recomeça as animações de CSS a cada vez que a tela aparece.
        screen.classList.remove('is-shown');
        screen.hidden = false;
        void screen.offsetWidth;
        screen.classList.add('is-shown');
        document.body.dataset.screen = name;
    }

    hide() {
        clearTimeout(this.revealTimer);
        this.revealTimer = null;
        for (const screen of Object.values(this.screens)) {
            if (!screen) continue;
            if (screen.contains(document.activeElement)) document.activeElement.blur();
            screen.hidden = true;
            screen.classList.remove('is-shown', 'is-ready');
        }
        delete document.body.dataset.screen;
    }

    dispose() {
        clearTimeout(this.revealTimer);
        this.events.abort();
    }
}
