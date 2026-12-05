"use client";

import { RefObject, useEffect } from "react";
import { stageController } from "./stageController";

/**
 * Entrega ao palco o print de `ref` (um `[data-gl-print]` com a imagem dentro).
 * Com mouse e sem movimento reduzido, o palco desenha a imagem no canvas, que
 * ondula com a rolagem e com o ponteiro; sem isso fica a imagem do DOM.
 */
export function useStagePrint(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return stageController.registerPrint(element);
  }, [ref]);
}
