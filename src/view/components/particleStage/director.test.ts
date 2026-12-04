import { test } from "node:test";
import assert from "node:assert/strict";
import { createDirector, pickActiveScene, type SceneBox } from "./director.ts";

test("cena ativa é a que cruza a linha de foco", () => {
  const boxes: SceneBox[] = [
    { id: "hero", top: -400, bottom: 300 },
    { id: "projetos", top: 300, bottom: 2000 },
  ];
  assert.equal(pickActiveScene(boxes, 450), "projetos");
  assert.equal(pickActiveScene(boxes, 100), "hero");
});

test("sem cena na linha de foco, nenhuma fica ativa (só estrelas)", () => {
  const boxes: SceneBox[] = [
    { id: "hero", top: -900, bottom: 0 },
    { id: "stack", top: 800, bottom: 2000 },
  ];
  assert.equal(pickActiveScene(boxes, 450), null);
});

test("cenas aninhadas: vence a menor, a mais específica", () => {
  const boxes: SceneBox[] = [
    { id: "secao", top: 0, bottom: 3000 },
    { id: "lista", top: 200, bottom: 900 },
  ];
  assert.equal(pickActiveScene(boxes, 450), "lista");
});

type Fake = { boxes: SceneBox[]; applied: string[] };

function setup(boxes: SceneBox[], targets: Record<string, string> = {}) {
  const state: Fake = { boxes, applied: [] };
  const director = createDirector<string>({
    measure: () => state.boxes,
    focusY: () => 450,
    resolve: (id) => (id ? targets[id] ?? id : "estrelas"),
    keyOf: (target) => target,
    apply: (target) => state.applied.push(target),
    settleMs: 150,
    holdMs: 2000,
  });
  return { state, director };
}

test("primeira avaliação aplica a cena na hora", () => {
  const { state, director } = setup([{ id: "hero", top: 0, bottom: 900 }]);
  director.evaluate(0);
  assert.deepEqual(state.applied, ["hero"]);
});

test("salto pela página não aplica as cenas atravessadas, só o destino", () => {
  const { state, director } = setup([{ id: "contato", top: 0, bottom: 900 }]);
  director.evaluate(0);

  // Voltar ao topo: cada seção passa pela linha de foco por poucos milissegundos.
  const passagem = ["sobre", "experiencia", "stack", "projetos", "hero"];
  let now = 1000;
  for (const id of passagem) {
    state.boxes = [{ id, top: 0, bottom: 900 }];
    director.evaluate(now);
    now += 40;
    director.evaluate(now);
    now += 40;
  }
  // Parou no hero: depois do tempo de assentar, aplica só ele.
  director.evaluate(now + 200);
  assert.deepEqual(state.applied, ["contato", "hero"]);
});

test("rolagem normal troca de cena depois de assentar", () => {
  const { state, director } = setup([{ id: "hero", top: 0, bottom: 900 }]);
  director.evaluate(0);
  state.boxes = [{ id: "projetos", top: 0, bottom: 900 }];
  director.evaluate(100);
  assert.deepEqual(state.applied, ["hero"]);
  director.evaluate(260);
  assert.deepEqual(state.applied, ["hero", "projetos"]);
});

test("invalidate reaplica só a cena ativa e só se o alvo mudou", () => {
  const targets: Record<string, string> = { lista: "lista:spellchecker", stack: "stack:interface" };
  const { state, director } = setup([{ id: "lista", top: 0, bottom: 900 }], targets);
  director.evaluate(0);

  targets.stack = "stack:api";
  director.invalidate("stack");
  assert.deepEqual(state.applied, ["lista:spellchecker"]);

  director.invalidate("lista");
  assert.deepEqual(state.applied, ["lista:spellchecker"]);

  targets.lista = "lista:taskManager";
  director.invalidate("lista");
  assert.deepEqual(state.applied, ["lista:spellchecker", "lista:taskManager"]);
});

test("voltar para a mesma cena antes de assentar não reaplica nada", () => {
  const { state, director } = setup([{ id: "hero", top: 0, bottom: 900 }]);
  director.evaluate(0);
  state.boxes = [{ id: "projetos", top: 0, bottom: 900 }];
  director.evaluate(50);
  state.boxes = [{ id: "hero", top: 0, bottom: 900 }];
  director.evaluate(100);
  director.evaluate(400);
  assert.deepEqual(state.applied, ["hero"]);
});

