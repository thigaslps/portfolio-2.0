import { test } from "node:test";
import assert from "node:assert/strict";
import { curatedProjects } from "../../../data/projects.ts";
import { MAX_CHILDREN, assemblyOf, liftOf, parentsOf, parseLayout, tiltOf, type PrintLayerSpec } from "./printLayers.ts";

const layout = (layers: unknown[]) => JSON.stringify({ w: 1800, h: 1125, l: layers });

test("lê as camadas do print e recusa o que está fora do formato", () => {
  const parsed = parseLayout(layout([[20, 20, 100, 50, 4, 1]]));
  assert.deepEqual(parsed, { width: 1800, height: 1125, layers: [[20, 20, 100, 50, 4, 1]] });

  assert.equal(parseLayout(undefined), null);
  assert.equal(parseLayout("não é json"), null);
  assert.equal(parseLayout(layout([])), null);
  // Fora da imagem, nível inválido, número de campos errado e texto no lugar de número.
  assert.equal(parseLayout(layout([[1750, 20, 100, 50, 4, 1]])), null);
  assert.equal(parseLayout(layout([[20, 20, 100, 50, 4, 4]])), null);
  assert.equal(parseLayout(layout([[20, 20, 100, 50, 4]])), null);
  assert.equal(parseLayout(layout([[20, "20", 100, 50, 4, 1]])), null);
});

test("recusa camada que passa da borda de outra mais baixa", () => {
  // O botão sai do painel pela direita: o pedaço dentro dele seria desenhado duas vezes.
  assert.equal(parseLayout(layout([[0, 0, 500, 400, 0, 1], [480, 100, 60, 60, 30, 3]])), null);
  // Inteiro dentro, ou fora de tudo, pode; da mesma altura também (sobem juntas).
  assert.notEqual(parseLayout(layout([[0, 0, 500, 400, 0, 1], [420, 100, 60, 60, 30, 3]])), null);
  assert.notEqual(parseLayout(layout([[0, 0, 500, 400, 0, 1], [520, 100, 60, 60, 30, 3]])), null);
  assert.notEqual(parseLayout(layout([[0, 0, 500, 400, 0, 1], [480, 100, 60, 60, 30, 1]])), null);
});

test("recusa camada dentro de duas do mesmo nível (só uma deixaria o vão)", () => {
  const twins = [[100, 100, 400, 300, 8, 1], [100, 100, 400, 300, 8, 1]];
  assert.equal(parseLayout(layout([...twins, [150, 150, 80, 40, 4, 3]])), null);
  // Sem nada dentro, gêmeas podem.
  assert.notEqual(parseLayout(layout(twins)), null);
});

test("as camadas dos prints dos projetos são válidas (senão o print fica plano sem aviso)", () => {
  let checked = 0;
  for (const { media } of curatedProjects) {
    if (media.type !== "screens") continue;
    for (const image of media.images) {
      if (!image.layers) continue;
      checked += 1;
      const raw = JSON.stringify({ w: image.width, h: image.height, l: image.layers });
      assert.notEqual(parseLayout(raw), null, image.src);
    }
  }
  assert.ok(checked >= 2);
});

test("recusa camada com filhos demais (o shader percorre uma lista fixa)", () => {
  const many = Array.from({ length: MAX_CHILDREN + 1 }, (_, i) => [i * 100, 0, 90, 90, 0, 1]);
  assert.equal(parseLayout(layout(many)), null);
  assert.notEqual(parseLayout(layout(many.slice(1))), null);
});

test("o pai de cada camada é a menor de nível mais baixo que a contém", () => {
  const layers: PrintLayerSpec[] = [
    [0, 0, 1000, 800, 0, 1], // painel
    [10, 10, 400, 300, 0, 2], // cartão no painel
    [20, 20, 50, 30, 0, 3], // botão no cartão
    [900, 700, 300, 300, 0, 3], // passa da borda do painel: fica na base
    [10, 10, 400, 300, 0, 2], // mesmo lugar e nível do cartão: um não é pai do outro
  ];
  assert.deepEqual(parentsOf(layers), [-1, 0, 1, -1, 0]);
  // Do mesmo tamanho, fica a de nível mais alto, em qualquer ordem da lista.
  const same: PrintLayerSpec[] = [
    [100, 100, 400, 300, 8, 1],
    [100, 100, 400, 300, 8, 2],
    [150, 150, 80, 40, 4, 3],
  ];
  assert.deepEqual(parentsOf(same), [-1, 0, 1]);
  assert.deepEqual(parentsOf([same[1], same[0], same[2]]), [1, -1, 0]);
});

test("montagem: desmontado com o centro na borda de baixo, montado pouco abaixo do meio", () => {
  assert.equal(assemblyOf(900, 900), 0);
  assert.equal(assemblyOf(1400, 900), 0);
  assert.equal(assemblyOf(900 * 0.55, 900), 1);
  assert.equal(assemblyOf(-200, 900), 1);
  const middle = assemblyOf(700, 900);
  assert.ok(middle > 0 && middle < 1);
});

test("as camadas pousam de baixo para cima e todas estão no lugar com a montagem completa", () => {
  for (const level of [1, 2, 3]) {
    assert.equal(liftOf(0, level), 1);
    assert.equal(liftOf(1, level), 0);
  }
  assert.equal(tiltOf(0), 1);
  assert.equal(tiltOf(0.75), 0);
  // No meio da montagem, quanto mais alto o nível, mais no ar.
  assert.ok(liftOf(0.7, 3) > liftOf(0.7, 2) && liftOf(0.7, 2) > liftOf(0.7, 1));
  // A inclinação acaba antes do último nível pousar.
  assert.ok(tiltOf(0.8) === 0 && liftOf(0.8, 3) > 0);
});
