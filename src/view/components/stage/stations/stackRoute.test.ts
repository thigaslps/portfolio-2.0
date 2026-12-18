import { test } from "node:test";
import assert from "node:assert/strict";
import { ROUTES, arrivals, globeFocus, replyAt, routeAt } from "./stackRoute.ts";

/** Posição aproximada com as placas empilhadas a 0,1 uma da outra. */
function world(param: number) {
  const point = routeAt(param);
  const y = -(point.plate + point.drop) * 0.1 + point.lift * 0.1;
  return { x: point.x, y, z: point.z };
}

test("antes de rolar a pilha o pacote não aparece; no começo, nasce no clique da tela", () => {
  assert.equal(routeAt(0).fade, 0);
  const born = routeAt(0.2);
  assert.equal(born.plate, 0);
  assert.equal(born.fade, 1);
  assert.deepEqual([born.x, born.z], ROUTES[0][0]);
});

test("o fim do caminho de uma placa é o começo do da seguinte (o pacote desce reto)", () => {
  for (let plate = 0; plate < ROUTES.length - 1; plate++) {
    assert.deepEqual(ROUTES[plate].at(-1), ROUTES[plate + 1][0]);
  }
});

test("na passagem entre placas o pacote está descendo pelo furo", () => {
  const between = routeAt(1);
  assert.equal(between.plate, 0);
  assert.ok(between.drop > 0.4 && between.drop < 0.6, `drop = ${between.drop}`);
  assert.deepEqual([between.x, between.z], ROUTES[1][0]);
});

test("o caminho é contínuo do clique ao globo, nos dois sentidos da rolagem", () => {
  let previous = world(0);
  for (let param = 0.001; param < 4; param += 0.001) {
    const current = world(param);
    const step = Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z);
    assert.ok(step < 0.01, `salto de ${step.toFixed(3)} em ${param.toFixed(3)}`);
    previous = current;
  }
});

test("no fim, sobe até o globo e some no ar", () => {
  const end = routeAt(3.9996);
  assert.equal(end.plate, ROUTES.length - 1);
  assert.equal(end.lift, 1);
  assert.equal(end.fade, 0);
});

test("a resposta só sai depois que a requisição some na Terra, já virada para a cidade", () => {
  assert.equal(replyAt(3.5), 0);
  assert.equal(replyAt(3.9996), 1);
  assert.equal(globeFocus(2.9), 0);
  for (let param = 3; param < 4; param += 0.002) {
    if (replyAt(param) === 0) continue;
    assert.equal(routeAt(param).fade, 0, `requisição ainda visível em ${param.toFixed(3)}`);
    assert.equal(globeFocus(param), 1, `Terra ainda virando em ${param.toFixed(3)}`);
  }
});

test("cada placa acende quando o pacote chega nela, e só então", () => {
  assert.equal(arrivals(1.15)[1], 1);
  assert.equal(arrivals(1.0)[1], 0);
  assert.ok(arrivals(1.6)[1] < 0.05);
  assert.equal(arrivals(0.2)[0], 1);
  assert.deepEqual(arrivals(1.15).map((hit, index) => (index === 1 ? 0 : hit)), [0, 0, 0, 0]);
});
