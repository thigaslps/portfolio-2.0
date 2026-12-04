import { buildConstellation, type Constellation } from "./constellation";
import type { Fit, ShapeId } from "./types";

/**
 * Gera as posições das partículas de cada forma. As formas comuns ficam num
 * espaço local de ~1 x 1 (centro na origem, y para cima) e o palco as encaixa
 * no espaço vazio da seção; o nome do hero sai em pixels, relativo ao centro do
 * próprio título, para cobrir as letras do DOM.
 */

export type Viewport = { width: number; height: number };

export type ShapeData = {
  /** xyz + brilho (0 a 1) de cada partícula. */
  dust: Float32Array;
  constellation: Constellation | null;
  fit: Fit | "screen";
};

export type ShapeMotion = {
  /** Giro em radianos por segundo em torno do eixo y da forma. */
  spin: number;
  /** Inclinação fixa em torno do eixo x (radianos). */
  tilt: number;
  /** Multiplicador do tamanho do espaço reservado. */
  scale: number;
};

const FLAT: ShapeMotion = { spin: 0, tilt: 0, scale: 1 };

export const SHAPE_MOTION: Record<ShapeId, ShapeMotion> = {
  name: FLAT,
  field: { spin: 0.07, tilt: 1.08, scale: 1.05 },
  interface: FLAT,
  api: { spin: 0.22, tilt: 0.25, scale: 1.05 },
  database: { spin: 0.3, tilt: 0.42, scale: 1.1 },
  deploy: { spin: 0.25, tilt: 0.3, scale: 0.85 },
  contact: FLAT,
  chegowia: FLAT,
  spellchecker: FLAT,
  apiTask: { ...FLAT, scale: 0.95 },
  taskManager: FLAT,
};

/** Quantas estrelas brilhantes a constelação de cada forma tem (0: sem linhas). */
const CONSTELLATION_STARS: Record<ShapeId, number> = {
  name: 0,
  field: 0,
  interface: 22,
  api: 0,
  database: 20,
  deploy: 22,
  contact: 20,
  chegowia: 16,
  spellchecker: 26,
  apiTask: 18,
  taskManager: 24,
};

/** Parte das partículas que vira uma poeira solta em volta do desenho. */
const HALO_FRACTION = 0.3;
const HALO_SIGMA = 0.05;

type Rng = () => number;

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: Rng): number {
  const u = Math.max(rng(), 1e-7);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// ---------------------------------------------------------------------------
// Primitivas 2D (desenhos chapados com um pouco de profundidade)

type Primitive =
  | { kind: "line"; ax: number; ay: number; bx: number; by: number; z?: number }
  | {
      kind: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      r?: number;
      fill?: boolean;
      z?: number;
    }
  | { kind: "circle"; x: number; y: number; r: number; fill?: boolean; z?: number };

const FILL_DENSITY = 7;

function primitiveWeight(p: Primitive): number {
  switch (p.kind) {
    case "line":
      return Math.hypot(p.bx - p.ax, p.by - p.ay);
    case "rect":
      return p.fill ? p.w * p.h * FILL_DENSITY : 2 * (p.w + p.h);
    case "circle":
      return p.fill ? Math.PI * p.r * p.r * FILL_DENSITY * 2.5 : 2 * Math.PI * p.r;
  }
}

function pointOnRoundRectOutline(
  p: { x: number; y: number; w: number; h: number; r?: number },
  rng: Rng,
): [number, number] {
  const r = Math.min(p.r ?? 0, p.w / 2, p.h / 2);
  const straightW = p.w - 2 * r;
  const straightH = p.h - 2 * r;
  const arc = (Math.PI / 2) * r;
  const total = 2 * straightW + 2 * straightH + 4 * arc;
  let d = rng() * total;

  const left = p.x;
  const right = p.x + p.w;
  const bottom = p.y;
  const top = p.y + p.h;

  if ((d -= straightW) < 0) return [left + r + rng() * straightW, top];
  if ((d -= straightW) < 0) return [left + r + rng() * straightW, bottom];
  if ((d -= straightH) < 0) return [left, bottom + r + rng() * straightH];
  if ((d -= straightH) < 0) return [right, bottom + r + rng() * straightH];

  const corner = Math.floor(rng() * 4);
  const angle = rng() * (Math.PI / 2);
  const centers: [number, number, number][] = [
    [right - r, top - r, 0],
    [left + r, top - r, Math.PI / 2],
    [left + r, bottom + r, Math.PI],
    [right - r, bottom + r, (3 * Math.PI) / 2],
  ];
  const [cx, cy, start] = centers[corner];
  return [cx + Math.cos(start + angle) * r, cy + Math.sin(start + angle) * r];
}

function samplePrimitive(p: Primitive, rng: Rng): [number, number, number] {
  const jitter = () => gaussian(rng) * 0.0035;
  const z = (p.z ?? 0) + gaussian(rng) * 0.006;

  switch (p.kind) {
    case "line": {
      const t = rng();
      return [p.ax + (p.bx - p.ax) * t + jitter(), p.ay + (p.by - p.ay) * t + jitter(), z];
    }
    case "rect": {
      if (p.fill) return [p.x + rng() * p.w, p.y + rng() * p.h, z];
      const [x, y] = pointOnRoundRectOutline(p, rng);
      return [x + jitter(), y + jitter(), z];
    }
    case "circle": {
      const angle = rng() * Math.PI * 2;
      const radius = p.fill ? Math.sqrt(rng()) * p.r : p.r + jitter();
      return [p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius, z];
    }
  }
}

function fromPrimitives(primitives: Primitive[], count: number, rng: Rng): Float32Array {
  const weights = primitives.map(primitiveWeight);
  const total = weights.reduce((sum, w) => sum + w, 0);
  const out = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    let pick = rng() * total;
    let index = 0;
    while (index < weights.length - 1 && (pick -= weights[index]) > 0) index++;
    const [x, y, z] = samplePrimitive(primitives[index], rng);
    out.set([x, y, z], i * 3);
  }

  return out;
}

