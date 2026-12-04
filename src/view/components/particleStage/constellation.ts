/**
 * Constelações: poucas estrelas brilhantes escolhidas sobre a forma, ligadas
 * por linhas como num mapa do céu. As estrelas saem de uma amostragem pelos
 * pontos mais distantes (ficam bem espalhadas) e as linhas, de uma árvore
 * geradora mínima (cada estrela liga às vizinhas mais próximas).
 */

type Vec3 = [number, number, number];

export type ConstellationEdge = {
  from: number;
  to: number;
  /** Momento (0 a 1) em que a linha começa a ser desenhada. */
  start: number;
};

export type Constellation = {
  /** xyz de cada estrela, no espaço local da forma. */
  nodes: Float32Array;
  edges: ConstellationEdge[];
  /** Momento (0 a 1) em que cada estrela acende. */
  order: number[];
  /** Duração de cada linha, na mesma escala de `start`. */
  span: number;
};

function distanceSq(a: Vec3, b: Vec3): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function pointAt(points: Float32Array, stride: number, index: number): Vec3 {
  const offset = index * stride;
  return [points[offset], points[offset + 1], points[offset + 2]];
}

/** Índices de `k` pontos bem espalhados, a partir do mais distante do centro. */
export function farthestPointSample(points: Float32Array, stride: number, k: number, limit?: number): number[] {
  const count = Math.min(limit ?? Math.floor(points.length / stride), Math.floor(points.length / stride));
  if (count === 0 || k <= 0) return [];

  const centroid: Vec3 = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const p = pointAt(points, stride, i);
    centroid[0] += p[0] / count;
    centroid[1] += p[1] / count;
    centroid[2] += p[2] / count;
  }

  let first = 0;
  let farthest = -1;
  for (let i = 0; i < count; i++) {
    const d = distanceSq(pointAt(points, stride, i), centroid);
    if (d > farthest) {
      farthest = d;
      first = i;
    }
  }

  const picked = [first];
  const nearest = new Float64Array(count).fill(Infinity);
  let last = first;
  while (picked.length < Math.min(k, count)) {
    const lastPoint = pointAt(points, stride, last);
    let best = -1;
    let bestDistance = -1;
    for (let i = 0; i < count; i++) {
      const d = distanceSq(pointAt(points, stride, i), lastPoint);
      if (d < nearest[i]) nearest[i] = d;
      if (nearest[i] > bestDistance) {
        bestDistance = nearest[i];
        best = i;
      }
    }
    if (bestDistance <= 0) break;
    picked.push(best);
    last = best;
  }
  return picked;
}

/**
 * Árvore geradora mínima (Prim). Arestas maiores que `maxEdgeFactor` vezes a
 * mediana são cortadas, para não atravessar o vazio entre partes da forma.
 */
export function minimumSpanningTree(nodes: Vec3[], maxEdgeFactor: number): [number, number][] {
  const n = nodes.length;
  if (n < 2) return [];
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const edges: [number, number, number][] = [];
  best[0] = 0;

  for (let step = 0; step < n; step++) {
    let next = -1;
    for (let i = 0; i < n; i++) {
      if (!inTree[i] && (next === -1 || best[i] < best[next])) next = i;
    }
    inTree[next] = true;
    if (parent[next] !== -1) edges.push([parent[next], next, Math.sqrt(best[next])]);
    for (let i = 0; i < n; i++) {
      if (inTree[i]) continue;
      const d = distanceSq(nodes[next], nodes[i]);
      if (d < best[i]) {
        best[i] = d;
        parent[i] = next;
      }
    }
  }

  return withoutLongEdges(edges, maxEdgeFactor);
}

