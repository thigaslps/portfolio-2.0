import { test } from "node:test";
import assert from "node:assert/strict";
import { FALL_SPAN, fallLocal, fallPose } from "./fall.ts";

const letter = { x: 200, y: 700, width: 120, height: 200, delay: 0 };
const hole = { x: 1000, y: 300, shadow: 90 };
const distance = (pose: { x: number; y: number }) => Math.hypot(pose.x - hole.x, pose.y - hole.y);

test("cada letra cai no seu tempo: o atraso adia e a queda dura FALL_SPAN da rolagem", () => {
  assert.equal(fallLocal(0, 0), 0);
  assert.equal(fallLocal(0.2, 0.2), 0);
  assert.equal(fallLocal(FALL_SPAN, 0), 1);
  assert.equal(fallLocal(1, 0.45), 1);
  assert.ok(Math.abs(fallLocal(0.2 + FALL_SPAN / 2, 0.2) - 0.5) < 1e-9);
});

test("parada, a letra é a do DOM: mesmo lugar, tamanho e cor, sem lente", () => {
  const pose = fallPose(letter, hole, 0, 0);
  assert.deepEqual([pose.x, pose.y, pose.scale, pose.stretch], [200, 700, 1, 1]);
  assert.deepEqual([pose.heat, pose.shift, pose.lens, pose.alpha], [0, 0, 0, 1]);
});

test("a letra se aproxima do buraco sem nunca cruzar o horizonte e some congelada nele", () => {
  let last = Infinity;
  for (let step = 1; step <= 20; step++) {
    const pose = fallPose(letter, hole, step / 20, 1);
    const now = distance(pose);
    assert.ok(now < last, `passo ${step}: ${now} >= ${last}`);
    assert.ok(now > hole.shadow, `passo ${step}: cruzou o horizonte (${now})`);
    last = now;
  }
  const end = fallPose(letter, hole, 1, 1);
  assert.equal(end.alpha, 0);
  assert.equal(end.shift, 1);
});

test("perto do horizonte a letra estica na direção do buraco (espaguetificação)", () => {
  assert.equal(fallPose(letter, hole, 0.05, 0).stretch, 1);
  const near = fallPose(letter, hole, 0.9, 0);
  assert.ok(near.stretch > 2, `esticada: ${near.stretch}`);
  // A direção da esticada aponta da letra para o buraco.
  const toHole = Math.atan2(hole.y - near.y, hole.x - near.x);
  assert.ok(Math.abs(Math.atan2(Math.sin(near.radial - toHole), Math.cos(near.radial - toHole))) < 1e-9);
});

test("a letra esquenta no começo da queda e a lente entra aos poucos", () => {
  const early = fallPose(letter, hole, 0.2, 0);
  const mid = fallPose(letter, hole, 0.5, 0);
  assert.ok(early.heat > 0 && early.heat < mid.heat);
  assert.ok(early.lens > 0 && mid.lens === 1);
});
