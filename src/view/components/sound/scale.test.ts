import { test } from "node:test";
import assert from "node:assert/strict";
import { note, walk } from "./scale.ts";

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.05, `${actual} ≠ ${expected}`);

test("nota: ré 3 no zero, oitavas a cada 5 passos e as notas da pentatônica no meio", () => {
  close(note(0), 146.83);
  close(note(5), 293.66);
  close(note(10), 587.32);
  close(note(-5), 73.42);
  // Lá 3, fá sustenido 4 e si 4.
  close(note(3), 219.99);
  close(note(7), 369.99);
  close(note(9), 493.87);
});

test("melodia da rolagem: anda no sentido dela, pula, volta e rebate nas pontas", () => {
  assert.equal(walk(10, 1, 0.5, 8, 15), 11);
  assert.equal(walk(10, -1, 0.5, 8, 15), 9);
  // Pula uma nota.
  assert.equal(walk(10, 1, 0.9, 8, 15), 12);
  // Volta uma.
  assert.equal(walk(10, 1, 0.1, 8, 15), 9);
  // Rebate nas pontas e nunca sai da faixa.
  assert.equal(walk(15, 1, 0.5, 8, 15), 14);
  assert.equal(walk(8, -1, 0.9, 8, 15), 10);
  assert.equal(walk(8, 1, 0.1, 8, 15), 9);
});
