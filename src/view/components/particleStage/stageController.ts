import type { StageTarget } from "./types";

/** O que o palco WebGL sabe fazer. As seções só falam com ele por aqui. */
export type StageApi = {
  go(target: StageTarget, duration?: number): void;
  setScatter(value: number): void;
  shockwave(clientX: number, clientY: number, strength?: number): void;
  party(on: boolean): void;
};

let api: StageApi | null = null;
let pending: { target: StageTarget; duration?: number } | null = null;
// Quem pediu festa e ainda não terminou (o easter egg e a cópia do e-mail podem se sobrepor).
let partyRequests = 0;

/**
 * Ponte entre as seções e o palco. O palco carrega o three.js de forma
 * assíncrona; um pedido feito antes disso fica guardado e é aplicado quando ele
 * monta. Sem WebGL, os pedidos simplesmente não fazem nada.
 */
export const stageController = {
  go(target: StageTarget, duration?: number) {
    if (api) api.go(target, duration);
    else pending = { target, duration };
  },
  setScatter(value: number) {
    api?.setScatter(value);
  },
  shockwave(clientX: number, clientY: number, strength?: number) {
    api?.shockwave(clientX, clientY, strength);
  },
  /** Liga o modo festa por `ms` milissegundos, somando com outros pedidos em curso. */
  celebrate(ms: number) {
    partyRequests += 1;
    if (partyRequests === 1) api?.party(true);
    window.setTimeout(() => {
      partyRequests = Math.max(0, partyRequests - 1);
      if (partyRequests === 0) api?.party(false);
    }, ms);
  },
  attach(next: StageApi) {
    api = next;
    if (pending) {
      next.go(pending.target, pending.duration);
      pending = null;
    }
  },
  detach(previous: StageApi) {
    if (api === previous) api = null;
  },
};
