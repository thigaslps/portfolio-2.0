import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_FPS, capFps, sustainedFps } from "./frameRate.ts";

const frames = (ms: number, count: number) => Array.from({ length: count }, () => ms);

test("o teto é o da tela, mesmo com a carga da página atrasando alguns quadros", () => {
  const busy60 = [...frames(16.7, 14), 48, 120, 33, 260, 70, 33];
  assert.ok(capFps(busy60) >= MIN_FPS);
  // 120 Hz passa folgado.
  assert.ok(capFps(frames(8.3, 20)) > 110);
});

test("Modo de Pouca Energia (30) e aparelho quente (24) ficam abaixo do mínimo", () => {
  assert.ok(capFps(frames(33.3, 20)) < MIN_FPS);
  assert.ok(capFps(frames(41.7, 16)) < MIN_FPS);
  // Sem quadro nenhum medido não dá para confiar no aparelho.
  assert.equal(capFps([]), 0);
});

test("o ritmo sustentado ignora um travão sozinho, mas não vários", () => {
  const smooth = [...frames(16.7, 118), 300, 280];
  assert.ok(sustainedFps(smooth) >= MIN_FPS);
  const janky = [...frames(16.7, 60), ...frames(40, 60)];
  assert.ok(sustainedFps(janky) < MIN_FPS);
  // Metade dos quadros perdidos (45 por segundo) também não serve.
  const halfDropped = Array.from({ length: 120 }, (_, index) => (index % 3 === 0 ? 33.3 : 16.7));
  assert.ok(sustainedFps(halfDropped) < MIN_FPS);
  assert.equal(sustainedFps([]), 0);
});
