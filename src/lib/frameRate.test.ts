import { test } from "node:test";
import assert from "node:assert/strict";
import { GUARD_START, MIN_FPS, capFps, guardStep, sustainedFps, type GuardState } from "./frameRate.ts";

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

/** As ações do vigia para uma sequência de janelas. */
function run(fpsList: number[], canLower: boolean): string[] {
  let state: GuardState = GUARD_START;
  const actions: string[] = [];
  for (const fps of fpsList) {
    const step = guardStep(state, fps, canLower);
    state = step.state;
    actions.push(step.action);
    if (step.action === "leave") break;
  }
  return actions;
}

test("vigia: lenta logo na chegada, o celular vai direto para a leve", () => {
  assert.deepEqual(run([40], false), ["leave"]);
});

test("vigia: depois da chegada, só duas janelas lentas seguidas reprovam", () => {
  assert.deepEqual(run([60, 40, 60, 40, 60], false), ["keep", "keep", "keep", "keep", "keep"]);
  assert.deepEqual(run([60, 40, 40], false), ["keep", "keep", "leave"]);
});

test("vigia: o computador desce a qualidade uma vez antes de ir para a leve", () => {
  // Melhorou depois de descer: fica na 3D.
  assert.deepEqual(run([40, 60, 60], true), ["lower", "keep", "keep"]);
  // Continuou lento: a primeira janela depois de descer já reprova.
  assert.deepEqual(run([40, 42], true), ["lower", "leave"]);
  // Desceu, rodou bem, e esquentou depois: não desce de novo.
  assert.deepEqual(run([40, 60, 45, 45], true), ["lower", "keep", "keep", "leave"]);
});

test("vigia: muito abaixo do mínimo (sem GPU), o computador vai direto para a leve", () => {
  assert.deepEqual(run([12], true), ["leave"]);
  assert.deepEqual(run([60, 20, 20], true), ["keep", "keep", "leave"]);
});
