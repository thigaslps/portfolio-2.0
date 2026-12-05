import { test } from "node:test";
import assert from "node:assert/strict";
import { slotPresence, slotTransit } from "./presence.ts";

const vh = 900;

test("espaço fora da tela: sem presença", () => {
  assert.equal(slotPresence({ top: 950, bottom: 1400 }, vh).presence, 0);
  assert.equal(slotPresence({ top: -700, bottom: -10 }, vh).presence, 0);
});

test("espaço inteiro na tela: presença total e progresso zero no centro", () => {
  const view = slotPresence({ top: 250, bottom: 650 }, vh);
  assert.equal(view.presence, 1);
  assert.equal(view.progress, 0);
});

test("entrando por baixo: presença sobe aos poucos e o progresso é negativo", () => {
  const pouco = slotPresence({ top: 840, bottom: 1240 }, vh);
  const metade = slotPresence({ top: 700, bottom: 1100 }, vh);
  assert.ok(pouco.presence > 0 && pouco.presence < metade.presence);
  assert.ok(pouco.progress < metade.progress && metade.progress < 0);
});

test("saindo por cima: progresso positivo até 1", () => {
  const saindo = slotPresence({ top: -300, bottom: 100 }, vh);
  assert.ok(saindo.progress > 0 && saindo.progress < 1);
  assert.equal(slotPresence({ top: -400, bottom: 0 }, vh).progress, 1);
});

test("espaço mais alto que a tela: presença total enquanto cobre a tela", () => {
  assert.equal(slotPresence({ top: -1000, bottom: 1500 }, vh).presence, 1);
});

test("travessia: zero com o de cima inteiro, um com o de baixo inteiro", () => {
  const altura = 400;
  const de = (top: number) => ({ top, bottom: top + altura });
  // O de cima no meio da tela e o de baixo duas telas abaixo.
  assert.equal(slotTransit(de(250), de(250 + 2 * vh), vh)?.value, 0);
  // O de baixo no meio da tela e o de cima duas telas acima.
  assert.equal(slotTransit(de(250 - 2 * vh), de(250), vh)?.value, 1);
});

test("travessia: anda junto com a rolagem entre os dois", () => {
  const altura = 400;
  const de = (top: number) => ({ top, bottom: top + altura });
  const gap = 2 * vh;
  const at = (scroll: number) => slotTransit(de(250 - scroll), de(250 + gap - scroll), vh)?.value ?? -1;
  assert.ok(at(500) > 0 && at(500) < at(900) && at(900) < at(1300) && at(1300) < 1);
});

test("travessia: sem caminho quando os dois cabem juntos na tela", () => {
  assert.equal(slotTransit({ top: 100, bottom: 400 }, { top: 450, bottom: 750 }, vh), null);
});
