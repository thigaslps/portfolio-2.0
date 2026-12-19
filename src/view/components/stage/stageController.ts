import { prefersReducedMotion } from "@/lib/gsap";
import type { NameTarget, Scene } from "./types";

/** O que o palco WebGL sabe fazer. As seções só falam com ele por aqui. */
export type StageApi = {
  /** Ondulação do espaço-tempo a partir de um ponto da tela. */
  ripple(clientX: number, clientY: number, strength?: number): void;
  /** Efeito especial do objeto de uma cena (ex.: supernova do contato). */
  burst(sceneId: string, strength?: number): void;
  /** Salto pelo menu: estrelas em riscos e desfoque radial. 1 = descendo, -1 = subindo. */
  warp(direction: number): void;
  party(on: boolean): void;
  /** Um degrau de qualidade abaixo, só enquanto o visual fica o mesmo. Devolve se desceu. */
  stepDownQuality(): boolean;
};

/** O que acabou de acontecer no palco (quem escuta é o som, quando ligado). */
export type StageEffect =
  | { type: "ripple"; strength: number }
  /** Segurar virou buraco negro: carregando. */
  | { type: "charge" }
  /** Soltou o buraco negro, ou a supernova do contato. */
  | { type: "release"; strength: number }
  | { type: "cancel" }
  | { type: "warp"; direction: number }
  /** A festa começou (só quando começa: o palco recriado no meio dela não repete). */
  | { type: "party" }
  /** Big Crunch: tudo começa a cair num ponto, por `seconds`. */
  | { type: "crunch"; seconds: number }
  /** Big Crunch: o universo renasce. */
  | { type: "bang" };

let api: StageApi | null = null;
let ready = false;
const readyListeners = new Set<() => void>();
const rebirthListeners = new Set<() => void>();
const effectListeners = new Set<(effect: StageEffect) => void>();
const scenes = new Map<string, Scene>();
const prints = new Set<HTMLElement>();
const glints = new Set<HTMLElement>();
let fallingName: NameTarget | null = null;
// Quem pediu festa e ainda não terminou (o easter egg e a cópia do e-mail podem se sobrepor).
let partyRequests = 0;
// A festa em curso já tocou o som dela (o palco recriado no meio não repete).
let partyHeard = false;

/** Som da festa, uma vez por festa e só quando ela acontece no palco. */
function announceParty() {
  if (partyHeard || prefersReducedMotion()) return;
  partyHeard = true;
  stageController.emit({ type: "party" });
}

/**
 * Ponte entre as seções e o palco. As seções registram cenas (qual objeto e
 * onde ele fica) e o palco desenha cada uma conforme a posição da página. O
 * three.js carrega de forma assíncrona; sem WebGL, os pedidos não fazem nada.
 */
export const stageController = {
  /** Abertura da página: 0 = ponto de luz, 1 = buraco negro formado. O hero anima. */
  intro: { value: 1 },
  /**
   * Big Crunch do "Voltar ao topo": `value` 0 a 1 (1 = tudo num ponto) e `bang`, o
   * clarão do renascimento. Quem anima é `bigCrunch`; o palco só lê.
   */
  crunch: { value: 0, bang: 0 },
  isReady(): boolean {
    return ready;
  },
  /** O universo renasceu no topo: o hero toca a abertura de novo. */
  onRebirth(listener: () => void): () => void {
    rebirthListeners.add(listener);
    return () => rebirthListeners.delete(listener);
  },
  rebirth() {
    for (const listener of rebirthListeners) listener();
  },
  onEffect(listener: (effect: StageEffect) => void): () => void {
    effectListeners.add(listener);
    return () => effectListeners.delete(listener);
  },
  emit(effect: StageEffect) {
    // Quem escuta (o som) não pode interromper o efeito que o palco está fazendo.
    for (const listener of effectListeners) {
      try {
        listener(effect);
      } catch (error) {
        console.warn("[stage] erro em quem escuta os efeitos", error);
      }
    }
  },
  /** Chama `callback` quando o palco desenhar o primeiro quadro (ou já, se desenhou). */
  whenReady(callback: () => void): () => void {
    if (ready) {
      callback();
      return () => {};
    }
    readyListeners.add(callback);
    return () => readyListeners.delete(callback);
  },
  markReady() {
    ready = true;
    for (const listener of readyListeners) listener();
    readyListeners.clear();
  },
  markLost() {
    ready = false;
  },
  registerScene(scene: Scene): () => void {
    scenes.set(scene.id, scene);
    return () => {
      if (scenes.get(scene.id) === scene) scenes.delete(scene.id);
    };
  },
  scenes(): Scene[] {
    return Array.from(scenes.values());
  },
  /** Print de projeto que o palco desenha no lugar da imagem (`[data-gl-print]`). */
  registerPrint(element: HTMLElement): () => void {
    prints.add(element);
    return () => {
      prints.delete(element);
    };
  },
  prints(): HTMLElement[] {
    return Array.from(prints);
  },
  /** Borda que a luz dos objetos 3D acende (`<Glint />`). */
  registerGlint(element: HTMLElement): () => void {
    glints.add(element);
    return () => {
      glints.delete(element);
    };
  },
  glints(): HTMLElement[] {
    return Array.from(glints);
  },
  /** O nome do hero: o palco desenha as letras caindo no buraco negro. */
  registerName(target: NameTarget): () => void {
    fallingName = target;
    return () => {
      if (fallingName === target) fallingName = null;
    };
  },
  name(): NameTarget | null {
    return fallingName;
  },
  ripple(clientX: number, clientY: number, strength?: number) {
    api?.ripple(clientX, clientY, strength);
  },
  burst(sceneId: string, strength?: number) {
    api?.burst(sceneId, strength);
  },
  warp(direction: number) {
    api?.warp(direction);
  },
  /** Liga o modo festa por `ms` milissegundos, somando com outros pedidos em curso. */
  celebrate(ms: number) {
    partyRequests += 1;
    if (partyRequests === 1 && api) {
      api.party(true);
      announceParty();
    }
    window.setTimeout(() => {
      partyRequests = Math.max(0, partyRequests - 1);
      if (partyRequests > 0) return;
      api?.party(false);
      partyHeard = false;
    }, ms);
  },
  /** O vigia de quadros pede antes de trocar para a leve (ver `FrameGuard`). */
  stepDownQuality(): boolean {
    return api?.stepDownQuality() ?? false;
  },
  attach(next: StageApi) {
    api = next;
    if (partyRequests === 0) return;
    next.party(true);
    // A festa pedida antes de o palco chegar toca agora.
    announceParty();
  },
  detach(previous: StageApi) {
    if (api === previous) api = null;
  },
};
