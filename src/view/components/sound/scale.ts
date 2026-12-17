/**
 * Pentatônica de ré maior (ré, mi, fá sustenido, lá, si; graus em semitons a partir do ré).
 * Sem semitom entre as notas: qualquer uma soa bem junto de qualquer outra, então os sons
 * do universo podem se sobrepor sem desafinar.
 */
const DEGREES = [0, 2, 4, 7, 9];
/** Ré 3 (Hz). */
const ROOT = 146.83;

/** A nota `step` da escala a partir do ré 3: 5 = ré 4, 10 = ré 5, -5 = ré 2. */
export function note(step: number): number {
  const octave = Math.floor(step / DEGREES.length);
  const degree = DEGREES[step - octave * DEGREES.length];
  return ROOT * 2 ** (octave + degree / 12);
}

/**
 * O próximo passo da melodia da rolagem: anda no sentido dela (às vezes pula uma nota, às
 * vezes volta uma) e rebate nas pontas da faixa `low`..`high`. `random` de 0 a 1.
 */
export function walk(step: number, direction: number, random: number, low: number, high: number): number {
  const sense = random < 0.2 ? -direction : direction;
  let next = step + sense * (random > 0.8 ? 2 : 1);
  if (next > high) next = 2 * high - next;
  if (next < low) next = 2 * low - next;
  return Math.min(high, Math.max(low, next));
}
