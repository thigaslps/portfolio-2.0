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

/** Abaixo disto (em telas de rolagem) os dois objetos cabem juntos e não há travessia. */
const MIN_TRANSIT = 0.25;

/**
 * Quanto da travessia entre dois objetos seguidos já foi feito (0 a 1). Começa quando
 * o de cima começa a sumir e termina quando o de baixo fica inteiro, pela mesma regra
 * da presença; no meio, anda junto com a rolagem. `null` quando os dois ficam inteiros
 * na tela ao mesmo tempo. `span` é a rolagem (px) da travessia inteira.
 */
export function slotTransit(from: Span, to: Span, viewportHeight: number): { value: number; span: number } | null {
  const fromHeight = Math.max(1, from.bottom - from.top);
  const toHeight = Math.max(1, to.bottom - to.top);
  // Quanto falta rolar (px) até o de cima começar a sumir e até o de baixo ficar inteiro.
  const leave = from.bottom - FULL_AT * Math.min(fromHeight, viewportHeight);
  const arrive = to.top - (viewportHeight - FULL_AT * Math.min(toHeight, viewportHeight));
  const span = arrive - leave;
  if (span < viewportHeight * MIN_TRANSIT) return null;
  return { value: clamp01(-leave / span), span };
}
