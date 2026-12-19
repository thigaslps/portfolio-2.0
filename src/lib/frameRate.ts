/**
 * Contas de quadros por segundo para escolher a versão da página. Os intervalos são os tempos
 * entre dois `requestAnimationFrame` seguidos, em ms.
 */

/** Abaixo disto o aparelho vai para a versão leve: a página deve rodar perto de 60. */
export const MIN_FPS = 50;

/**
 * Teto de tela abaixo do qual o aparelho vai para a leve antes de pintar: pega os 30 do Modo de
 * Pouca Energia e os 24 do aparelho quente. Telas de 48 e 50 Hz (painel de notebook na bateria,
 * TV) passam: é o teto delas, não travamento.
 */
export const MIN_CAP = 45;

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
  // Relógio arredondado (Firefox com resistFingerprinting, Tor) dá intervalos de 0 ms: aí só o
  // tempo todo dividido pelos quadros diz o ritmo. Sem tempo nenhum, não dá para medir.
  if (intervals.some((value) => value <= 0)) {
    const total = intervals.reduce((sum, value) => sum + value, 0);
    return total > 0 ? (1000 * intervals.length) / total : Infinity;
  }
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

/** Com menos intervalos que isto, um travão sozinho pesa demais na média: vale a mediana. */
const FEW_INTERVALS = 20;

/**
 * O ritmo de uma janela do vigia. Com poucos quadros (o começo da janela, ou um aparelho muito
 * lento) vale a mediana: uma pausa sozinha, de shader compilando ou de coleta de lixo, não reprova.
 */
export function windowFps(intervals: number[]): number {
  if (intervals.length >= FEW_INTERVALS) return sustainedFps(intervals);
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = sorted[Math.floor((sorted.length - 1) / 2)];
  return median > 0 ? 1000 / median : Infinity;
}

/**
 * A marca que a 3D precisa sustentar: `MIN_FPS`, ou um pouco abaixo do teto de uma tela de 48 ou
 * 50 Hz, que roda a página inteira no teto dela (`cap` é o medido antes de pintar).
 */
export function guardBar(cap: number | null): number {
  return cap ? Math.min(MIN_FPS, cap * 0.95) : MIN_FPS;
}

/** O que o vigia da 3D já viu: janelas medidas, lentas seguidas e se já desceu a qualidade. */
export type GuardState = { measured: number; failures: number; lowered: boolean };

export type GuardAction = "keep" | "lower" | "leave";

export const GUARD_START: GuardState = { measured: 0, failures: 0, lowered: false };

/** Abaixo desta fração do mínimo, um degrau de qualidade não salva: vai direto para a leve. */
const LOWER_FLOOR = 0.8;

/**
 * A decisão depois de cada janela medida com a 3D rodando: lenta logo na primeira (a pessoa
 * acabou de chegar) ou em duas seguidas depois (o aparelho esquentou) é reprovada. Reprovada
 * perto do mínimo, a 3D desce um degrau de qualidade uma vez, se puder (`canLower`), e a medida
 * recomeça; senão, vai para a leve.
 */
export function guardStep(
  state: GuardState,
  fps: number,
  canLower: boolean,
  bar = MIN_FPS,
): { state: GuardState; action: GuardAction } {
  const measured = state.measured + 1;
  const failures = fps < bar ? state.failures + 1 : 0;
  if (failures < (measured === 1 ? 1 : 2)) return { state: { ...state, measured, failures }, action: "keep" };
  if (canLower && !state.lowered && fps >= bar * LOWER_FLOOR) {
    return { state: { measured: 0, failures: 0, lowered: true }, action: "lower" };
  }
  return { state: { ...state, measured, failures }, action: "leave" };
}
