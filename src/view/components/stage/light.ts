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

export type Box = { left: number; top: number; right: number; bottom: number };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Onde a luz bate na borda de uma caixa e com que força. O ponto é o da borda mais perto
 * da luz (com a luz atrás da caixa, o da borda mais perto dela); `x` e `y` são relativos
 * ao canto de cima da caixa.
 */
export function litPoint(box: Box, light: PageLight): { x: number; y: number; strength: number } {
  // Numa faixa, vale o ponto dela mais perto do meio da caixa.
  const lightX = clamp((box.left + box.right) / 2, light.x - light.span, light.x + light.span);
  let x = clamp(lightX, box.left, box.right);
  let y = clamp(light.y, box.top, box.bottom);
  let distance = Math.hypot(lightX - x, light.y - y);

  if (distance === 0) {
    // Dentro da caixa: a borda mais perto.
    const edges = [lightX - box.left, box.right - lightX, light.y - box.top, box.bottom - light.y];
    const nearest = edges.indexOf(Math.min(...edges));
    if (nearest === 0) x = box.left;
    if (nearest === 1) x = box.right;
    if (nearest === 2) y = box.top;
    if (nearest === 3) y = box.bottom;
    distance = edges[nearest];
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
  return { x: x - box.left, y: y - box.top, strength: Math.max(strength, 0) };
}
