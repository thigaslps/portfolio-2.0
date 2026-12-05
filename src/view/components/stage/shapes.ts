import * as THREE from "three";
import type { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import type { Rng } from "./random";

/** Um pedaço da forma: segmento (contorno) ou ponto, com peso pelo tamanho. */
type Piece = { a: THREE.Vector3; b: THREE.Vector3 | null; weight: number };

/** Arestas de cada malha, calculadas uma vez por geometria (as teclas dividem a mesma). */
const edgeCache = new WeakMap<THREE.BufferGeometry, Float32Array>();
/** Aresta conta só se as faces dobrarem mais que isto (graus): fica a silhueta. */
const EDGE_ANGLE = 25;
/** Arestas de malha valem um pouco menos que as linhas desenhadas (que são o traço do objeto). */
const EDGE_WEIGHT = 0.6;
const POINT_WEIGHT = 0.004;

function edgesOf(geometry: THREE.BufferGeometry): Float32Array {
  let edges = edgeCache.get(geometry);
  if (!edges) {
    const built = new THREE.EdgesGeometry(geometry, EDGE_ANGLE);
    edges = (built.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
    built.dispose();
    edgeCache.set(geometry, edges);
  }
  return edges;
}

function addSegments(pieces: Piece[], values: ArrayLike<number>, matrix: THREE.Matrix4, weight: number) {
  for (let i = 0; i + 5 < values.length; i += 6) {
    const a = new THREE.Vector3(values[i], values[i + 1], values[i + 2]).applyMatrix4(matrix);
    const b = new THREE.Vector3(values[i + 3], values[i + 4], values[i + 5]).applyMatrix4(matrix);
    const length = a.distanceTo(b);
    if (length > 1e-5) pieces.push({ a, b, weight: length * weight });
  }
}

function collect(object: THREE.Object3D, toRoot: THREE.Matrix4, pieces: Piece[]) {
  // Efeitos que só aparecem num clique (faísca, supernova) não fazem parte da forma.
  if (object.userData.shape === false) return;
  const matrix = new THREE.Matrix4().multiplyMatrices(toRoot, object.matrixWorld);

  if ((object as LineSegments2).isLineSegments2) {
    const geometry = (object as LineSegments2).geometry;
    const start = geometry.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute | undefined;
    if (start) addSegments(pieces, start.data.array as ArrayLike<number>, matrix, 1);
  } else if (object instanceof THREE.Points) {
    const position = object.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
    for (let i = 0; position && i < position.count; i++) {
      const a = new THREE.Vector3().fromBufferAttribute(position, i);
      // Pontos ainda sem posição (escrita a cada quadro) ficam de fora.
      if (a.lengthSq() > 1e-10) pieces.push({ a: a.applyMatrix4(matrix), b: null, weight: POINT_WEIGHT });
    }
  } else if (object instanceof THREE.Mesh && !(object.geometry instanceof THREE.PlaneGeometry)) {
    // Planos são brilho, texto ou raymarching: sem silhueta própria.
    addSegments(pieces, edgesOf(object.geometry), matrix, EDGE_WEIGHT);
  }

  for (const child of object.children) collect(child, toRoot, pieces);
}

/** Escolhe `count` pedaços pelo peso e sorteia um ponto em cada. */
function fill(pieces: Piece[], count: number, rng: Rng, out: Float32Array, offset = 0) {
  const cumulative = new Float64Array(pieces.length);
  let total = 0;
  pieces.forEach((piece, index) => {
    total += piece.weight;
    cumulative[index] = total;
  });
  const point = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const target = rng() * total;
    let low = 0;
    let high = pieces.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle] < target) low = middle + 1;
      else high = middle;
    }
    const piece = pieces[low];
    if (piece.b) point.lerpVectors(piece.a, piece.b, rng());
    else point.copy(piece.a);
    out.set([point.x, point.y, point.z], (offset + i) * 3);
  }
}

/**
 * Pontos (x, y, z) sobre a forma de um objeto 3D, no espaço dele (-0,5 a 0,5): linhas
 * desenhadas, silhueta das malhas e pontos de luz. É de onde a matéria sai e onde ela
 * pousa na travessia entre seções.
 */
export function sampleShape(root: THREE.Object3D, count: number, rng: Rng): Float32Array {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const pieces: Piece[] = [];
  for (const child of root.children) collect(child, toRoot, pieces);

  const out = new Float32Array(count * 3);
  if (pieces.length === 0) return shapeOf(count, rng, [{ weight: 1, at: (r) => onSphere(r, 0.3) }]);
  fill(pieces, count, rng, out);
  return out;
}

/** Uma parte de uma forma desenhada à mão: peso e um sorteio de ponto. */
export type ShapePart = { weight: number; at: (rng: Rng) => [number, number, number] };

/** Forma feita de partes analíticas (para objetos de raymarching, sem malha). */
export function shapeOf(count: number, rng: Rng, parts: ShapePart[]): Float32Array {
  const out = new Float32Array(count * 3);
  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  for (let i = 0; i < count; i++) {
    let roll = rng() * total;
    const part = parts.find((candidate) => (roll -= candidate.weight) <= 0) ?? parts[parts.length - 1];
    out.set(part.at(rng), i * 3);
  }
  return out;
}

/** Junta formas já amostradas, cada uma com sua parte dos pontos. */
export function mergeShapes(count: number, rng: Rng, parts: { weight: number; sample: (count: number) => Float32Array }[]) {
  const out = new Float32Array(count * 3);
  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  let offset = 0;
  parts.forEach((part, index) => {
    const share = index === parts.length - 1 ? count - offset : Math.round((count * part.weight) / total);
    out.set(part.sample(share), offset * 3);
    offset += share;
  });
  // Embaralha para as partes não saírem em blocos.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    for (let k = 0; k < 3; k++) {
      const swap = out[i * 3 + k];
      out[i * 3 + k] = out[j * 3 + k];
      out[j * 3 + k] = swap;
    }
  }
  return out;
}

export function onSphere(rng: Rng, radius: number): [number, number, number] {
  const z = rng() * 2 - 1;
  const angle = rng() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z) * radius;
  return [Math.cos(angle) * r, Math.sin(angle) * r, z * radius];
}

/** Ponto num anel do plano da tela (xy), com espessura e achatado em y. */
export function onRing(rng: Rng, radius: number, width = 0, squash = 1): [number, number, number] {
  const angle = rng() * Math.PI * 2;
  const r = radius + (rng() - 0.5) * width;
  return [Math.cos(angle) * r, Math.sin(angle) * r * squash, 0];
}
