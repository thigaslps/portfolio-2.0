/** O que a Navigation Timing diz da chegada da página (os campos que importam aqui). */
export type NavigationEntry = {
  responseEnd: number;
  /** Página pré-carregada: quando ela foi aberta de fato. */
  activationStart?: number;
  transferSize: number;
  encodedBodySize: number;
  deliveryType?: string;
};

export type Arrival = {
  /** Do começo da navegação até o último byte do HTML (ms). */
  ms: number;
  /** Veio do cache do navegador, sem passar pela rede. */
  cached: boolean;
};

/** Quanto a página levou para chegar, medido pelo navegador; `null` sem medida que valha. */
export function arrivalOf(entry: NavigationEntry | undefined): Arrival | null {
  if (!entry) return null;
  const ms = entry.responseEnd - (entry.activationStart ?? 0);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const cached = entry.deliveryType === "cache" || (entry.transferSize === 0 && entry.encodedBodySize > 0);
  return { ms, cached };
}

const seconds = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "420 ms" abaixo de 1 s; "1,3 s" acima. */
export function formatArrival(ms: number): string {
  return ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${seconds.format(ms / 1000)} s`;
}
