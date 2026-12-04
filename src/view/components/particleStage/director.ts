/**
 * Diretor do palco: decide qual cena as partículas mostram a partir de onde a
 * página está, e não de uma sequência de eventos de rolagem.
 *
 * A cena ativa é a que cruza a linha de foco (o meio da tela). Uma troca só é
 * aplicada depois que a nova cena fica um instante parada na linha, então uma
 * rolagem rápida não dispara as cenas atravessadas. Saltos anunciados (menu,
 * voltar ao topo) vão direto para a cena de destino e ignoram o caminho até a
 * página parar.
 */

export type SceneBox = { id: string; top: number; bottom: number };

function pickBox(boxes: readonly SceneBox[], focusY: number): SceneBox | null {
  let best: SceneBox | null = null;
  for (const box of boxes) {
    if (box.top > focusY || box.bottom <= focusY) continue;
    if (!best || box.bottom - box.top < best.bottom - best.top) best = box;
  }
  return best;
}

/** A cena que contém a linha de foco; se houver aninhadas, vence a menor. */
export function pickActiveScene(boxes: readonly SceneBox[], focusY: number): string | null {
  return pickBox(boxes, focusY)?.id ?? null;
}

type DirectorOptions<T> = {
  measure: () => SceneBox[];
  focusY: () => number;
  /**
   * Alvo de uma cena (`null`: nenhuma cena, só o céu). `top` é onde o topo da
   * cena está na tela (num salto, onde vai estar quando a página chegar).
   */
  resolve: (id: string | null, top: number | null) => T;
  keyOf: (target: T) => string;
  apply: (target: T) => void;
  /** Quanto tempo uma nova cena precisa ficar na linha de foco para valer. */
  settleMs: number;
  /** Limite de um salto: se a página não parar antes disso, o diretor volta ao normal. */
  holdMs?: number;
};

export type Director = {
  evaluate(now: number): void;
  /** O alvo de uma cena mudou (ex.: projeto em foco); só vale se ela estiver ativa. */
  invalidate(id: string): void;
  /** Reavalia o alvo da cena ativa (ex.: depois de redimensionar a tela). */
  refresh(): void;
  /** A página vai rolar até `targetTop` (posição atual do topo do destino na tela). */
  jump(targetTop: number, now: number): void;
  activeId(): string | null;
};

const NO_CANDIDATE = Symbol("nenhuma");

export function createDirector<T>(options: DirectorOptions<T>): Director {
  const holdMs = options.holdMs ?? 2500;
  let started = false;
  let appliedId: string | null = null;
  let appliedKey: string | null = null;
  let candidate: string | null | typeof NO_CANDIDATE = NO_CANDIDATE;
  let candidateSince = 0;
  // Durante um salto: até quando esperar e desde quando a página está parada.
  let hold: { until: number; signature: string; stillSince: number } | null = null;

  function topOf(id: string): number | null {
    return options.measure().find((box) => box.id === id)?.top ?? null;
  }

  function commit(id: string | null, top: number | null) {
    const target = options.resolve(id, top);
    const key = options.keyOf(target);
    appliedId = id;
    candidate = NO_CANDIDATE;
    if (key === appliedKey) return;
    appliedKey = key;
    options.apply(target);
  }

  return {
    evaluate(now) {
      const boxes = options.measure();
      const box = pickBox(boxes, options.focusY());
      const id = box?.id ?? null;
      const top = box?.top ?? null;
      if (!started) {
        started = true;
        commit(id, top);
        return;
      }

      if (hold) {
        // Chegar não é entrar na cena de destino (numa seção alta a página ainda
        // rola por dentro dela): é a página parar de se mexer.
        const signature = boxes.map((b) => `${b.id}:${Math.round(b.top)}`).join("|");
        if (signature !== hold.signature) {
          hold.signature = signature;
          hold.stillSince = now;
        }
        if (now - hold.stillSince < options.settleMs && now < hold.until) return;
        hold = null;
        // Confere o alvo no ponto real (ele pode ter mudado na viagem).
        commit(id, top);
        return;
      }

      if (id === appliedId) {
        candidate = NO_CANDIDATE;
        return;
      }
      if (id !== candidate) {
        candidate = id;
        candidateSince = now;
      }
      if (now - candidateSince >= options.settleMs) commit(id, top);
    },

    invalidate(id) {
      // Num salto, a troca espera a chegada (ver `evaluate`).
      if (!started || hold || id !== appliedId) return;
      commit(id, topOf(id));
    },

    refresh() {
      if (started) commit(appliedId, appliedId ? topOf(appliedId) : null);
    },

    jump(targetTop, now) {
      const shifted = options.measure().map((box) => ({
        id: box.id,
        top: box.top - targetTop,
        bottom: box.bottom - targetTop,
      }));
      const box = pickBox(shifted, options.focusY());
      started = true;
      hold = { until: now + holdMs, signature: "", stillSince: now };
      commit(box?.id ?? null, box?.top ?? null);
    },

    activeId: () => appliedId,
  };
}
