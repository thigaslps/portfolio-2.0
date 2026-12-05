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
