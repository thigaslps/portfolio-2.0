import { getScrollY, gsap } from "@/lib/gsap";
import { stageController } from "@/view/components/stage/stageController";
import { createSoundEngine, type SoundEngine } from "./soundEngine";

/** Mais que isso num quadro não é rolagem: é um salto (o Big Crunch volta ao topo de uma vez). */
const JUMP_SPEED = 40_000;

let engine: SoundEngine | null = null;
let enabled = false;
let stopListening: (() => void) | null = null;
const listeners = new Set<() => void>();

/** Liga o som aos efeitos do palco, à rolagem e à aba. Devolve como desligar. */
function listen(sound: SoundEngine): () => void {
  const stopEffects = stageController.onEffect((effect) => sound.play(effect));
  // A camada da rolagem segue a velocidade dela.
  let last = getScrollY();
  const onTick = (_time: number, deltaMs: number) => {
    const y = getScrollY();
    const velocity = ((y - last) / Math.max(deltaMs, 1)) * 1000;
    sound.update(Math.abs(velocity) > JUMP_SPEED ? 0 : velocity);
    last = y;
  };
  gsap.ticker.add(onTick);
  // Aba escondida: sem som.
  const onVisibility = () => sound.setEnabled(!document.hidden);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    stopEffects();
    gsap.ticker.remove(onTick);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/**
 * O som do universo, um só para a página (o botão aparece no header e no menu do celular).
 * Começa desligado a cada visita; o `AudioContext` nasce no primeiro clique que liga, porque
 * os navegadores só deixam tocar depois de um gesto.
 */
export const soundStore = {
  enabled(): boolean {
    return enabled;
  },
  /** O navegador tem o WebAudio que o motor usa (Safari antes do 14.1 não: o botão nem aparece). */
  supported(): boolean {
    return typeof AudioContext !== "undefined" && "createStereoPanner" in AudioContext.prototype;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  toggle() {
    const next = !enabled;
    try {
      engine ??= createSoundEngine();
      engine.setEnabled(next);
    } catch (error) {
      // Sem áudio (contexto recusado): o botão continua desligado.
      console.warn("[som] áudio indisponível", error);
      return;
    }
    enabled = next;
    stopListening?.();
    stopListening = enabled ? listen(engine) : null;
    for (const listener of listeners) listener();
  },
};
