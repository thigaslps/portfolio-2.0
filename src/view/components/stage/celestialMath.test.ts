import { test } from "node:test";
import assert from "node:assert/strict";
import { altitude, equatorial, placeFromTimeZone, project, siderealTime, skyBasis } from "./celestialMath.ts";

const DEGREE = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);

test("hora sideral: 280,46° em Greenwich no meio-dia de 1/1/2000, e um dia sideral é mais curto", () => {
  assert.ok(Math.abs(siderealTime(J2000, 0) / DEGREE - 280.46) < 0.01);
  const nextDay = siderealTime(J2000 + 86_400_000, 0) / DEGREE;
  assert.ok(Math.abs(nextDay - 281.45) < 0.01, `${nextDay}`);
  // A leste, mais tarde no céu.
  assert.ok(Math.abs(siderealTime(J2000, 30) / DEGREE - 310.46) < 0.01);
});

test("o lugar vem do fuso: cidade conhecida ou longitude pelo deslocamento", () => {
  assert.deepEqual(placeFromTimeZone("America/Sao_Paulo", 180), { lat: -23.55, lon: -46.63 });
  assert.deepEqual(placeFromTimeZone("Etc/GMT+3", 180), { lat: 0, lon: -45 });
  assert.deepEqual(placeFromTimeZone(undefined, -60), { lat: 0, lon: 15 });
  // Cidade fora da lista: a latitude típica da região.
  assert.deepEqual(placeFromTimeZone("Europe/Vienna", -60), { lat: 48, lon: 15 });
  // O V8 devolve o nome antigo de alguns fusos; os dois nomes acham a mesma cidade.
  assert.deepEqual(placeFromTimeZone("America/Buenos_Aires", 180), { lat: -34.6, lon: -58.38 });
  assert.deepEqual(placeFromTimeZone("Asia/Calcutta", -330), { lat: 22.57, lon: 88.36 });
});

test("a estrela que passa no meridiano com declinação igual à latitude está no centro (zênite)", () => {
  const lst = 1.3;
  const basis = skyBasis(-23.5, lst, 0);
  const star = equatorial(lst, -23.5 * DEGREE);
  const point = project(star, basis, 100);
  assert.ok(Math.abs(point.x) < 1e-9 && Math.abs(point.y) < 1e-9);
  assert.ok(Math.abs(altitude(star, basis) - 1) < 1e-9);
});

test("olhando para cima com o norte no alto da tela, o leste fica à esquerda", () => {
  const lst = 2;
  const basis = skyBasis(0, lst, 0);
  const north = project(equatorial(lst, 20 * DEGREE), basis, 100);
  assert.ok(north.y > 0 && Math.abs(north.x) < 1e-9);
  // Uma hora antes do meridiano: ainda a leste.
  const east = project(equatorial(lst + 15 * DEGREE, 0), basis, 100);
  assert.ok(east.x < 0, `x = ${east.x}`);
});

test("o polo norte celeste fica abaixo do horizonte em São Paulo e no zênite no polo", () => {
  const pole = equatorial(0, 90 * DEGREE);
  assert.ok(altitude(pole, skyBasis(-23.5, 0.7, 0)) < 0);
  assert.ok(Math.abs(altitude(pole, skyBasis(90, 0.7, 0)) - 1) < 1e-9);
});

test("rolando, a vista desce para o sul: uma estrela ao sul do zênite chega mais perto do centro", () => {
  const lst = 0.4;
  const star = equatorial(lst, (-23.5 - 30) * DEGREE);
  const before = project(star, skyBasis(-23.5, lst, 0), 100);
  const after = project(star, skyBasis(-23.5, lst, 20 * DEGREE), 100);
  assert.ok(before.y < 0 && Math.abs(after.y) < Math.abs(before.y));
  // A altura é do céu, não da vista: o zênite continua no zênite.
  const zenith = equatorial(lst, -23.5 * DEGREE);
  assert.ok(Math.abs(altitude(zenith, skyBasis(-23.5, lst, 20 * DEGREE), 20 * DEGREE) - 1) < 1e-9);
});
