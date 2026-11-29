const AXES = ['x', 'y', 'z'];

export function createAABB(center, halfSize) {
    const min = {}, max = {};
    for (const axis of AXES) {
        min[axis] = center[axis] - halfSize[axis];
        max[axis] = center[axis] + halfSize[axis];
    }
    return { min, max };
}

export function intersectsAABB(a, b) {
    return AXES.every(axis => a.min[axis] < b.max[axis] && a.max[axis] > b.min[axis]);
}

// Inclui as faces encostadas: a resolução física impede que os corpos se sobreponham.
export function touchesAABB(a, b, tolerance = 1e-6) {
    return AXES.every(axis => a.min[axis] <= b.max[axis] + tolerance && a.max[axis] >= b.min[axis] - tolerance);
}

// Fração [0, 1] do primeiro impacto, ou null. Varre todo o segmento para não
// saltar paredes finas/inimigos entre frames; radius expande o alvo pelo projétil.
export function segmentAABB(start, end, box, radius = 0) {
    let enter = 0, exit = 1;
    for (const axis of AXES) {
        const delta = end[axis] - start[axis];
        const min = box.min[axis] - radius, max = box.max[axis] + radius;
        if (Math.abs(delta) < 1e-12) {
            if (start[axis] < min || start[axis] > max) return null;
            continue;
        }
        const a = (min - start[axis]) / delta, b = (max - start[axis]) / delta;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
        if (enter > exit) return null;
    }
    return enter;
}

// Pressupõe uma posição inicial livre. Varre cada eixo e desliza nos demais.
// Subpassos limitam o viés da resolução por eixo; a varredura também captura paredes finas.
export function moveAABB(center, halfSize, displacement, obstacles) {
    const position = { ...center };
    const maxStep = Math.min(halfSize.x, halfSize.y, halfSize.z) * 0.5;
    const steps = Math.max(1, Math.ceil(Math.hypot(displacement.x, displacement.y, displacement.z) / maxStep));
    for (let step = 0; step < steps; step++) {
        for (const axis of AXES) {
            const amount = displacement[axis] / steps;
            if (amount === 0) continue;
            const body = createAABB(position, halfSize);
            let destination = position[axis] + amount;
            for (const obstacle of obstacles) {
                const overlapsOtherAxes = AXES.every(other => other === axis ||
                    (body.min[other] < obstacle.max[other] && body.max[other] > obstacle.min[other]));
                if (!overlapsOtherAxes) continue;
                // A soma centro + meia-extensão pode ultrapassar a face por erro
                // de ponto flutuante após encostar; preserve a barreira no próximo frame.
                if (amount > 0 && body.max[axis] <= obstacle.min[axis] + 1e-9) {
                    destination = Math.min(destination, obstacle.min[axis] - halfSize[axis]);
                } else if (amount < 0 && body.min[axis] >= obstacle.max[axis] - 1e-9) {
                    destination = Math.max(destination, obstacle.max[axis] + halfSize[axis]);
                }
            }
            position[axis] = destination;
        }
    }
    return position;
}
