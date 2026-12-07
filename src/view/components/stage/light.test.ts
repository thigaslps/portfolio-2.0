import { test } from "node:test";
import assert from "node:assert/strict";
import { litPoint, type PageLight } from "./light.ts";

const box = { left: 100, top: 100, right: 300, bottom: 150 };
const light = (x: number, y: number, extra: Partial<PageLight> = {}): PageLight => ({
  x,
  y,
  span: 0,
  power: 1,
  reach: 100,
  front: -1,
  width: 40,
  color: "255 255 255",
  ...extra,
});

test("a luz bate no ponto da borda mais perto dela", () => {
  const hit = litPoint(box, light(400, 50));
  assert.deepEqual([hit.x, hit.y], [200, 0]);
  const below = litPoint(box, light(150, 400));
  assert.deepEqual([below.x, below.y], [50, 50]);
});

test("com a luz atrás da caixa, acende a borda mais perto", () => {
  const hit = litPoint(box, light(120, 140));
  assert.deepEqual([hit.x, hit.y], [20, 50]);
  assert.ok(hit.strength > 0.99);
});

test("luz em faixa: acende o meio da borda que fica embaixo dela", () => {
  const hit = litPoint(box, light(150, 50, { span: 200 }));
  assert.deepEqual([hit.x, hit.y], [100, 0]);
});

test("numa caixa arredondada, a luz bate na curva do canto, não no canto do retângulo", () => {
  const pill = { ...box, radius: 999 };
  const hit = litPoint(pill, light(400, 0));
  assert.deepEqual([hit.x, hit.y].map((value) => Math.round(value * 10) / 10), [192.7, 7.3]);
  // Atrás da pílula, perto da ponta: a curva mais perto.
  const behind = litPoint(pill, light(110, 120));
  assert.deepEqual([behind.x, behind.y].map((value) => Math.round(value * 10) / 10), [1.3, 17.1]);
  // No meio do lado reto, igual à caixa sem raio.
  assert.deepEqual(Object.values(litPoint(pill, light(200, 0))), Object.values(litPoint(box, light(200, 0))));
});

test("a normal aponta para fora da borda no ponto aceso", () => {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  assert.equal(round(litPoint(box, light(200, 0)).normal), round(-Math.PI / 2));
  assert.equal(round(litPoint(box, light(120, 140)).normal), round(Math.PI / 2));
  assert.equal(round(litPoint({ ...box, radius: 999 }, light(400, 0)).normal), round(-Math.PI / 4));
});

test("a força cai com a distância e some longe", () => {
  const near = litPoint(box, light(200, 50)).strength;
  const far = litPoint(box, light(200, -100)).strength;
  assert.ok(near > far);
  assert.equal(litPoint(box, light(200, -400)).strength, 0);
});

test("o pulso acende quando a frente passa pela borda", () => {
  const passing = litPoint(box, light(200, 0, { front: 100 })).strength;
  const between = litPoint(box, light(200, 0, { front: 300 })).strength;
  assert.ok(passing > between * 3);
});
