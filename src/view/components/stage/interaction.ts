/** Regras de interação com o palco, usadas pelo palco e pelo cursor. */

/** Onde segurar o clique brinca com o objeto da seção. */
export const PLAY_ZONE = "[data-stage-play]";
/** Elementos que têm clique próprio: neles o palco não reage. */
export const INTERACTIVE = "a, button, input, textarea, select, label, summary, [role='button'], [contenteditable]";
/** Quanto tempo o botão fica apertado até virar "segurar". */
export const HOLD_DELAY_MS = 220;
/** Parado este tempo (s), sem rolar nem mexer, o céu mostra as constelações. */
export const IDLE_SECONDS = 5;
/**
 * Céu em longa exposição: depois das constelações, mais este tempo parado (s) e a exposição
 * começa; ela leva `EXPOSURE_SECONDS` para chegar ao arco inteiro.
 */
export const EXPOSURE_DELAY = 10;
export const EXPOSURE_SECONDS = 25;
