import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FACING_OFFSET,
  REPLY_ANGLE,
  angleBetween,
  arcPoint,
  eastAt,
  facingPoint,
  northAt,
  replyOrigin,
  surfacePoint,
  travel,
  type Vec3,
} from "./earthMath.ts";

const close = (a: Vec3, b: Vec3, tolerance = 1e-9) => a.every((value, i) => Math.abs(value - b[i]) < tolerance);
const length = (p: Vec3) => Math.hypot(p[0], p[1], p[2]);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test("pontos da superfície no espaço da esfera do three: Greenwich em +x, 90° oeste em +z, norte em +y", () => {
  assert.ok(close(surfacePoint(0, 0), [1, 0, 0]));
  assert.ok(close(surfacePoint(0, -90), [0, 0, 1]));
  assert.ok(close(surfacePoint(0, 90), [0, 0, -1]));
  assert.ok(close(surfacePoint(90, 40), [0, 1, 0]));
  assert.ok(Math.abs(length(surfacePoint(-23.55, -46.63)) - 1) < 1e-12);
});

test("o norte de um lugar é tangente à superfície e aponta para o polo, até nos polos", () => {
  for (const [lat, lon] of [[-23.55, -46.63], [35.68, 139.7], [0, 0], [64, -21]]) {
    const point = surfacePoint(lat, lon);
    const north = northAt(point);
    assert.ok(Math.abs(length(north) - 1) < 1e-9);
    assert.ok(Math.abs(dot(north, point)) < 1e-9);
    // Andar um pouco para o norte aumenta a latitude.
    const ahead: Vec3 = [point[0] + north[0] * 1e-3, point[1] + north[1] * 1e-3, point[2] + north[2] * 1e-3];
    assert.ok(ahead[1] / length(ahead) > point[1]);
  }
  const pole = northAt([0, 1, 0]);
  assert.ok(Math.abs(length(pole) - 1) < 1e-9 && Math.abs(pole[1]) < 1e-9);
});

test("andar para o norte sobe a latitude; para o leste, a longitude", () => {
  const point = surfacePoint(-23.55, -46.63);
  const north = travel(point, 0, 0.1);
  const east = travel(point, Math.PI / 2, 0.01);
  assert.ok(Math.abs(angleBetween(north, point) - 0.1) < 1e-9);
  assert.ok(Math.asin(north[1]) > Math.asin(point[1]));
  // Longitude no espaço da esfera: atan2(-z, x).
  assert.ok(Math.atan2(-east[2], east[0]) > Math.atan2(-point[2], point[0]));
  assert.ok(Math.abs(dot(eastAt(point), point)) < 1e-9 && Math.abs(dot(eastAt(point), northAt(point))) < 1e-9);
});

for (const [name, lat, lon] of [["São Paulo", -23.55, -46.63], ["Tóquio", 35.68, 139.69], ["Reykjavík", 64.15, -21.94]] as const) {
  test(`a resposta vem de trás do horizonte e chega em curva (${name})`, () => {
    const city = surfacePoint(lat, lon);
    const origin = replyOrigin(city);
    const facing = facingPoint(city);
    assert.ok(Math.abs(angleBetween(origin, city) - REPLY_ANGLE) < 1e-9);
    assert.ok(Math.abs(angleBetween(facing, city) - FACING_OFFSET) < 1e-9);
    // Com o ponto de frente para a câmera, o começo fica atrás do globo e a cidade na frente.
    assert.ok(dot(origin, facing) < 0);
    assert.ok(dot(city, facing) > 0.5);
    // O plano do arco passa longe do centro do disco: visto de frente, é uma curva.
    const [ax, ay, az] = origin;
    const [bx, by, bz] = city;
    const normal: Vec3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const away = Math.asin(Math.abs(dot(normal, facing)) / length(normal));
    assert.ok(away > (15 * Math.PI) / 180, `${((away * 180) / Math.PI).toFixed(1)}°`);
  });
}

test("o arco começa e termina na superfície e sobe no meio, mais alto quanto mais longe", () => {
  const city = surfacePoint(-23.55, -46.63);
  const origin = replyOrigin(city);
  assert.ok(close(arcPoint(origin, city, 0), origin));
  assert.ok(close(arcPoint(origin, city, 1), city));
  const lisboa = surfacePoint(38.7, -9.1);
  const near = length(arcPoint(city, surfacePoint(-22.9, -43.2), 0.5));
  const far = length(arcPoint(city, lisboa, 0.5));
  assert.ok(near > 1.02 && far > near, `${near} ${far}`);
  // No meio do caminho, o ângulo até as duas pontas é o mesmo.
  const middle = arcPoint(city, lisboa, 0.5);
  const unit: Vec3 = [middle[0] / length(middle), middle[1] / length(middle), middle[2] / length(middle)];
  assert.ok(Math.abs(angleBetween(unit, city) - angleBetween(unit, lisboa)) < 1e-9);
});

test("mesmo lugar: o arco fica parado na ponta, sem NaN", () => {
  const here = surfacePoint(10, 20);
  const point = arcPoint(here, here, 0.5);
  assert.ok(point.every(Number.isFinite));
  assert.ok(close(point.map((v) => v / length(point)) as Vec3, here));
});
