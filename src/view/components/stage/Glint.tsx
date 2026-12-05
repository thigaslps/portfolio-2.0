"use client";

import { useEffect, useRef } from "react";
import { stageController } from "./stageController";

type GlintProps = {
  /**
   * Dentro da borda, para molduras com `overflow-hidden` (elas cortam o que passa da
   * borda). Sem isto o brilho fica em cima da borda e o reflexo se espalha por fora.
   */
  inside?: boolean;
};

/**
 * A luz dos objetos 3D batendo na borda do elemento pai, que precisa ser `relative`. O
 * palco move o brilho e o reflexo; sem palco fica tudo apagado.
 */
export default function Glint({ inside = false }: GlintProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return stageController.registerGlint(element);
  }, []);

  return (
    <span ref={ref} aria-hidden="true" data-glint={inside ? "inside" : "edge"} className="glint">
      <span className="glint-rim">
        <span data-glint-spot className="glint-spot" />
      </span>
      <span data-glint-halo className="glint-halo" />
    </span>
  );
}
