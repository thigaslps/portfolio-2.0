import { test } from "node:test";
import assert from "node:assert/strict";
import { buildConstellation, farthestPointSample, minimumSpanningTree } from "./constellation.ts";

function rng(seed = 1) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

test("amostra pelos pontos mais distantes: pega os cantos de um quadrado", () => {
  const points: number[] = [];
  for (let i = 0; i <= 10; i++) {
    points.push(i / 10, 0, 0, i / 10, 1, 0, 0, i / 10, 0, 1, i / 10, 0);
  }
  const picked = farthestPointSample(new Float32Array(points), 3, 4);
  const corners = picked
    .map((index) => `${points[index * 3]},${points[index * 3 + 1]}`)
    .sort();
  assert.deepEqual(corners, ["0,0", "0,1", "1,0", "1,1"]);
});

test("árvore geradora mínima liga os vizinhos mais próximos", () => {
  const nodes: [number, number, number][] = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ];
  const edges = minimumSpanningTree(nodes, Infinity);
  assert.equal(edges.length, 3);
  const total = edges.reduce((sum, [a, b]) => sum + Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]), 0);
  assert.equal(total, 3);
});

test("arestas longas demais viram duas constelações separadas", () => {
  const nodes: [number, number, number][] = [
    [0, 0, 0],
    [0.1, 0, 0],
    [0.2, 0, 0],
    [5, 0, 0],
    [5.1, 0, 0],
    [5.2, 0, 0],
  ];
  const edges = minimumSpanningTree(nodes, 2.5);
  assert.equal(edges.length, 4);
  assert.ok(edges.every(([a, b]) => Math.abs(nodes[a][0] - nodes[b][0]) < 1));
});

test("constelação: cada aresta liga um nó já aceso a um nó novo, em ordem", () => {
  const points = new Float32Array(400 * 4);
  const random = rng(7);
  for (let i = 0; i < 400; i++) {
    const angle = random() * Math.PI * 2;
    points.set([Math.cos(angle) * 0.4, Math.sin(angle) * 0.4, 0, 1], i * 4);
  }
  const result = buildConstellation(points, 4, 400, 12);
  assert.equal(result.nodes.length, 12 * 3);
  assert.ok(result.edges.length >= 10 && result.edges.length <= 11);
  for (const edge of result.edges) {
    assert.ok(result.order[edge.from] < result.order[edge.to]);
    assert.equal(edge.start, result.order[edge.from]);
  }
  assert.equal(Math.min(...result.order), 0);
});

test("com suporte, as linhas só correm por cima da forma, nunca pelo vazio", () => {
  // Duas linhas paralelas, sem nada entre elas.
  const points: number[] = [];
  for (let i = 0; i <= 200; i++) {
    points.push(i / 200, 0, 0, 1, i / 200, 0.3, 0, 1);
  }
  const data = new Float32Array(points);
  const result = buildConstellation(data, 4, 402, 8, { maxEdgeFactor: Infinity, supportRadius: 0.02 });
  assert.ok(result.edges.length > 0);
  for (const edge of result.edges) {
    const ay = result.nodes[edge.from * 3 + 1];
    const by = result.nodes[edge.to * 3 + 1];
    assert.ok(Math.abs(ay - by) < 1e-6, "aresta atravessou o vazio entre as linhas");
  }
});
