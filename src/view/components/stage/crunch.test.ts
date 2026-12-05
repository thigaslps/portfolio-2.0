import { test } from "node:test";
import assert from "node:assert/strict";
import { crunchFade, crunchScale, unscaleRect } from "./crunch.ts";

test("escala do Big Crunch: inteira em 0, quase um ponto em 1, sempre positiva", () => {
  assert.equal(crunchScale(0), 1);
  assert.ok(crunchScale(1) > 0 && crunchScale(1) < 0.05);
  assert.ok(crunchScale(0.3) > crunchScale(0.6));
});

test("o DOM some antes de virar ponto e só volta com a página quase inteira", () => {
  assert.equal(crunchFade(0), 1);
  assert.equal(crunchFade(0.9), 0);
  assert.equal(crunchFade(0.5, true), 0);
  assert.equal(crunchFade(0, true), 1);
});

test("desfazer a escala devolve o retângulo original", () => {
  const viewport = { width: 1440, height: 900 };
  const original = { left: 900, right: 1300, top: 200, bottom: 600 };
  const scale = 0.4;
  const cx = 720;
  const cy = 450;
  const scaled = {
    left: cx + (original.left - cx) * scale,
    right: cx + (original.right - cx) * scale,
    top: cy + (original.top - cy) * scale,
    bottom: cy + (original.bottom - cy) * scale,
  };
  const back = unscaleRect(scaled, viewport, scale);
  for (const key of ["left", "right", "top", "bottom"] as const) {
    assert.ok(Math.abs(back[key] - original[key]) < 1e-9);
  }
});
