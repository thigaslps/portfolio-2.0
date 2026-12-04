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
 * Onde a forma fica na tela. `hero` usa o retângulo do nome no DOM; `lowRight`
 * ocupa o canto de baixo, para não disputar espaço com prints no alto.
 */
export type Anchor = "hero" | "center" | "right" | "lowRight";

export type StageTarget = {
  shape: ShapeId;
  anchor: Anchor;
  /** 0 a 1: quanto as partículas aparecem (atrás de texto, menos). */
  opacity?: number;
};
