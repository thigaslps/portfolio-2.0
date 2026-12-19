"use client";

import { useEffect, useRef } from "react";
import { getScrollY, prefersReducedMotion } from "@/lib/gsap";
import { isWatched, whenGateOpen } from "@/lib/siteVersion";
import type { Stage as StageInstance } from "./createStage";
import { stageController } from "./stageController";

/**
 * Canvas fixo atrás do conteúdo, com o céu e os objetos 3D de cada seção. O
 * three.js só é baixado depois da primeira pintura; sem WebGL fica o fundo do CSS.
 */
export default function Stage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let stage: StageInstance | null = null;
    const root = document.documentElement;

    const start = async () => {
      // No celular, só depois da medida de quadros do <head> (que pode mandar para a leve).
      await whenGateOpen();
      await document.fonts.ready;
      const { createStage } = await import("./createStage");
      const canvas = canvasRef.current;
      if (disposed || !canvas) return;

      stage = createStage(canvas, {
        reducedMotion: prefersReducedMotion(),
        // Celular vigiado: abaixo de 60 vai para a versão leve em vez de borrar a imagem.
        adaptive: !isWatched(),
        getScrollY,
        getScenes: () => stageController.scenes(),
        getPrints: () => stageController.prints(),
        getGlints: () => stageController.glints(),
        getName: () => stageController.name(),
        intro: stageController.intro,
        crunch: stageController.crunch,
        onReady: () => {
          root.dataset.stage = "ready";
          stageController.markReady();
        },
        onLost: () => {
          delete root.dataset.stage;
          stageController.markLost();
        },
        onEffect: (effect) => stageController.emit(effect),
      });

      if (stage) stageController.attach(stage);
    };

    start().catch((error) => {
      console.error("[stage] não foi possível iniciar o WebGL", error);
    });

    return () => {
      disposed = true;
      if (stage) {
        stageController.detach(stage);
        stage.dispose();
      }
      delete root.dataset.stage;
      stageController.markLost();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
