/**
 * Contas de quadros por segundo para escolher a versão da página no celular. Os intervalos são
 * os tempos entre dois `requestAnimationFrame` seguidos, em ms.
 */

/** Abaixo disto o celular vai para a versão leve: a página deve rodar perto de 60. */
export const MIN_FPS = 50;

/**
 * A medida rápida do teto: quantos intervalos, em quanto tempo no máximo (ms) e o mínimo para
 * ela valer (menos que isso é tarefa longa no meio, como a hidratação, não o teto da tela).
 */
export const CAP_MEASURE = { frames: 20, maxMs: 700, minFrames: 8 } as const;

/**
 * O teto de quadros que a tela entrega agora. Vale o quartil mais rápido dos intervalos: na
 * carga da página o processador fica ocupado e alguns quadros atrasam, mas nem o mais rápido
 * passa do teto (Modo de Pouca Energia, aparelho quente ou economia de bateria).
 *
 * Vai como texto para o script do `<head>` (`siteVersion.ts`): não pode usar nada de fora.
 */
export function capFps(intervals: number[]): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a - b);
  const quartile = sorted[Math.floor((sorted.length - 1) * 0.25)];
  return quartile > 0 ? 1000 / quartile : 0;
}

/**
 * O ritmo que a página sustenta: a média dos intervalos sem os 5% mais lentos (um travão
 * sozinho, de textura subindo para a GPU, não conta; vários, sim).
 */
export function sustainedFps(intervals: number[]): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a - b);
  const kept = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.95)));
  const mean = kept.reduce((sum, value) => sum + value, 0) / kept.length;
  return mean > 0 ? 1000 / mean : 0;
}
