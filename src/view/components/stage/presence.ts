export type Span = { top: number; bottom: number };

/** Quanto de um espaço reservado está na tela e onde ele está em relação ao meio dela. */
export type SlotView = {
  /** 0 a 1: o objeto se monta conforme o espaço entra na tela. */
  presence: number;
  /** -1 entrando por baixo, 0 centrado, 1 saindo por cima. */
  progress: number;
};

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/** A parte visível que já conta como "inteiro na tela". */
const FULL_AT = 0.6;

export function slotPresence(rect: Span, viewportHeight: number): SlotView {
  const height = Math.max(1, rect.bottom - rect.top);
  const visible = Math.max(0, Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0));
  const fraction = visible / Math.min(height, viewportHeight);
  const t = clamp01(fraction / FULL_AT);

  const center = (rect.top + rect.bottom) / 2;
  const progress = (viewportHeight / 2 - center) / ((viewportHeight + height) / 2);

  return { presence: t * t * (3 - 2 * t), progress: Math.min(Math.max(progress, -1), 1) };
}
