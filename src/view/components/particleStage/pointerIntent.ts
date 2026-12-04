/**
 * Diz se o mouse se mexeu de verdade há pouco. Quando o conteúdo rola por
 * baixo de um cursor parado, o navegador dispara `mouseenter` sem o usuário ter
 * apontado para nada; o hover só deve contar com movimento real.
 */

let lastX = Number.NaN;
let lastY = Number.NaN;
let lastMove = Number.NEGATIVE_INFINITY;
let listening = false;

function onMove(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  if (event.clientX === lastX && event.clientY === lastY) return;
  lastX = event.clientX;
  lastY = event.clientY;
  lastMove = performance.now();
}

/** Começa a acompanhar o mouse (idempotente). */
export function trackPointerIntent() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("pointermove", onMove, { passive: true });
}

export function pointerMovedRecently(withinMs = 160): boolean {
  return performance.now() - lastMove < withinMs;
}
