import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivalOf, formatArrival } from "./arrival.ts";

const entry = { responseEnd: 412.6, transferSize: 18_000, encodedBodySize: 17_500 };

test("a chegada é o último byte do HTML, contada da abertura se a página foi pré-carregada", () => {
  assert.deepEqual(arrivalOf(entry), { ms: 412.6, cached: false });
  assert.ok(Math.abs((arrivalOf({ ...entry, activationStart: 400 })?.ms ?? 0) - 12.6) < 1e-9);
  // Pronta antes do clique: não há o que mostrar.
  assert.equal(arrivalOf({ ...entry, activationStart: 500 }), null);
  assert.equal(arrivalOf(undefined), null);
  assert.equal(arrivalOf({ ...entry, responseEnd: 0 }), null);
});

test("sem bytes pela rede, a página veio do cache do navegador", () => {
  assert.equal(arrivalOf({ ...entry, transferSize: 0 })?.cached, true);
  assert.equal(arrivalOf({ ...entry, deliveryType: "cache" })?.cached, true);
  // Sem corpo nenhum (resposta vazia ou sem permissão de medir), não dá para dizer.
  assert.equal(arrivalOf({ ...entry, transferSize: 0, encodedBodySize: 0 })?.cached, false);
});

test("milissegundos abaixo de 1 s, segundos com vírgula acima", () => {
  assert.equal(formatArrival(412.6), "413 ms");
  assert.equal(formatArrival(0.3), "1 ms");
  assert.equal(formatArrival(1260), "1,3 s");
  assert.equal(formatArrival(1000), "1,0 s");
});
