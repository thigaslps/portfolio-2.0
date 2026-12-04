export type ProjectShapeId = "chegowia" | "spellchecker" | "apiTask" | "taskManager";

export type ShapeId =
  | "name"
  | "field"
  | "interface"
  | "api"
  | "database"
  | "deploy"
  | "contact"
  | ProjectShapeId;

/**
 * Como a forma ocupa a tela. `slot`: centrada no espaço vazio reservado para
 * ela; `element`: em cima do próprio elemento (o nome do hero, letra por letra).
 */
export type Fit = "slot" | "element";

/** O que uma cena pede ao palco. */
export type SceneTarget = {
  shape: ShapeId;
  /** O espaço vazio (ou o elemento) onde a forma fica. Escondido = sem forma. */
  slot: HTMLElement | null;
  fit?: Fit;
  /** 0 a 1: brilho geral da forma. */
  opacity?: number;
  /** Tamanho máximo, em fração da altura da tela. */
  maxFrac?: number;
};

/** Onde a cena está (num salto, onde vai estar): o topo da área dela na tela, em px. */
export type SceneView = { top: number };

/** Uma seção que comanda as partículas enquanto cruza o meio da tela. */
export type Scene = {
  id: string;
  /** A área em que a cena vale. */
  element: HTMLElement;
  getTarget: (view: SceneView) => SceneTarget;
};
