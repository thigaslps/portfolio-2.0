"use client";

import { RefObject, useEffect, useRef } from "react";
import { stageController } from "./stageController";
import type { SceneTarget, SceneView } from "./types";

/**
 * Registra uma cena do palco: enquanto `ref` cruza o meio da tela, as
 * partículas mostram o alvo de `getTarget`. A função é lida na hora e recebe
 * onde a cena está (ou vai estar, num salto); se o alvo mudar por outro motivo
 * (projeto em foco, camada da stack), avise com `stageController.invalidate(id)`.
 */
export function useStageScene(
  id: string,
  ref: RefObject<HTMLElement | null>,
  getTarget: (view: SceneView) => SceneTarget,
) {
  const latest = useRef(getTarget);
  useEffect(() => {
    latest.current = getTarget;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Marca no DOM qual área comanda cada cena (ajuda a depurar e a testar).
    element.dataset.stageScene = id;
    const unregister = stageController.registerScene({ id, element, getTarget: (view) => latest.current(view) });
    return () => {
      unregister();
      delete element.dataset.stageScene;
    };
  }, [id, ref]);
}