/** Busca rápida de "tem algum ponto da forma perto daqui?" (grade uniforme). */
function createSupport(points: Float32Array, stride: number, limit: number, radius: number) {
  const cells = new Map<string, Vec3[]>();
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.floor(x / radius)},${Math.floor(y / radius)},${Math.floor(z / radius)}`;
  for (let i = 0; i < limit; i++) {
    const p = pointAt(points, stride, i);
    const key = keyOf(p[0], p[1], p[2]);
    const bucket = cells.get(key);
    if (bucket) bucket.push(p);
    else cells.set(key, [p]);
  }
  const radiusSq = radius * radius;
  return (q: Vec3): boolean => {
    const cx = Math.floor(q[0] / radius);
    const cy = Math.floor(q[1] / radius);
    const cz = Math.floor(q[2] / radius);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = cells.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (bucket?.some((p) => distanceSq(p, q) <= radiusSq)) return true;
        }
      }
    }
    return false;
  };
}

/**
 * Árvore só com arestas apoiadas na forma: cada trecho da linha precisa passar
 * perto de pontos dela. Assim a constelação segue os traços e não corta o vazio.
 */
function supportedTree(nodes: Vec3[], isSupported: (q: Vec3) => boolean): [number, number, number][] {
  const candidates: [number, number, number][] = [];
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      let supported = true;
      for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const q: Vec3 = [
          nodes[a][0] + (nodes[b][0] - nodes[a][0]) * t,
          nodes[a][1] + (nodes[b][1] - nodes[a][1]) * t,
          nodes[a][2] + (nodes[b][2] - nodes[a][2]) * t,
        ];
        if (!isSupported(q)) {
          supported = false;
          break;
        }
      }
      if (supported) candidates.push([a, b, Math.sqrt(distanceSq(nodes[a], nodes[b]))]);
    }
  }

  // Kruskal: as mais curtas primeiro, sem fechar ciclos.
  const parent = nodes.map((_, index) => index);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const tree: [number, number, number][] = [];
  for (const edge of candidates.sort((x, y) => x[2] - y[2])) {
    const ra = find(edge[0]);
    const rb = find(edge[1]);
    if (ra === rb) continue;
    parent[ra] = rb;
    tree.push(edge);
  }
  return tree;
}

function withoutLongEdges(edges: [number, number, number][], maxEdgeFactor: number): [number, number][] {
  if (edges.length === 0) return [];
  const lengths = edges.map((edge) => edge[2]).sort((a, b) => a - b);
  const limit = lengths[Math.floor(lengths.length / 2)] * maxEdgeFactor;
  return edges.filter((edge) => edge[2] <= limit).map(([a, b]) => [a, b]);
}

export type ConstellationOptions = {
  /** Corta arestas maiores que este múltiplo da mediana. */
  maxEdgeFactor?: number;
  /** Se definido, só vale aresta que passa a até este raio de pontos da forma. */
  supportRadius?: number;
};

/** Estrelas e linhas de uma forma; as linhas se desenham a partir da estrela mais à esquerda. */
export function buildConstellation(
  points: Float32Array,
  stride: number,
  limit: number,
  k: number,
  { maxEdgeFactor = 2.5, supportRadius }: ConstellationOptions = {},
): Constellation {
  const picked = farthestPointSample(points, stride, k, limit);
  const nodes = picked.map((index) => pointAt(points, stride, index));
  const tree =
    supportRadius === undefined
      ? minimumSpanningTree(nodes, maxEdgeFactor)
      : withoutLongEdges(supportedTree(nodes, createSupport(points, stride, limit, supportRadius)), maxEdgeFactor);

  const neighbors = nodes.map(() => [] as number[]);
  for (const [a, b] of tree) {
    neighbors[a].push(b);
    neighbors[b].push(a);
  }

  // Busca em largura por componente, cada uma a partir da sua estrela mais à esquerda.
  const depth = new Array<number>(nodes.length).fill(-1);
  const parentOf = new Array<number>(nodes.length).fill(-1);
  const byX = nodes.map((_, index) => index).sort((a, b) => nodes[a][0] - nodes[b][0]);
  for (const root of byX) {
    if (depth[root] !== -1) continue;
    depth[root] = 0;
    const queue = [root];
    while (queue.length > 0) {
      const current = queue.shift() as number;
      for (const next of neighbors[current]) {
        if (depth[next] !== -1) continue;
        depth[next] = depth[current] + 1;
        parentOf[next] = current;
        queue.push(next);
      }
    }
  }

  const maxDepth = Math.max(0, ...depth);
  const span = 1 / (maxDepth + 1);
  const order = depth.map((d) => d * span);
  const edges: ConstellationEdge[] = [];
  parentOf.forEach((from, to) => {
    if (from !== -1) edges.push({ from, to, start: order[from] });
  });
  edges.sort((a, b) => a.start - b.start);

  const flat = new Float32Array(nodes.length * 3);
  nodes.forEach((node, index) => flat.set(node, index * 3));
  return { nodes: flat, edges, order, span };
}
