import type { SlotRect } from "./placement";

/** Big Crunch: o menor tamanho da página (e do palco) antes de virar ponto. */
const MIN_SCALE = 0.015;

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/** Escala da página e do palco no Big Crunch (0 = normal, 1 = um ponto). A mesma nos dois. */
export function crunchScale(crunch: number): number {
  return 1 - (1 - MIN_SCALE) * clamp01(crunch);
}

/**
 * Opacidade do DOM no Big Crunch: some antes de virar ponto. Na volta (`rising`) só
 * aparece com a página quase inteira; encolhida, ela mostraria o que fica fora da tela.
 */
export function crunchFade(crunch: number, rising = false): number {
  const [from, to] = rising ? [0.05, 0.3] : [0.4, 0.85];
  const t = clamp01((crunch - from) / (to - from));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Desfaz a escala do Big Crunch num retângulo medido no DOM (origem no centro da
 * tela): o palco desenha no tamanho normal e o pós-processamento encolhe tudo junto.
 */
export function unscaleRect(rect: SlotRect, viewport: { width: number; height: number }, scale: number): SlotRect {
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  return {
    left: cx + (rect.left - cx) / scale,
    right: cx + (rect.right - cx) / scale,
    top: cy + (rect.top - cy) / scale,
    bottom: cy + (rect.bottom - cy) / scale,
  };
}
