import { test } from "node:test";
import assert from "node:assert/strict";
import { layerWeights } from "./stackFocus.ts";

test("no meio de uma camada, só ela fica em foco", () => {
  assert.deepEqual(layerWeights(1.5, 4), [0, 1, 0, 0]);
});

test("na passagem entre duas camadas, as duas dividem o foco", () => {
  const weights = layerWeights(2, 4);
  assert.equal(weights[1], 0.5);
  assert.equal(weights[2], 0.5);
  assert.equal(weights[0] + weights[3], 0);
});

test("antes do pin começar, a primeira camada já está em foco", () => {
  assert.equal(layerWeights(0, 4)[0], 1);
});

test("no fim do pin, a última camada continua em foco", () => {
  assert.equal(layerWeights(3.9999, 4)[3], 1);
});
