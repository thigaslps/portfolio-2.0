import type { Scene } from "./types";

/** O que o palco WebGL sabe fazer. As seções só falam com ele por aqui. */
export type StageApi = {
  /** O alvo de uma cena mudou; o palco só reage se ela for a cena na tela. */
  invalidate(id: string): void;
  /** A página vai rolar até um destino: as partículas vão direto para a cena dele. */
  jump(targetTop: number): void;
  setScatter(value: number): void;
  shockwave(clientX: number, clientY: number, strength?: number): void;
  party(on: boolean): void;
};

let api: StageApi | null = null;
const scenes = new Map<string, Scene>();
// Quem pediu festa e ainda não terminou (o easter egg e a cópia do e-mail podem se sobrepor).
let partyRequests = 0;

/**
 * Ponte entre as seções e o palco. As seções registram cenas (onde fica cada
 * forma) e o palco decide sozinho qual mostrar, pela posição da página. O
 * three.js carrega de forma assíncrona; sem WebGL, os pedidos não fazem nada.
 */
export const stageController = {
  registerScene(scene: Scene): () => void {
    scenes.set(scene.id, scene);
    return () => {
      if (scenes.get(scene.id) === scene) scenes.delete(scene.id);
    };
  },
  scenes(): Scene[] {
    return Array.from(scenes.values());
  },
  scene(id: string): Scene | undefined {
    return scenes.get(id);
  },
  invalidate(id: string) {
    api?.invalidate(id);
  },
  jump(targetTop: number) {
    api?.jump(targetTop);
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
    if (partyRequests > 0) next.party(true);
  },
  detach(previous: StageApi) {
    if (api === previous) api = null;
  },
};