// ---------------------------------------------------------------------------
// Texto amostrado num canvas

function cssVarFont(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

type TextPoint = [number, number];

function samplePixels(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  step: number,
): TextPoint[] {
  const { data } = ctx.getImageData(0, 0, width, height);
  const points: TextPoint[] = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (data[(y * width + x) * 4 + 3] > 140) points.push([x, y]);
    }
  }
  return points;
}

/** Texto centralizado, normalizado para caber em ~0,9 de largura. */
function fromText(
  text: string,
  font: { family: string; style: string; weight: number },
  count: number,
  rng: Rng,
): Float32Array {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const out = new Float32Array(count * 3);
  if (!ctx) return out;

  let fontSize = 360;
  const setFont = () => {
    ctx.font = `${font.style} ${font.weight} ${fontSize}px ${font.family}`;
  };
  setFont();
  const measured = ctx.measureText(text).width;
  fontSize = Math.min(fontSize, (fontSize * canvas.width * 0.8) / Math.max(measured, 1));
  setFont();

  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const points = samplePixels(ctx, canvas.width, canvas.height, 1);
  if (points.length === 0) return out;

  // Normaliza pelo maior lado do texto desenhado.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, (maxY - minY) * 1.4);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  for (let i = 0; i < count; i++) {
    const [x, y] = points[Math.floor(rng() * points.length)];
    out.set(
      [
        (x + rng() - cx) / span * 0.9,
        -(y + rng() - cy) / span * 0.9,
        gaussian(rng) * 0.01,
      ],
      i * 3,
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Formas normalizadas (cabem em ~1 x 1, centro na origem)

function field(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (rng() < 0.16) {
      // Halo esparso em volta da galáxia.
      const r = 0.35 + rng() * 0.4;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      out.set(
        [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) * 0.5, r * Math.sin(phi) * Math.sin(theta)],
        i * 3,
      );
      continue;
    }
    const arm = Math.floor(rng() * 3);
    const radius = Math.pow(rng(), 0.7) * 0.5;
    const angle = (arm * Math.PI * 2) / 3 + radius * 7 + gaussian(rng) * (0.12 + 0.05 / (radius + 0.05));
    out.set(
      [Math.cos(angle) * radius, gaussian(rng) * 0.018 * (1 - radius), Math.sin(angle) * radius],
      i * 3,
    );
  }
  return out;
}

