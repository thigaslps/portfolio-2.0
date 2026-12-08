import { test } from "node:test";
import assert from "node:assert/strict";
import { TILT_RANGE, createTilt, readTilt } from "./tilt.ts";

const reading = (beta: number, gamma: number, time: number, angle = 0) => ({ beta, gamma, angle, time });
const near = (value: number | undefined, expected: number) => value !== undefined && Math.abs(value - expected) < 0.02;

test("a primeira leitura é o meio, em qualquer ângulo que a pessoa segure", () => {
  const tilt = createTilt();
  assert.deepEqual(readTilt(tilt, reading(52, -7, 0)), { x: 0, y: 0 });
});

test("inclinar para a direita leva o ponteiro para a direita; o topo para longe, para cima", () => {
  const right = createTilt();
  readTilt(right, reading(0, 0, 0));
  const turned = readTilt(right, reading(0, TILT_RANGE / 2, 16));
  assert.ok(near(turned?.x, 0.5) && near(turned?.y, 0), JSON.stringify(turned));

  const away = createTilt();
  readTilt(away, reading(10, 0, 0));
  const lowered = readTilt(away, reading(10 - TILT_RANGE / 2, 0, 16));
  assert.ok(near(lowered?.y, 0.5) && near(lowered?.x, 0), JSON.stringify(lowered));
});

test("o ponteiro não passa da borda", () => {
  const tilt = createTilt();
  readTilt(tilt, reading(0, 0, 0));
  const edge = readTilt(tilt, reading(0, TILT_RANGE * 2, 16));
  assert.ok(edge?.x === 1 && near(edge.y, 0), JSON.stringify(edge));
});

test("segurando torto por um tempo, o novo jeito de segurar vira o meio", () => {
  const tilt = createTilt();
  readTilt(tilt, reading(50, 0, 0));
  let last = { x: 1, y: 1 };
  for (let ms = 16; ms <= 20000; ms += 16) last = readTilt(tilt, reading(50, 10, ms)) ?? last;
  assert.ok(Math.abs(last.x) < 0.05, `x = ${last.x}`);
});

test("deitado (tela girada 90°), inclinar a borda da direita da tela para baixo vai para a direita", () => {
  const tilt = createTilt();
  readTilt(tilt, reading(0, 0, 0, 90));
  const turned = readTilt(tilt, reading(TILT_RANGE / 2, 0, 16, 90));
  assert.ok(near(turned?.x, 0.5) && near(turned?.y, 0), JSON.stringify(turned));
});

test("quase em pé, o gamma pulando de um lado ao outro (gimbal lock) quase não mexe o ponteiro", () => {
  const tilt = createTilt();
  readTilt(tilt, reading(89.5, 70, 0));
  const flipped = readTilt(tilt, reading(89.5, -70, 16));
  assert.ok(flipped && Math.abs(flipped.x) < 0.06 && Math.abs(flipped.y) < 0.06, JSON.stringify(flipped));
});

test("sem sensor (leitura vazia), nada muda", () => {
  const tilt = createTilt();
  assert.equal(readTilt(tilt, { beta: null, gamma: null, angle: 0, time: 0 }), null);
});