test("salto anunciado aplica o destino na hora e ignora a passagem", () => {
  const { state, director } = setup([
    { id: "inicio", top: -6000, bottom: -5100 },
    { id: "stack", top: -3000, bottom: -100 },
    { id: "contato", top: -100, bottom: 900 },
  ]);
  director.evaluate(0);
  assert.deepEqual(state.applied, ["contato"]);

  // Voltar ao topo: o topo do hero está 6000px acima e vai parar em 0.
  director.jump(-6000, 10);
  assert.deepEqual(state.applied, ["contato", "inicio"]);

  // Na viagem o stack passa 400ms pela linha de foco, inclusive entrando nele: não conta.
  for (const [now, top] of [[100, 0], [300, -200], [500, -400]]) {
    state.boxes = [{ id: "stack", top, bottom: top + 2900 }];
    director.evaluate(now);
  }
  assert.deepEqual(state.applied, ["contato", "inicio"]);

  // Chegou: a página parou. O diretor volta a seguir a rolagem.
  state.boxes = [{ id: "inicio", top: 0, bottom: 900 }];
  director.evaluate(700);
  director.evaluate(900);
  assert.deepEqual(state.applied, ["contato", "inicio"]);
  state.boxes = [{ id: "projetos", top: 0, bottom: 900 }];
  director.evaluate(1000);
  director.evaluate(1200);
  assert.deepEqual(state.applied, ["contato", "inicio", "projetos"]);
});

test("salto interrompido: a página parou fora do destino e o diretor volta a seguir a rolagem", () => {
  const { state, director } = setup([{ id: "contato", top: 0, bottom: 900 }]);
  director.evaluate(0);
  director.jump(-6000, 0);
  assert.deepEqual(state.applied, ["contato", "estrelas"]);

  director.evaluate(1000);
  assert.deepEqual(state.applied, ["contato", "estrelas"]);

  director.evaluate(2100);
  director.evaluate(2300);
  assert.deepEqual(state.applied, ["contato", "estrelas", "contato"]);
});

test("o alvo é calculado onde a cena vai estar: no salto, no ponto de chegada", () => {
  const state = { boxes: [{ id: "stack", top: -2000, bottom: 1800 }] as SceneBox[], applied: [] as string[] };
  const director = createDirector<string>({
    measure: () => state.boxes,
    focusY: () => 450,
    resolve: (id, top) => (id ? `${id}@${top}` : "estrelas"),
    keyOf: (target) => target,
    apply: (target) => state.applied.push(target),
    settleMs: 150,
  });
  director.evaluate(0);
  // O topo do stack está 2000px acima e vai parar no topo da tela.
  director.jump(-2000, 10);
  assert.deepEqual(state.applied, ["stack@-2000", "stack@0"]);
});

test("durante um salto, invalidate espera a chegada", () => {
  const targets: Record<string, string> = { stack: "stack:deploy" };
  const { state, director } = setup(
    [
      { id: "stack", top: -5000, bottom: -1100 },
      { id: "contato", top: -100, bottom: 900 },
    ],
    targets,
  );
  director.evaluate(0);
  director.jump(-5000, 10);
  assert.deepEqual(state.applied, ["contato", "stack:deploy"]);

  targets.stack = "stack:api";
  director.invalidate("stack");
  assert.deepEqual(state.applied, ["contato", "stack:deploy"]);

  // Entrar na cena de destino não é chegar: a página ainda rola por dentro dela.
  state.boxes = [{ id: "stack", top: -1800, bottom: 2100 }];
  director.evaluate(500);
  state.boxes = [{ id: "stack", top: -600, bottom: 3300 }];
  director.evaluate(700);
  assert.deepEqual(state.applied, ["contato", "stack:deploy"]);

  // Parou no topo do stack: confere o alvo no ponto real.
  state.boxes = [{ id: "stack", top: 0, bottom: 3900 }];
  director.evaluate(900);
  director.evaluate(1100);
  assert.deepEqual(state.applied, ["contato", "stack:deploy", "stack:api"]);
});
