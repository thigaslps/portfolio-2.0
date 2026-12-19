import type Lenis from "lenis";
import { useEffect, useRef } from "react";

/**
 * A rolagem da versão leve, decidida por `LiteScroll`. `smooth` diz se tudo o que a pessoa usa
 * para rolar é suavizado: no celular lento (toque nativo) ou com movimento reduzido, não; aí os
 * efeitos presos à rolagem não entram, porque andariam no ritmo baixo do aparelho.
 */
export type LiteScrollState = { lenis: Lenis | null; smooth: boolean };

let current: LiteScrollState | null = null;
const listeners = new Set<(state: LiteScrollState | null) => void>();

/** Só `LiteScroll` publica; `null` quando ela sai (no desenvolvimento, o React monta duas vezes). */
export function publishLiteScroll(state: LiteScrollState | null): void {
  current = state;
  for (const listener of [...listeners]) listener(state);
}

/** O Lenis ligado agora, se houver (o menu para e solta a rolagem por ele). */
export function liteLenis(): Lenis | null {
  return current?.lenis ?? null;
}

/**
 * Roda `effect` quando a rolagem é decidida (de novo, se ela for refeita) e desfaz o anterior.
 * No toque a decisão espera a medida de quadros (até 0,7 s).
 */
export function useLiteScroll(effect: (state: LiteScrollState) => (() => void) | void): void {
  const effectRef = useRef(effect);
  useEffect(() => {
    effectRef.current = effect;
  });

  useEffect(() => {
    let undo: (() => void) | void;
    const run = (state: LiteScrollState | null) => {
      undo?.();
      undo = state ? effectRef.current(state) : undefined;
    };
    listeners.add(run);
    if (current) run(current);
    return () => {
      listeners.delete(run);
      undo?.();
    };
  }, []);
}
