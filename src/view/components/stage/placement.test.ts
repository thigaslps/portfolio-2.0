import { test } from "node:test";
import assert from "node:assert/strict";
import { placeInSlot } from "./placement.ts";

const viewport = { width: 1440, height: 900 };

test("espaço pequeno demais (ou escondido) não recebe forma", () => {
  assert.equal(placeInSlot({ top: 100, bottom: 100, left: 0, right: 0 }, viewport), null);
  assert.equal(placeInSlot({ top: 100, bottom: 110, left: 0, right: 600 }, viewport), null);
});

test("espaço inteiro na tela: forma centrada nele, do tamanho do menor lado", () => {
  const place = placeInSlot({ top: 200, bottom: 600, left: 800, right: 1300 }, viewport);
  assert.deepEqual(place, { cx: 1050, cy: 400, size: 400 });
});

test("o tamanho respeita a fração máxima da altura da tela", () => {
  const place = placeInSlot({ top: 0, bottom: 900, left: 700, right: 1440 }, viewport, 0.5);
  assert.equal(place?.size, 450);
});

test("peça larga num espaço largo e baixo usa a largura", () => {
  const rect = { top: 270, bottom: 574, left: 24, right: 366 };
  const square = placeInSlot(rect, { width: 390, height: 844 }, 0.7);
  const wide = placeInSlot(rect, { width: 390, height: 844 }, 0.7, { width: 0.8, height: 0.7 });
  assert.ok(square && wide);
  assert.equal(square.size, 304);
  assert.equal(wide.size, 342 / 0.8);
  // A parte ocupada cabe no espaço (aqui no meio da tela, onde a forma fica).
  assert.ok(wide.size * 0.8 <= 342 && wide.size * 0.7 <= 304);
  assert.equal(wide.cy, 422);
});

test("espaço alto: a forma fica no meio da tela enquanto o espaço cobre a tela", () => {
  const place = placeInSlot({ top: -1200, bottom: 1600, left: 800, right: 1300 }, viewport);
  assert.equal(place?.cy, 450);
});

test("espaço alto saindo por cima: a forma acompanha a borda de baixo", () => {
  const place = placeInSlot({ top: -2000, bottom: 300, left: 800, right: 1300 }, viewport);
  assert.ok(place);
  assert.equal(place.cy, 300 - place.size / 2);
});

test("espaço alto entrando por baixo: a forma encosta na borda de cima", () => {
  const place = placeInSlot({ top: 700, bottom: 3000, left: 800, right: 1300 }, viewport);
  assert.ok(place);
  assert.equal(place.cy, 700 + place.size / 2);
});
