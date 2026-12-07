import { litPoint, type LitPoint, type PageLight } from "./light";

type GlintState = {
  spot: HTMLElement;
  halo: HTMLElement;
  x: number;
  y: number;
  normal: number;
  strength: number;
  color: string;
  lit: boolean;
};

/** Abaixo disto a borda está apagada e sai da pintura. */
const DARK = 0.004;

/**
 * Acende a borda dos `[data-glint]` com a luz dos objetos 3D: um brilho anda pela borda
 * até o ponto mais perto da luz e um reflexo fraco se deita ao longo dela a partir dele. Só
 * `transform` e `opacity` mudam por quadro (e só quando mudam de fato); a cor só quando
 * a luz mais forte troca.
 */
export function createGlints() {
  const states = new WeakMap<HTMLElement, GlintState>();

  function stateFor(element: HTMLElement): GlintState | null {
    const known = states.get(element);
    if (known) return known;
    const spot = element.querySelector<HTMLElement>("[data-glint-spot]");
    const halo = element.querySelector<HTMLElement>("[data-glint-halo]");
    if (!spot || !halo) return null;
    const state = { spot, halo, x: 0, y: 0, normal: 0, strength: 0, color: "", lit: false };
    states.set(element, state);
    return state;
  }

  function paint(element: HTMLElement, state: GlintState, hit: LitPoint, color: string) {
    const lit = hit.strength >= DARK;
    if (lit !== state.lit) {
      state.lit = lit;
      element.toggleAttribute("data-lit", lit);
    }
    if (!lit) return;
    const moved =
      Math.abs(hit.x - state.x) > 0.3 || Math.abs(hit.y - state.y) > 0.3 || Math.abs(hit.normal - state.normal) > 0.01;
    const changed = Math.abs(hit.strength - state.strength) > 0.004;
    if (color !== state.color) {
      state.color = color;
      element.style.setProperty("--glint", color);
    }
    if (moved) {
      const move = `translate3d(${hit.x.toFixed(1)}px, ${hit.y.toFixed(1)}px, 0)`;
      state.spot.style.transform = move;
      // O reflexo é uma elipse deitada: o lado comprido acompanha a borda (perpendicular à normal).
      state.halo.style.transform = `${move} rotate(${(hit.normal + Math.PI / 2).toFixed(3)}rad)`;
      state.x = hit.x;
      state.y = hit.y;
      state.normal = hit.normal;
    }
    if (changed) {
      state.spot.style.opacity = Math.min(hit.strength, 1).toFixed(3);
      state.halo.style.opacity = Math.min(hit.strength * 0.6, 0.75).toFixed(3);
      state.strength = hit.strength;
    }
  }

  return {
    update(elements: HTMLElement[], lights: PageLight[], viewportHeight: number) {
      // Primeiro todas as medidas, depois todas as escritas: intercalar obriga o
      // navegador a recalcular a página a cada elemento. Mede o pai: apagado, o brilho
      // sai da pintura e não tem tamanho (a diferença de 1px da borda não aparece). O raio
      // dos cantos põe a luz na curva (numa pílula, o canto do retângulo fica no vazio).
      const boxes = elements.map((element) => {
        const parent = element.parentElement ?? element;
        const { left, top, right, bottom } = parent.getBoundingClientRect();
        const shown = bottom > 0 && top < viewportHeight && right > left;
        const radius = shown ? parseFloat(getComputedStyle(parent).borderTopLeftRadius) || 0 : 0;
        return { left, top, right, bottom, radius, shown };
      });

      elements.forEach((element, index) => {
        const state = stateFor(element);
        if (!state) return;
        const box = boxes[index];
        let hit: LitPoint = { x: 0, y: 0, normal: 0, strength: 0 };
        let color = state.color;
        if (box.shown) {
          for (const light of lights) {
            const candidate = litPoint(box, light);
            if (candidate.strength > hit.strength) {
              hit = candidate;
              color = light.color;
            }
          }
        }
        paint(element, state, hit, color);
      });
    },
  };
}