function browserWindow(count: number, rng: Rng): Float32Array {
  return fromPrimitives(
    [
      { kind: "rect", x: -0.5, y: -0.34, w: 1, h: 0.68, r: 0.03 },
      { kind: "line", ax: -0.5, ay: 0.25, bx: 0.5, by: 0.25 },
      { kind: "circle", x: -0.455, y: 0.297, r: 0.013, fill: true },
      { kind: "circle", x: -0.415, y: 0.297, r: 0.013, fill: true },
      { kind: "circle", x: -0.375, y: 0.297, r: 0.013, fill: true },
      { kind: "rect", x: -0.2, y: 0.278, w: 0.4, h: 0.038, r: 0.019 },
      { kind: "rect", x: -0.42, y: 0.12, w: 0.44, h: 0.05, fill: true, z: 0.03 },
      { kind: "rect", x: -0.42, y: 0.05, w: 0.32, h: 0.035, fill: true, z: 0.03 },
      { kind: "rect", x: -0.42, y: -0.04, w: 0.15, h: 0.045, r: 0.022, z: 0.03 },
      { kind: "rect", x: 0.1, y: -0.05, w: 0.32, h: 0.24, r: 0.012, z: 0.06 },
      { kind: "line", ax: 0.1, ay: -0.05, bx: 0.42, by: 0.19, z: 0.06 },
      { kind: "rect", x: -0.42, y: -0.29, w: 0.25, h: 0.17, r: 0.012, z: 0.04 },
      { kind: "rect", x: -0.125, y: -0.29, w: 0.25, h: 0.17, r: 0.012, z: 0.04 },
      { kind: "rect", x: 0.17, y: -0.29, w: 0.25, h: 0.17, r: 0.012, z: 0.04 },
    ],
    count,
    rng,
  );
}

function apiGraph(count: number, rng: Rng): Float32Array {
  const nodes: [number, number, number][] = [[0, 0, 0]];
  const ring = 8;
  for (let i = 0; i < ring; i++) {
    // Esfera de Fibonacci achatada: nós em volta do serviço central.
    const y = 1 - ((i + 0.5) / ring) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    nodes.push([Math.cos(theta) * r * 0.44, y * 0.34, Math.sin(theta) * r * 0.44]);
  }

  const edges: [number, number][] = [];
  for (let i = 1; i <= ring; i++) {
    edges.push([0, i]);
    edges.push([i, (i % ring) + 1]);
  }

  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (rng() < 0.3) {
      const nodeIndex = rng() < 0.25 ? 0 : 1 + Math.floor(rng() * ring);
      const [nx, ny, nz] = nodes[nodeIndex];
      const radius = nodeIndex === 0 ? 0.075 : 0.035;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      out.set(
        [
          nx + radius * Math.sin(phi) * Math.cos(theta),
          ny + radius * Math.cos(phi),
          nz + radius * Math.sin(phi) * Math.sin(theta),
        ],
        i * 3,
      );
    } else {
      const [a, b] = edges[Math.floor(rng() * edges.length)];
      const t = rng();
      out.set(
        [
          nodes[a][0] + (nodes[b][0] - nodes[a][0]) * t + gaussian(rng) * 0.003,
          nodes[a][1] + (nodes[b][1] - nodes[a][1]) * t + gaussian(rng) * 0.003,
          nodes[a][2] + (nodes[b][2] - nodes[a][2]) * t + gaussian(rng) * 0.003,
        ],
        i * 3,
      );
    }
  }
  return out;
}

function database(count: number, rng: Rng): Float32Array {
  const radius = 0.3;
  const height = 0.14;
  const centers = [0.21, 0, -0.21];
  const out = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const cy = centers[Math.floor(rng() * centers.length)];
    const theta = rng() * Math.PI * 2;
    const roll = rng();
    let x: number;
    let y: number;
    let z: number;

    if (roll < 0.5) {
      // Bordas de cima e de baixo de cada disco.
      y = cy + (rng() < 0.5 ? height / 2 : -height / 2);
      x = Math.cos(theta) * radius;
      z = Math.sin(theta) * radius;
    } else if (roll < 0.85) {
      y = cy + (rng() - 0.5) * height;
      x = Math.cos(theta) * radius;
      z = Math.sin(theta) * radius;
    } else {
      // Tampa do disco de cima.
      const r = Math.sqrt(rng()) * radius;
      y = centers[0] + height / 2;
      x = Math.cos(theta) * r;
      z = Math.sin(theta) * r;
    }

    out.set([x + gaussian(rng) * 0.002, y, z + gaussian(rng) * 0.002], i * 3);
  }
  return out;
}

