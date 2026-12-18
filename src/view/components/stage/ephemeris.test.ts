import { test } from "node:test";
import assert from "node:assert/strict";
import { moonDirection, moonLit, planetDirection, separation, sunDirection, type PlanetId } from "./ephemeris.ts";

const DEGREE = Math.PI / 180;
const at = (iso: string) => Date.parse(iso);
const degrees = (rad: number) => rad / DEGREE;

test("eclipse lunar total de 3/3/2026: a Lua do lado oposto ao Sol e cheia", () => {
  const ms = at("2026-03-03T11:33:00Z");
  const apart = degrees(separation(moonDirection(ms), sunDirection(ms)));
  assert.ok(apart > 179, `${apart.toFixed(2)}°`);
  assert.ok(moonLit(ms) > 0.999);
});

test("eclipse solar total de 12/8/2026: a Lua na frente do Sol (sem a paralaxe, até ~1°)", () => {
  const ms = at("2026-08-12T17:46:00Z");
  const apart = degrees(separation(moonDirection(ms), sunDirection(ms)));
  assert.ok(apart < 1.5, `${apart.toFixed(2)}°`);
  assert.ok(moonLit(ms) < 0.001);
});

test("equinócio de março de 2026: o Sol no equador (a menos da precessão desde 2000)", () => {
  const [x, y, z] = sunDirection(at("2026-03-20T14:46:00Z"));
  assert.ok(Math.abs(degrees(Math.asin(z))) < 0.3);
  assert.ok(Math.abs(degrees(Math.atan2(y, x))) < 0.6);
});

for (const [planet, iso, minimum] of [
  ["jupiter", "2026-01-10T12:00:00Z", 178],
  ["saturn", "2026-10-04T12:00:00Z", 177],
  ["mars", "2025-01-16T12:00:00Z", 175],
] as [PlanetId, string, number][]) {
  test(`oposição de ${planet} em ${iso.slice(0, 10)}: do lado oposto ao Sol`, () => {
    const ms = at(iso);
    const apart = degrees(separation(planetDirection(planet, ms), sunDirection(ms)));
    assert.ok(apart > minimum, `${apart.toFixed(2)}°`);
  });
}

for (const [planet, low, high] of [
  ["venus", 45, 48],
  ["mercury", 17, 28.5],
] as [PlanetId, number, number][]) {
  test(`${planet} nunca se afasta do Sol mais que a maior elongação`, () => {
    let widest = 0;
    for (let day = 0; day < 730; day++) {
      const ms = at("2026-01-01T00:00:00Z") + day * 86_400_000;
      widest = Math.max(widest, degrees(separation(planetDirection(planet, ms), sunDirection(ms))));
    }
    assert.ok(widest > low && widest < high, `${widest.toFixed(2)}°`);
  });
}
