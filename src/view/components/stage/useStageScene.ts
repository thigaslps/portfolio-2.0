"use client";

import { RefObject, useEffect, useRef } from "react";
import { stageController } from "./stageController";
import type { SceneTarget } from "./types";

/**
 * Registra uma cena do palco: o objeto de `getTarget` ocupa o espaço reservado
 * dela e se monta conforme esse espaço entra na tela. A função é lida a cada
 * quadro, então valores que mudam com a rolagem (`param`) podem vir dela.
 */
export function useStageScene(id: string, ref: RefObject<HTMLElement | null>, getTarget: () => SceneTarget) {
  const latest = useRef(getTarget);
  useEffect(() => {
    latest.current = getTarget;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Marca no DOM a área de cada cena (ajuda a depurar e a testar).
    element.dataset.stageScene = id;
    const unregister = stageController.registerScene({ id, element, getTarget: () => latest.current() });
    return () => {
      unregister();
      delete element.dataset.stageScene;
    };
  }, [id, ref]);
}

/** O primeiro espaço que está de fato no layout (um para celular, outro para desktop). */
export function visibleSlot(...slots: (HTMLElement | null)[]): HTMLElement | null {
  return slots.find((slot) => slot !== null && slot.offsetWidth > 0 && slot.offsetHeight > 0) ?? null;
}
