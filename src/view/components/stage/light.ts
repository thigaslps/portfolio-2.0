/** Luz de um objeto 3D na tela, em px CSS. */
export type PageLight = {
  x: number;
  y: number;
  /** Meia largura de uma luz em faixa (o disco do buraco negro); 0 = ponto. */
  span: number;
  /** Força: 1 = borda acesa por inteiro no ponto mais perto. */
  power: number;
  /** Distância em que a luz cai à metade. */
  reach: number;
  /** Raio da frente de onda (pulsar) e a largura dela; `front` negativo = luz contínua. */
  front: number;
  width: number;
  /** Cor no formato do CSS `rgb(r g b)`: "255 185 143". */
  color: string;
};

export type Box = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Raio dos cantos, como no CSS (acima da metade do lado mais curto vira pílula). */
  radius?: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Ponto aceso: relativo ao canto de cima da caixa, com a normal da borda nele (radianos). */
export type LitPoint = { x: number; y: number; normal: number; strength: number };

/** Normal para fora de cada lado: esquerda, direita, cima, baixo (y da tela, para baixo). */
const EDGE_NORMALS = [Math.PI, 0, -Math.PI / 2, Math.PI / 2];

/**
 * Onde a luz bate na borda de uma caixa e com que força. O ponto é o da borda mais perto
 * da luz (com a luz atrás da caixa, o da borda mais perto dela; nos cantos arredondados,
 * na curva).
 */
export function litPoint(box: Box, light: PageLight): LitPoint {
  // Numa faixa, vale o ponto dela mais perto do meio da caixa.
  const lightX = clamp((box.left + box.right) / 2, light.x - light.span, light.x + light.span);
  const radius = clamp(box.radius ?? 0, 0, Math.min(box.right - box.left, box.bottom - box.top) / 2);
  // O miolo é a caixa sem os cantos: a borda fica a `radius` dele, na direção da luz.
  const coreX = clamp(lightX, box.left + radius, box.right - radius);
  const coreY = clamp(light.y, box.top + radius, box.bottom - radius);
  const away = Math.hypot(lightX - coreX, light.y - coreY);
  let x = coreX;
  let y = coreY;
  let distance: number;
  let normal: number;

  if (away > 0) {
    x += ((lightX - coreX) / away) * radius;
    y += ((light.y - coreY) / away) * radius;
    distance = Math.abs(away - radius);
    normal = Math.atan2(light.y - coreY, lightX - coreX);
  } else {
    // Dentro do miolo: a borda reta mais perto.
    const edges = [lightX - box.left, box.right - lightX, light.y - box.top, box.bottom - light.y];
    const nearest = edges.indexOf(Math.min(...edges));
    if (nearest === 0) x = box.left;
    if (nearest === 1) x = box.right;
    if (nearest === 2) y = box.top;
    if (nearest === 3) y = box.bottom;
    distance = edges[nearest];
    normal = EDGE_NORMALS[nearest];
  }

  const reach = Math.max(light.reach, 1);
  const falloff = 1 / (1 + (distance / reach) ** 2);
  const cutoff = 1 - smoothstep(reach * 2, reach * 4, distance);
  let strength = light.power * falloff * cutoff;
  if (light.front >= 0) {
    // O pulso acende a borda quando a frente passa por ela; entre pulsos fica um resto.
    const offset = (distance - light.front) / Math.max(light.width, 1);
    strength *= 0.25 + 1.5 * Math.exp(-offset * offset);
  }
  return { x: x - box.left, y: y - box.top, normal, strength: Math.max(strength, 0) };
}
