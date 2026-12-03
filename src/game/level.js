import { Mesh } from '../engine/mesh.js';
import { Matrix4 } from '../engine/matrix.js';
import { createAABB } from '../engine/collision.js';

// Dois tipos de coisa no mapa:
//  - SUPERFÍCIES (surfaces): mato, asfalto, calçada, ilha da rotatória, faixas pintadas.
//    Não bloqueiam ninguém; só definem a ALTURA DO CHÃO naquele ponto (o jogador sobe o meio-fio).
//  - OBSTÁCULOS (obstacles/trees/paredes): geram colisores AABB que bloqueiam o movimento.
//
// Formatos no JSON (todos no plano XZ):
//   retângulo: "rect": [x0, z0, x1, z1]        círculo: "circle": [cx, cz, raio]

// Porta trancada (state: "locked"): painel azul, levemente luminoso para ser visto no escuro.
const LOCKED_DOOR_COLOR = [0.1, 0.32, 0.9, 1];
const LOCKED_DOOR_EMISSIVE = [0.02, 0.07, 0.25];
const NO_EMISSIVE = [0, 0, 0];

export class Level {
    static async load(gl, url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Falha ao carregar mapa: HTTP ${response.status}.`);
        return new Level(gl, await response.json());
    }

    constructor(gl, data) {
        this.spawn = data.spawn;
        this.helmet = data.helmet ?? { x: data.spawn.x, z: data.spawn.z - 2, yaw: 0 };
        this.weaponPickups = data.weaponPickups ?? [];
        this.katanaPickup = data.katanaPickup ?? null;
        this.enemySpawns = data.enemies ?? [];
        this.spawnPoints = data.spawnPoints ?? {};   // grupos de pontos de nascimento: { grupo: [{ x, z, y? }] }
        this.buildingRects = Object.fromEntries((data.buildings ?? []).map(b => [b._name, Level.normalizeRect(b.rect)]));
        this.locks = [];      // portas trancadas: { item, collider }; some tudo com unlockDoors()
        this.allLocks = [];   // todas as portas trancadas do mapa; lockDoors() as recoloca (novo jogo)
        this.materials = data.materials ?? {};
        const { width, depth, wallHeight: height, wallThickness: thickness } = data;

        this.boxMesh = Mesh.box(gl);
        this.cylinderMesh = Mesh.cylinder(gl);
        this.sphereMesh = Mesh.sphere(gl);
        this.floorMesh = Mesh.plane(gl);
        this.floorMesh.modelMatrix = Matrix4.scaling(width, 1, depth);
        this.floorMesh.color = data.floorColor;
        this.gridMesh = data.showGrid ? this.createGrid(gl, width, depth) : null;

        this.items = [];      // tudo que é desenhado: { mesh, matrix, color, emissive? }
        this.surfaces = [];   // superfícies que contam para a altura do chão
        this.steps = [];      // superfícies de material "solidBelow" (degraus): { rect, base, height }
        this.colliders = [];

        // As faces internas das paredes coincidem com os limites do chão.
        const walls = [
            { center: { x: 0, z: -(depth + thickness) / 2 }, size: { x: width + 2 * thickness, z: thickness } },
            { center: { x: 0, z: (depth + thickness) / 2 }, size: { x: width + 2 * thickness, z: thickness } },
            { center: { x: -(width + thickness) / 2, z: 0 }, size: { x: thickness, z: depth } },
            { center: { x: (width + thickness) / 2, z: 0 }, size: { x: thickness, z: depth } },
        ];
        for (const wall of walls) {
            this.addObstacle({
                rect: [wall.center.x - wall.size.x / 2, wall.center.z - wall.size.z / 2,
                    wall.center.x + wall.size.x / 2, wall.center.z + wall.size.z / 2],
                height, color: data.wallColor,
            });
        }

        // Superfícies primeiro: as árvores consultam a altura do chão onde nascem.
        for (const surface of data.surfaces ?? []) this.addSurface(surface);
        for (const building of data.buildings ?? []) this.addBuilding(building);
        for (const obstacle of data.obstacles ?? []) this.addObstacle(obstacle);
        (data.trees ?? []).forEach((tree, index) => this.addTree(tree, index));
        this.addStairSideWalls();
    }

    // ---------- construção ----------

    material(name) {
        const material = this.materials[name];
        if (!material) throw new Error(`Material desconhecido no mapa: "${name}".`);
        return material;
    }

    static normalizeRect([ax, az, bx, bz]) {
        return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
    }

    addBox(cx, base, cz, sx, height, sz, color, emissive = NO_EMISSIVE) {
        const item = {
            mesh: this.boxMesh, color, emissive,
            matrix: Matrix4.multiply(Matrix4.translation(cx, base + height / 2, cz), Matrix4.scaling(sx, height, sz)),
        };
        this.items.push(item);
        return item;
    }

    addSurface(data) {
        const material = data.material ? this.material(data.material) : {};
        const height = data.height ?? material.height;
        const base = data.base ?? material.base ?? 0;  // laje: a caixa vai de "base" até "height"
        const color = data.color ?? material.color;
        const decal = data.decal ?? material.decal ?? false;
        let surface;
        if (data.rect) {
            const r = Level.normalizeRect(data.rect);
            surface = { height, contains: (x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 };
            this.addBox((r.x0 + r.x1) / 2, base, (r.z0 + r.z1) / 2, r.x1 - r.x0, height - base, r.z1 - r.z0, color);
            if (material.solidBelow) this.steps.push({ rect: r, base, height });
        } else if (data.circle) {
            const [cx, cz, radius] = data.circle;
            surface = { height, contains: (x, z) => (x - cx) ** 2 + (z - cz) ** 2 <= radius * radius };
            this.items.push({
                mesh: this.cylinderMesh, color,
                matrix: Matrix4.multiply(Matrix4.translation(cx, base, cz), Matrix4.scaling(radius, height - base, radius)),
            });
        } else {
            throw new Error(`Superfície "${data._name ?? data.material}" precisa de "rect" ou "circle".`);
        }
        // Faixas pintadas e telhados não contam como chão onde se anda.
        if (!decal) this.surfaces.push(surface);
    }

    // Os degraus são só altura de chão + uma caixa visual: sem colisor, quem está no chão entra de lado
    // "dentro" da escada (por baixo dos degraus) e pode atacar quem sobe ou desce. Para fechar isso, cada
    // degrau ganha uma parede lateral invisível, FORA da faixa por onde se sobe, do chão até o topo do degrau.
    // Quem está no chão não passa; quem já está no degrau (ou no 2º andar) passa por cima. A frente do
    // primeiro degrau e o fim do último ficam abertos (entrada e saída da escada).
    addStairSideWalls(thickness = 0.12) {
        const MARGIN = 0.002;   // o pé de quem está no degrau não encosta no topo da parede
        for (const step of this.steps) {
            const runAlongX = this.steps.some(other => other !== step && Level.rectsShareEdge(other.rect, step.rect) &&
                (Math.abs(other.rect.x1 - step.rect.x0) <= 1e-6 || Math.abs(step.rect.x1 - other.rect.x0) <= 1e-6));
            const runAlongZ = !runAlongX && this.steps.some(other => other !== step && Level.rectsShareEdge(other.rect, step.rect));
            if (!runAlongX && !runAlongZ) continue;   // degrau isolado: não há lado a proteger
            const r = step.rect, top = step.height - MARGIN;
            if (top <= step.base) continue;
            const sides = runAlongX
                ? [{ x0: r.x0, x1: r.x1, z0: r.z0 - thickness, z1: r.z0 }, { x0: r.x0, x1: r.x1, z0: r.z1, z1: r.z1 + thickness }]
                : [{ x0: r.x0 - thickness, x1: r.x0, z0: r.z0, z1: r.z1 }, { x0: r.x1, x1: r.x1 + thickness, z0: r.z0, z1: r.z1 }];
            for (const side of sides) {
                this.colliders.push(createAABB(
                    { x: (side.x0 + side.x1) / 2, y: (step.base + top) / 2, z: (side.z0 + side.z1) / 2 },
                    { x: (side.x1 - side.x0) / 2, y: (top - step.base) / 2, z: (side.z1 - side.z0) / 2 }));
            }
        }
    }

    // Retângulos que se encostam por uma aresta (com trecho em comum maior que zero).
    static rectsShareEdge(a, b, tolerance = 1e-6) {
        const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > tolerance;
        const overlapZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > tolerance;
        const touchX = Math.abs(a.x1 - b.x0) <= tolerance || Math.abs(b.x1 - a.x0) <= tolerance;
        const touchZ = Math.abs(a.z1 - b.z0) <= tolerance || Math.abs(b.z1 - a.z0) <= tolerance;
        return (touchX && overlapZ) || (touchZ && overlapX);
    }

    // collide: false → só aparece (ex.: folha de porta aberta); visible: false → só colide.
    // Devolve { item, collider } (null onde não houver) para quem precisar remover o obstáculo depois.
    addObstacle(data) {
        const r = Level.normalizeRect(data.rect);
        const base = data.base ?? 0;
        const sx = r.x1 - r.x0, sz = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        let item = null, collider = null;
        if (data.visible !== false) item = this.addBox(cx, base, cz, sx, data.height, sz, data.color, data.emissive);
        if (data.collide !== false) {
            collider = createAABB({ x: cx, y: base + data.height / 2, z: cz },
                { x: sx / 2, y: data.height / 2, z: sz / 2 });
            this.colliders.push(collider);
        }
        return { item, collider };
    }

    // ---------- prédios com interior ----------
    // Gera, a partir do JSON: piso térreo, lajes dos andares (com vão opcional para a escada),
    // cobertura e paredes (externas e internas) com portas. Todos os andares repetem a mesma planta.
    addBuilding(b) {
        const r = Level.normalizeRect(b.rect);
        const floors = b.floors ?? 1, floorHeight = b.floorHeight ?? 3.4;
        const slab = b.slab ?? 0.3, floorTop = b.floorTop ?? 0.15;
        const levelOf = floor => floorTop + (floor - 1) * floorHeight;   // altura do piso do andar (1 = térreo)
        const roofTop = levelOf(floors) + floorHeight;
        const wallHeight = floorHeight - slab;                            // pé-direito livre
        const footprint = [r.x0, r.z0, r.x1, r.z1];
        const woodColor = b.doorColor ?? [0.45, 0.3, 0.18, 1];

        this.addSurface({ rect: footprint, height: floorTop, color: b.floorColor });
        for (let floor = 2; floor <= floors; floor++) {
            const pieces = b.slabHole ? Level.subtractRect(footprint, b.slabHole) : [footprint];
            for (const rect of pieces) {
                this.addSurface({ rect, base: levelOf(floor) - slab, height: levelOf(floor), color: b.slabColor });
            }
        }
        this.addSurface({ rect: footprint, base: roofTop - slab, height: roofTop, color: b.roofColor, decal: true });

        for (const wall of b.walls ?? []) {
            const doorsOn = floor => (wall.doors ?? []).filter(d => (d.floors ?? [...Array(floors)].map((_, i) => i + 1)).includes(floor));
            if (wall.span) {
                // Parede externa: uma peça só, do chão ao teto; as portas ficam no térreo.
                this.addWall(wall, 0, roofTop - slab, floorTop, doorsOn(1), b.color, woodColor);
            } else {
                for (const floor of wall.floors ?? [...Array(floors)].map((_, i) => i + 1)) {
                    this.addWall(wall, levelOf(floor), wallHeight, levelOf(floor), doorsOn(floor), b.interiorColor, woodColor);
                }
            }
        }
    }

    // wall.line = [x0, z0, x1, z1] (paralela a um eixo); portas: { at, width, height, state, swing, leaf }
    addWall(wall, base, height, doorBase, doors, color, woodColor) {
        const [ax, az, bx, bz] = wall.line;
        const alongX = az === bz;
        const thickness = wall.thickness ?? 0.2;
        const fixed = alongX ? az : ax;
        const start = alongX ? Math.min(ax, bx) : Math.min(az, bz);
        const end = alongX ? Math.max(ax, bx) : Math.max(az, bz);
        const piece = (s0, s1, y0, h, pieceColor, collide = true, t = thickness, offset = 0, emissive) => {
            if (s1 - s0 < 1e-6 || h < 1e-6) return null;
            const rect = alongX
                ? [s0, fixed + offset - t / 2, s1, fixed + offset + t / 2]
                : [fixed + offset - t / 2, s0, fixed + offset + t / 2, s1];
            return this.addObstacle({ rect, base: y0, height: h, color: pieceColor, collide, emissive });
        };
        let cursor = start;
        for (const door of [...doors].sort((p, q) => p.at - q.at)) {
            const width = door.width ?? 1.5, doorHeight = door.height ?? 2.1;
            const s0 = door.at - width / 2, s1 = door.at + width / 2;
            piece(cursor, s0, base, height, color);                                       // parede até a porta
            piece(s0, s1, doorBase + doorHeight, base + height - doorBase - doorHeight, color); // verga
            if (door.state === 'locked') {
                // Porta trancada: painel colorido que bloqueia o vão até unlockDoors().
                const lock = piece(s0, s1, doorBase, doorHeight, door.color ?? LOCKED_DOOR_COLOR, true,
                    thickness * 0.6, 0, LOCKED_DOOR_EMISSIVE);
                this.locks.push(lock);
                this.allLocks.push(lock);
            } else if (door.state === 'closed') {
                piece(s0, s1, doorBase, doorHeight, woodColor, true, thickness * 0.6);    // folha fechada
            } else if (door.leaf !== false) {
                // Folha aberta a 90°, só visual, junto ao batente, virada para dentro da sala.
                const swing = door.swing ?? 1, leafLength = width - 0.1;
                const leafRect = alongX
                    ? [s0 - 0.025, fixed, s0 + 0.025, fixed + swing * leafLength]
                    : [fixed, s0 - 0.025, fixed + swing * leafLength, s0 + 0.025];
                this.addObstacle({ rect: leafRect, base: doorBase, height: doorHeight - 0.05, color: woodColor, collide: false });
            }
            cursor = s1;
        }
        piece(cursor, end, base, height, color);
    }

    // Remove (visual e colisor) todas as portas trancadas. Devolve quantas foram abertas.
    unlockDoors() {
        const opened = this.locks.length;
        for (const { item, collider } of this.locks) {
            const itemIndex = this.items.indexOf(item);
            if (itemIndex >= 0) this.items.splice(itemIndex, 1);
            const colliderIndex = this.colliders.indexOf(collider);
            if (colliderIndex >= 0) this.colliders.splice(colliderIndex, 1);
        }
        this.locks = [];
        return opened;
    }

    // Recoloca (visual e colisor) as portas abertas por unlockDoors(). Devolve quantas foram trancadas.
    lockDoors() {
        let closed = 0;
        for (const lock of this.allLocks) {
            if (this.locks.includes(lock)) continue;
            if (lock.item) this.items.push(lock.item);
            if (lock.collider) this.colliders.push(lock.collider);
            this.locks.push(lock);
            closed++;
        }
        return closed;
    }

    // Retângulo menos um retângulo interno: devolve até 4 peças.
    static subtractRect(outer, hole) {
        const o = Level.normalizeRect(outer), h = Level.normalizeRect(hole);
        return [
            [o.x0, o.z0, h.x0, o.z1], [h.x1, o.z0, o.x1, o.z1],
            [h.x0, o.z0, h.x1, h.z0], [h.x0, h.z1, h.x1, o.z1],
        ].filter(([x0, z0, x1, z1]) => x1 - x0 > 1e-6 && z1 - z0 > 1e-6);
    }

    // Árvore: tronco (cilindro) + copa (esfera achatada). Só o tronco colide;
    // a copa fica acima da altura dos olhos (1,6), então dá para passar por baixo.
    addTree([x, z, scale = 1], index) {
        const base = this.groundHeight(x, z);
        const trunkHeight = 2.2 * scale, trunkRadius = 0.28 * scale;
        this.items.push({
            mesh: this.cylinderMesh, color: [0.36, 0.24, 0.14, 1],
            matrix: Matrix4.multiply(Matrix4.translation(x, base, z), Matrix4.scaling(trunkRadius, trunkHeight, trunkRadius)),
        });
        // Tonalidades alternadas, para o mato não parecer uma cópia só.
        const greens = [[0.12, 0.42, 0.14, 1], [0.18, 0.5, 0.18, 1], [0.1, 0.36, 0.16, 1]];
        this.items.push({
            mesh: this.sphereMesh, color: greens[index % greens.length],
            matrix: Matrix4.multiply(Matrix4.translation(x, base + 3.4 * scale, z),
                Matrix4.scaling(1.8 * scale, 1.4 * scale, 1.8 * scale)),
        });
        this.colliders.push(createAABB({ x, y: base + trunkHeight / 2, z },
            { x: trunkRadius + 0.1, y: trunkHeight / 2, z: trunkRadius + 0.1 }));
    }

    // ---------- consulta ----------

    // Altura do chão em (x, z) para quem está na altura y: a mais alta entre as superfícies que contêm
    // o ponto e que estão ao alcance do degrau (até y + reach). Assim a laje do 2º andar só vale para quem
    // está nela, e o térreo continua sendo o chão de quem está embaixo. Sem y: a mais alta de todas.
    groundHeight(x, z, y = Infinity, reach = 0.5) {
        let height = 0;
        for (const surface of this.surfaces) {
            if (surface.height > height && surface.height <= y + reach && surface.contains(x, z)) height = surface.height;
        }
        return height;
    }

    createGrid(gl, width, depth) {
        const positions = [], normals = [];
        const rectangle = (x0, z0, x1, z1) => {
            positions.push(x0, 0.003, z0, x0, 0.003, z1, x1, 0.003, z1,
                x0, 0.003, z0, x1, 0.003, z1, x1, 0.003, z0);
            for (let i = 0; i < 6; i++) normals.push(0, 1, 0);
        };
        for (let x = -width / 2 + 1; x < width / 2; x++) rectangle(x - 0.012, -depth / 2, x + 0.012, depth / 2);
        for (let z = -depth / 2 + 1; z < depth / 2; z++) rectangle(-width / 2, z - 0.012, width / 2, z + 0.012);
        const mesh = new Mesh(gl, positions, normals);
        mesh.color = [0.28, 0.36, 0.39, 1];
        return mesh;
    }

    draw(programInfo) {
        this.floorMesh.draw(programInfo);
        this.gridMesh?.draw(programInfo);
        for (const item of this.items) {
            item.mesh.modelMatrix = item.matrix;
            item.mesh.color = item.color;
            item.mesh.emissive = item.emissive ?? NO_EMISSIVE;
            item.mesh.draw(programInfo);
        }
    }

    dispose() {
        this.floorMesh.dispose();
        this.gridMesh?.dispose();
        this.boxMesh.dispose();
        this.cylinderMesh.dispose();
        this.sphereMesh.dispose();
    }
}
