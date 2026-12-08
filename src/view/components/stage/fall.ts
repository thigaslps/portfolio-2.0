/** Uma letra do nome parada, em px da tela, e quanto da rolagem ela espera para cair. */
export type FallLetter = { x: number; y: number; width: number; height: number; delay: number };

/** Centro do buraco negro e o raio da sombra (o horizonte visto de fora), em px da tela. */
export type FallHole = { x: number; y: number; shadow: number };

/** Onde e como a letra está na queda. Ângulos em radianos, no sentido da tela (y para baixo). */
export type FallPose = {
  x: number;
  y: number;
  /** Tamanho em relação ao parado. */
  scale: number;
  /** Giro da própria letra. */
  spin: number;
  /** Direção da letra para o buraco: é nela que a maré estica. */
  radial: number;
  /** Esticada ao longo de `radial` (1 = nenhuma); na outra direção ela afina junto. */
  stretch: number;
  /** 0 a 1: brasa, a letra esquentando ao começar a cair. */
  heat: number;
  /** 0 a 1: desvio para o vermelho perto do horizonte. */
  shift: number;
  /** 0 a 1: quanto a lente do buraco atua na letra (parada, nenhuma: fica igual à do DOM). */
  lens: number;
  alpha: number;
};

/**
 * Raio da sombra do buraco negro parado, em fração do espaço dele (o exato, que cresce no
 * mergulho, vem de `stations/blackHole.ts`). Só a queda pelo DOM, sem palco, usa este.
 */
export const REST_SHADOW = 0.144;
/** Fração da rolagem da saída que cada letra leva para cair (o atraso vem antes). */
export const FALL_SPAN = 0.55;
/** A letra para um pouco fora da sombra: vista de longe, nunca cruza o horizonte. */
const HOVER = 1.12;
/** Altura da letra no fim, em raios da sombra. */
const END_HEIGHT = 0.55;
/** Esticada máxima pela maré, colada no horizonte. */
const MAX_STRETCH = 3.6;

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Avanço da queda de uma letra (0 a 1) pelo avanço da saída do hero. */
export function fallLocal(fall: number, delay: number): number {
  return clamp01((fall - delay) / FALL_SPAN);
}

/**
 * Pose de uma letra caindo no buraco negro: espiral cada vez mais fechada, esticada pela
 * maré perto do horizonte (espaguetificação), esquentando e depois avermelhando. Vista de
 * longe ela desacelera e congela rente ao horizonte, apagando, sem nunca cruzar.
 */
export function fallPose(letter: FallLetter, hole: FallHole, local: number, index: number): FallPose {
  if (local <= 0) {
    const radial = Math.atan2(hole.y - letter.y, hole.x - letter.x);
    return { x: letter.x, y: letter.y, scale: 1, spin: 0, radial, stretch: 1, heat: 0, shift: 0, lens: 0, alpha: 1 };
  }
  const u = smoothstep(0, 1, local);
  const dx = letter.x - hole.x;
  const dy = letter.y - hole.y;
  const start = Math.max(Math.hypot(dx, dy), 1);
  const end = Math.min(hole.shadow * HOVER, start);
  // Cai rápido e depois quase para: a derivada vai a zero no horizonte (tempo dilatado).
  const radius = end + (start - end) * (1 - u) ** 2;
  // A espiral fecha mais rápido perto do centro.
  const angle = 1.2 * u + 1.4 * u ** 3;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = hole.x + ((dx * cos - dy * sin) / start) * radius;
  const y = hole.y + ((dx * sin + dy * cos) / start) * radius;

  const endScale = Math.min(1, (hole.shadow * END_HEIGHT) / Math.max(letter.height, 1));
  const tide = smoothstep(hole.shadow * 4, hole.shadow * HOVER, radius);
  return {
    x,
    y,
    scale: 1 + (endScale - 1) * u,
    spin: (index % 2 ? 1 : -1) * 2.44 * u,
    radial: Math.atan2(hole.y - y, hole.x - x),
    stretch: 1 + (MAX_STRETCH - 1) * tide,
    heat: smoothstep(0.02, 0.5, u),
    shift: smoothstep(0.55, 1, u),
    lens: smoothstep(0, 0.3, u),
    alpha: 1 - smoothstep(0.72, 1, u),
  };
}
