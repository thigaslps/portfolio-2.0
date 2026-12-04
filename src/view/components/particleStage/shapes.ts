import type { Anchor, ShapeId } from "./types";

/**
 * Gera as posições das partículas para cada forma. Tudo em pixels CSS, com a
 * origem no centro da tela e y para cima: a câmera é montada para que 1 unidade
 * no plano z = 0 valha 1px, então uma forma pode copiar o lugar de um elemento.
 */

export type Viewport = { width: number; height: number };

export type ShapeBuildContext = {
  count: number;
  viewport: Viewport;
  /** Rolagem no momento da medição: o nome é gravado em coordenadas do documento. */
  scrollY: number;
  nameElement: HTMLElement | null;
};

export type ShapeMotion = {
  /** Giro em radianos por segundo em torno do eixo y da forma. */
  spin: number;
  /** Inclinação fixa em torno do eixo x (radianos). */
  tilt: number;
  /** Multiplicador do tamanho base da âncora. */
  scale: number;
  /** A forma acompanha a rolagem (só o nome do hero). */
  follow: boolean;
};

const FLAT: ShapeMotion = { spin: 0, tilt: 0, scale: 1, follow: false };

export const SHAPE_MOTION: Record<ShapeId, ShapeMotion> = {
  name: { ...FLAT, follow: true },
  field: { spin: 0.07, tilt: 1.08, scale: 1.25, follow: false },
  interface: FLAT,
  api: { spin: 0.22, tilt: 0.25, scale: 1, follow: false },
  database: { spin: 0.3, tilt: 0.42, scale: 0.95, follow: false },
  deploy: { spin: 0.25, tilt: 0.3, scale: 1, follow: false },
  contact: { ...FLAT, scale: 1.05 },
  chegowia: FLAT,
  spellchecker: { ...FLAT, scale: 1.1 },
  apiTask: { ...FLAT, scale: 1.05 },
  taskManager: FLAT,
};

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

// ---------------------------------------------------------------------------
// Âncoras e nome do hero

export function anchorPlacement(anchor: Anchor, viewport: Viewport) {
  const { width, height } = viewport;
  const wide = width >= 1024;

  if (anchor === "right" && wide) {
    return { cx: width * 0.24, cy: 0, size: Math.min(width * 0.36, height * 0.66) };
  }
  if (anchor === "lowRight" && wide) {
    return { cx: width * 0.25, cy: -height * 0.22, size: Math.min(width * 0.3, height * 0.5) };
  }
  if (wide) {
    return { cx: 0, cy: 0, size: Math.min(width * 0.5, height * 0.62) };
  }
  if (anchor === "right" || anchor === "lowRight") {
    return { cx: 0, cy: -height * 0.16, size: Math.min(width * 0.86, height * 0.42) };
  }
  return { cx: 0, cy: 0, size: Math.min(width * 0.9, height * 0.5) };
}

function buildName(context: ShapeBuildContext, rng: Rng): Float32Array | null {
  const element = context.nameElement;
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

  const { width, height } = context.viewport;
  const out = new Float32Array(context.count * 3);
  for (let i = 0; i < context.count; i++) {
    const [px, py] = points[Math.floor(rng() * points.length)];
    const x = box.left + (px + rng()) / scale;
    const y = box.top + context.scrollY + (py + rng()) / scale;
    out.set([x - width / 2, height / 2 - y, gaussian(rng) * 4], i * 3);
  }
  return out;
}

/** Posições finais (em px de mundo) de uma forma numa âncora. */
export function buildShape(
  shape: ShapeId,
  anchor: Anchor,
  context: ShapeBuildContext,
): Float32Array {
  const rng = createRng(shape.length * 977 + anchor.length * 131 + 7);

  if (shape === "name") {
    const name = buildName(context, rng);
    if (name) return name;
    return buildShape("field", "center", context);
  }

  const normalized = buildNormalized(shape, context.count, rng);
  const { cx, cy, size } = anchorPlacement(anchor, context.viewport);
  const scale = size * SHAPE_MOTION[shape].scale;
  const out = new Float32Array(normalized.length);

  for (let i = 0; i < normalized.length; i += 3) {
    out[i] = normalized[i] * scale + cx;
    out[i + 1] = normalized[i + 1] * scale + cy;
    out[i + 2] = normalized[i + 2] * scale;
  }
  return out;
}

/** Uma nuvem grande e solta, de onde as partículas partem na entrada. */
export function buildScatter(count: number, viewport: Viewport): Float32Array {
  const rng = createRng(42);
  const out = new Float32Array(count * 3);
  const spread = Math.max(viewport.width, viewport.height);
  for (let i = 0; i < count; i++) {
    out.set(
      [gaussian(rng) * spread * 0.4, gaussian(rng) * spread * 0.3, gaussian(rng) * spread * 0.3],
      i * 3,
    );
  }
  return out;
}
