/**
 * Contas da Terra do deploy (`stations/earth.ts`), sem three: pontos na superfície, o
 * norte de cada lugar e o arco da resposta.
 */
import type { Vec3 } from "../celestialMath";

export type { Vec3 };

const DEGREE = Math.PI / 180;

/**
 * De onde a resposta vem: atrás do horizonte, a este ângulo da cidade, para o nordeste. Não é
 * um lugar de verdade: a página sai da borda da rede mais perto de quem visita, e apontar um
 * servidor no mapa seria inventar.
 */
export const REPLY_ANGLE = 130 * DEGREE;
export const REPLY_BEARING = 50 * DEGREE;
/**
 * O ponto de frente para a câmera fica a este ângulo ao norte da cidade: com a cidade no
 * meio do disco, qualquer arco até ela seria visto de perfil (uma linha reta).
 */
export const FACING_OFFSET = 35 * DEGREE;

/**
 * Ponto na esfera de raio 1 para latitude e longitude em graus, no espaço da
 * `SphereGeometry` do three com textura equirretangular: longitude 0 em +x, 90° oeste em
 * +z e o norte em +y.
 */
export function surfacePoint(lat: number, lon: number): Vec3 {
  const phi = lat * DEGREE;
  const lambda = lon * DEGREE;
  return [Math.cos(phi) * Math.cos(lambda), Math.sin(phi), -Math.cos(phi) * Math.sin(lambda)];
}

/** Ângulo entre duas direções de comprimento 1 (rad). */
export function angleBetween(a: Vec3, b: Vec3): number {
  return Math.acos(Math.min(Math.max(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1), 1));
}

/** Direção do norte ao longo da superfície num ponto (comprimento 1); nos polos, uma qualquer. */
export function northAt(point: Vec3): Vec3 {
  const [x, y, z] = point;
  // O eixo (0, 1, 0) sem a parte na direção do ponto.
  const north: Vec3 = [-y * x, 1 - y * y, -y * z];
  const length = Math.hypot(north[0], north[1], north[2]);
  if (length < 1e-6) return [1, 0, 0];
  return [north[0] / length, north[1] / length, north[2] / length];
}

/** Direção do leste num ponto: com o norte para cima e o ponto de frente, fica à direita. */
export function eastAt(point: Vec3): Vec3 {
  const [nx, ny, nz] = northAt(point);
  const [x, y, z] = point;
  return [ny * z - nz * y, nz * x - nx * z, nx * y - ny * x];
}

/** Onde se chega saindo de um ponto na direção `bearing` (rad, 0 = norte, π/2 = leste) e andando `angle`. */
export function travel(point: Vec3, bearing: number, angle: number): Vec3 {
  const north = northAt(point);
  const east = eastAt(point);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const n = Math.cos(bearing) * s;
  const e = Math.sin(bearing) * s;
  return [
    point[0] * c + north[0] * n + east[0] * e,
    point[1] * c + north[1] * n + east[1] * e,
    point[2] * c + north[2] * n + east[2] * e,
  ];
}

/** O começo do arco da resposta, atrás do horizonte. */
export function replyOrigin(city: Vec3): Vec3 {
  return travel(city, REPLY_BEARING, REPLY_ANGLE);
}

/** O ponto que fica de frente para a câmera quando a Terra mostra a cidade. */
export function facingPoint(city: Vec3): Vec3 {
  return travel(city, 0, FACING_OFFSET);
}

/**
 * Ponto do arco da resposta (`t` de 0 a 1), de `from` a `to` pelo grande círculo,
 * subindo acima da superfície no meio: mais alto quanto mais longe for.
 */
export function arcPoint(from: Vec3, to: Vec3, t: number): Vec3 {
  const angle = angleBetween(from, to);
  const s = Math.sin(angle);
  let point: Vec3;
  if (s < 1e-4) {
    // Mesmo lugar (ou o oposto exato, que `replyOrigin` não dá): sem arco a seguir.
    point = [from[0], from[1], from[2]];
  } else {
    const a = Math.sin((1 - t) * angle) / s;
    const b = Math.sin(t * angle) / s;
    point = [from[0] * a + to[0] * b, from[1] * a + to[1] * b, from[2] * a + to[2] * b];
  }
  const height = 1 + Math.sin(Math.PI * t) * (0.03 + (0.3 * angle) / Math.PI);
  return [point[0] * height, point[1] * height, point[2] * height];
}
