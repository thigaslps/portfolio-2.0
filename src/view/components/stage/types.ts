export type ProjectShapeId = "chegowia" | "spellchecker" | "apiTask" | "taskManager";

/** Os objetos 3D do palco, um por cena. */
export type StationId = "blackHole" | "stack" | "galaxy" | "planet" | "pulsar" | ProjectShapeId;

/** O que uma cena pede ao palco, lido a cada quadro. */
export type SceneTarget = {
  station: StationId;
  /** O espaço vazio reservado para o objeto. Escondido ou pequeno demais = sem objeto. */
  slot: HTMLElement | null;
  /** Valor próprio da seção (ex.: posição da camada na stack, avanço da linha do tempo). */
  param?: number;
  /** Tamanho máximo, em fração da altura da tela. */
  maxFrac?: number;
};

/** Uma seção com um objeto 3D. */
export type Scene = {
  id: string;
  /** A seção inteira: é nela que segurar o clique brinca com o objeto. */
  element: HTMLElement;
  getTarget: () => SceneTarget;
};