function globe(count: number, rng: Rng): Float32Array {
  const radius = 0.36;
  const out = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const roll = rng();
    let point: [number, number, number];

    if (roll < 0.32) {
      const lat = ((Math.floor(rng() * 5) - 2) * Math.PI) / 6;
      const theta = rng() * Math.PI * 2;
      const r = Math.cos(lat) * radius;
      point = [Math.cos(theta) * r, Math.sin(lat) * radius, Math.sin(theta) * r];
    } else if (roll < 0.6) {
      const lon = (Math.floor(rng() * 8) * Math.PI) / 8;
      const phi = rng() * Math.PI * 2;
      point = [
        Math.cos(phi) * radius * Math.cos(lon),
        Math.sin(phi) * radius,
        Math.cos(phi) * radius * Math.sin(lon),
      ];
    } else if (roll < 0.75) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      point = [
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta),
      ];
    } else {
      // Órbita inclinada com três "satélites".
      const satellite = rng() < 0.3;
      const theta = satellite
        ? (Math.floor(rng() * 3) * Math.PI * 2) / 3 + gaussian(rng) * 0.03
        : rng() * Math.PI * 2;
      const r = 0.56 + gaussian(rng) * (satellite ? 0.012 : 0.003);
      const ox = Math.cos(theta) * r;
      const oz = Math.sin(theta) * r;
      const tilt = 0.45;
      point = [ox, -oz * Math.sin(tilt), oz * Math.cos(tilt)];
    }

    out.set(point, i * 3);
  }
  return out;
}

function chatBubble(count: number, rng: Rng): Float32Array {
  return fromPrimitives(
    [
      { kind: "rect", x: -0.44, y: -0.2, w: 0.88, h: 0.48, r: 0.11 },
      { kind: "line", ax: -0.3, ay: -0.2, bx: -0.38, by: -0.34 },
      { kind: "line", ax: -0.38, ay: -0.34, bx: -0.17, by: -0.2 },
      { kind: "circle", x: -0.16, y: 0.04, r: 0.055, fill: true, z: 0.03 },
      { kind: "circle", x: 0, y: 0.04, r: 0.055, fill: true, z: 0.03 },
      { kind: "circle", x: 0.16, y: 0.04, r: 0.055, fill: true, z: 0.03 },
    ],
    count,
    rng,
  );
}

function kanban(count: number, rng: Rng): Float32Array {
  const primitives: Primitive[] = [];
  const columns = [
    { x: -0.47, cards: 3 },
    { x: -0.15, cards: 2 },
    { x: 0.17, cards: 1 },
  ];
  for (const column of columns) {
    primitives.push({ kind: "rect", x: column.x, y: -0.36, w: 0.3, h: 0.72, r: 0.025 });
    primitives.push({ kind: "line", ax: column.x + 0.03, ay: 0.27, bx: column.x + 0.17, by: 0.27, z: 0.02 });
    for (let i = 0; i < column.cards; i++) {
      const y = 0.11 - i * 0.16;
      primitives.push({ kind: "rect", x: column.x + 0.025, y, w: 0.25, h: 0.12, r: 0.018, z: 0.04 });
      primitives.push({ kind: "rect", x: column.x + 0.05, y: y + 0.07, w: 0.13, h: 0.018, fill: true, z: 0.04 });
    }
  }
  return fromPrimitives(primitives, count, rng);
}

type NormalizedShape = Exclude<ShapeId, "name">;

function buildNormalized(shape: NormalizedShape, count: number, rng: Rng): Float32Array {
  const serif = cssVarFont("--font-instrument", "Georgia, serif");
  const mono = cssVarFont("--font-geist-mono", "monospace");

  switch (shape) {
    case "field":
      return field(count, rng);
    case "interface":
      return browserWindow(count, rng);
    case "api":
      return apiGraph(count, rng);
    case "database":
      return database(count, rng);
    case "deploy":
      return globe(count, rng);
    case "chegowia":
      return chatBubble(count, rng);
    case "taskManager":
      return kanban(count, rng);
    case "spellchecker":
      return fromText("você", { family: serif, style: "italic", weight: 400 }, count, rng);
    case "apiTask":
      return fromText("{ }", { family: mono, style: "normal", weight: 500 }, count, rng);
    case "contact":
      return fromText("@", { family: serif, style: "italic", weight: 400 }, count, rng);
  }
}

/**
 * Junta brilho às posições: a maior parte desenha a forma com brilho cheio e o
 * resto vira uma poeira fraca em volta, que dá volume sem sujar o desenho.
 */
function toDust(base: Float32Array, count: number, rng: Rng, haloFraction: number): Float32Array {
  const out = new Float32Array(count * 4);
  const solid = Math.round(count * (1 - haloFraction));
  for (let i = 0; i < count; i++) {
    if (i < solid) {
      out.set([base[i * 3], base[i * 3 + 1], base[i * 3 + 2], starBrightness(rng)], i * 4);
      continue;
    }
    const source = Math.floor(rng() * solid) * 3;
    out.set(
      [
        base[source] + gaussian(rng) * HALO_SIGMA,
        base[source + 1] + gaussian(rng) * HALO_SIGMA,
        base[source + 2] + gaussian(rng) * HALO_SIGMA,
        0.12 + rng() * 0.16,
      ],
      i * 4,
    );
  }
  return out;
}

