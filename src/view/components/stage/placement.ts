/** Retângulo na tela, em px CSS (origem no canto de cima à esquerda). */
export type SlotRect = { top: number; bottom: number; left: number; right: number };

export type Placement = { cx: number; cy: number; size: number };

const MIN_SLOT = 48;

/**
 * Onde desenhar uma forma dentro do espaço vazio reservado para ela. A forma é
 * do tamanho do menor lado do espaço (no máximo `maxFrac` da altura da tela) e
 * prefere o meio da tela: num espaço alto ela fica parada enquanto o espaço
 * cobre a tela e acompanha a borda quando ele entra ou sai.
 */
export function placeInSlot(
  rect: SlotRect,
  viewport: { width: number; height: number },
  maxFrac = 0.62,
): Placement | null {
  const width = rect.right - rect.left;
  const height = rect.bottom - rect.top;
  if (width < MIN_SLOT || height < MIN_SLOT) return null;

  const size = Math.min(width, height, viewport.height * maxFrac);
  const half = size / 2;
  const cy = Math.min(Math.max(viewport.height / 2, rect.top + half), rect.bottom - half);
  return { cx: (rect.left + rect.right) / 2, cy, size };
}
