import { test } from "node:test";
import assert from "node:assert/strict";
import { slotPresence } from "./presence.ts";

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