/** Como num céu de verdade: poucas estrelas fortes e muitas fracas. */
function starBrightness(rng: Rng): number {
  const roll = rng();
  if (roll < 0.07) return 0.95 + rng() * 0.05;
  if (roll < 0.3) return 0.66 + rng() * 0.2;
  return 0.42 + rng() * 0.2;
}

/** Galáxia: núcleo mais brilhante, braços médios e halo bem fraco. */
function galaxyDust(base: Float32Array, count: number): Float32Array {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    const z = base[i * 3 + 2];
    const radius = Math.hypot(x, z);
    const core = Math.max(0, 1 - radius / 0.5);
    out.set([x, y, z, radius > 0.5 ? 0.2 : 0.42 + core ** 2 * 0.58], i * 4);
  }
  return out;
}

/** O grafo da API já é uma constelação: o serviço no meio e os nós em volta. */
function apiConstellation(): Constellation {
  const ring = 8;
  const nodes = new Float32Array((ring + 1) * 3);
  for (let i = 0; i < ring; i++) {
    const y = 1 - ((i + 0.5) / ring) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    nodes.set([Math.cos(theta) * r * 0.44, y * 0.34, Math.sin(theta) * r * 0.44], (i + 1) * 3);
  }
  const edges = [];
  for (let i = 1; i <= ring; i++) edges.push({ from: 0, to: i, start: 0 });
  for (let i = 1; i <= ring; i++) edges.push({ from: i, to: (i % ring) + 1, start: 0.5 });
  return { nodes, edges, order: [0, ...Array<number>(ring).fill(0.5)], span: 0.5 };
}

function buildName(element: HTMLElement | null, count: number, rng: Rng): Float32Array | null {
  if (!element) return null;

  const lines = Array.from(element.querySelectorAll<HTMLElement>("[data-stage-line]"));
  const box = element.getBoundingClientRect();
  if (lines.length === 0 || box.width === 0) return null;

  const scale = box.width < 600 ? 2 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";

  for (const line of lines) {
    const style = getComputedStyle(line);
    const rect = line.getBoundingClientRect();
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ("letterSpacing" in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    }
    const metrics = ctx.measureText(line.textContent ?? "");
    const ascent = metrics.fontBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent;
    const baseline = rect.top - box.top + (rect.height - (ascent + descent)) / 2 + ascent;
    const paddingLeft = parseFloat(style.paddingLeft) || 0;
    ctx.fillText(line.textContent ?? "", rect.left - box.left + paddingLeft, baseline);
  }

  const points = samplePixels(ctx, canvas.width, canvas.height, 1);
  if (points.length === 0) return null;

  // Em px, relativo ao centro do título: o palco soma a posição dele a cada quadro.
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [px, py] = points[Math.floor(rng() * points.length)];
    const x = (px + rng()) / scale - box.width / 2;
    const y = box.height / 2 - (py + rng()) / scale;
    // O nome precisa ser lido: brilho mais parelho que nas outras formas.
    out.set([x, y, gaussian(rng) * 4, rng() < 0.1 ? 1 : 0.7 + rng() * 0.22], i * 4);
  }
  return out;
}

/**
 * "Nenhuma forma": as partículas recuam para o fundo do céu e se apagam, cada
 * uma no seu tempo. Em px de mundo, em volta do centro da tela.
 */
export function buildVoid(count: number, viewport: Viewport): Float32Array {
  const rng = createRng(42);
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    out.set(
      [
        gaussian(rng) * viewport.width * 0.45,
        gaussian(rng) * viewport.height * 0.45,
        -600 - rng() * 2200,
        0,
      ],
      i * 4,
    );
  }
  return out;
}

/** Poeira e constelação de uma forma. */
export function buildShape(shape: ShapeId, count: number, nameElement: HTMLElement | null): ShapeData | null {
  const rng = createRng(shape.length * 977 + 7);

  if (shape === "name") {
    const dust = buildName(nameElement, count, rng);
    return dust ? { dust, constellation: null, fit: "element" } : null;
  }

  const base = buildNormalized(shape, count, rng);
  const dust = shape === "field" ? galaxyDust(base, count) : toDust(base, count, rng, HALO_FRACTION);
  const stars = CONSTELLATION_STARS[shape];
  const solid = Math.round(count * (1 - HALO_FRACTION));
  const constellation =
    shape === "api"
      ? apiConstellation()
      : stars > 0
        ? buildConstellation(dust, 4, solid, stars, { supportRadius: 0.03, maxEdgeFactor: 3 })
        : null;

  return { dust, constellation, fit: "slot" };
}
