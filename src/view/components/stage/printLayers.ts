/**
 * Prints em camadas (vista explodida): as regras, sem three. O desenho fica em
 * `layeredPrint.ts`.
 */

/** Camada do print em px da imagem: x, y (de cima), largura, altura, raio dos cantos e nível (1 = logo acima da base). */
export type PrintLayerSpec = [x: number, y: number, width: number, height: number, radius: number, level: number];

/** O `data-gl-layers` de um print: o tamanho da imagem e as camadas. */
export type PrintLayout = { width: number; height: number; layers: PrintLayerSpec[] };

export const MAX_LEVEL = 3;
/** Filhos diretos por camada (o shader percorre uma lista fixa). */
export const MAX_CHILDREN = 12;

const isSize = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

const contains = (outer: PrintLayerSpec, inner: PrintLayerSpec) =>
  inner[0] >= outer[0] &&
  inner[1] >= outer[1] &&
  inner[0] + inner[2] <= outer[0] + outer[2] &&
  inner[1] + inner[3] <= outer[1] + outer[3];

const overlaps = (a: PrintLayerSpec, b: PrintLayerSpec) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/** Pai de cada camada: a menor de nível mais baixo que a contém inteira; -1 = a própria imagem. */
export function parentsOf(layers: PrintLayerSpec[]): number[] {
  return layers.map((layer, index) => {
    let parent = -1;
    let area = Infinity;
    layers.forEach((other, candidate) => {
      if (candidate === index || other[5] >= layer[5] || !contains(other, layer)) return;
      const size = other[2] * other[3];
      if (size < area) {
        parent = candidate;
        area = size;
      }
    });
    return parent;
  });
}

/**
 * Lê `{ w, h, l: [[x, y, largura, altura, raio, nível], …] }`. Fora do formato, camada
 * fora da imagem, camada que passa da borda de outra mais baixa (o pedaço dentro dela
 * apareceria duas vezes quando as duas se separam) ou filhos demais numa camada: `null`,
 * e o print fica plano.
 */
export function parseLayout(raw: string | undefined): PrintLayout | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { w, h, l } = data as { w?: unknown; h?: unknown; l?: unknown };
  if (!isSize(w) || !isSize(h) || !Array.isArray(l) || l.length === 0) return null;

  const layers: PrintLayerSpec[] = [];
  for (const item of l) {
    if (!Array.isArray(item) || item.length !== 6) return null;
    if (!item.every((value) => typeof value === "number" && Number.isFinite(value))) return null;
    const [x, y, width, height, radius, level] = item as PrintLayerSpec;
    if (width <= 0 || height <= 0 || x < 0 || y < 0 || x + width > w || y + height > h || radius < 0) return null;
    if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return null;
    layers.push([x, y, width, height, radius, level]);
  }
  for (const layer of layers) {
    if (layers.some((other) => other[5] < layer[5] && overlaps(other, layer) && !contains(other, layer))) return null;
  }

  const children = new Map<number, number>();
  for (const parent of parentsOf(layers)) children.set(parent, (children.get(parent) ?? 0) + 1);
  if ([...children.values()].some((count) => count > MAX_CHILDREN)) return null;
  return { width: w, height: h, layers };
}

/**
 * Montagem pela posição do print na tela: 0 = desmontado (o centro na borda de
 * baixo da tela ou abaixo), 1 = montado (o centro a 55% da altura, pouco abaixo
 * do meio). Depende só da posição: rolar para cima desmonta de novo.
 */
export function assemblyOf(centerY: number, viewportHeight: number): number {
  return smoothstep(0, 0.45, (viewportHeight - centerY) / viewportHeight);
}

/** Inclinação do conjunto (1 = desmontado, 0 = plano); acaba antes de as camadas pousarem. */
export function tiltOf(assembly: number): number {
  return 1 - smoothstep(0, 0.75, assembly);
}

/**
 * Quanto uma camada ainda está no ar (1) ou já pousou (0): as de nível mais alto
 * pousam por último, e todas estão no lugar com a montagem em 1.
 */
export function liftOf(assembly: number, level: number): number {
  return 1 - smoothstep(0, 0.7 + (0.3 * level) / MAX_LEVEL, assembly);
}
