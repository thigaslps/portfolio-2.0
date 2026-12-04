"use client";

import { useEffect, useRef } from "react";
import { getScrollY, prefersReducedMotion } from "@/lib/gsap";
import type { Stage } from "./createStage";
import { stageController } from "./stageController";

/**
 * Canvas fixo atrás do conteúdo. O three.js só é baixado depois da primeira
 * pintura; sem WebGL o canvas fica vazio e o nome do hero continua no DOM.
 */
export default function ParticleStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let stage: Stage | null = null;
    const root = document.documentElement;

    const start = async () => {
      await document.fonts.ready;
      const { createStage } = await import("./createStage");
      const canvas = canvasRef.current;
      if (disposed || !canvas) return;

      stage = createStage(canvas, {
        reducedMotion: prefersReducedMotion(),
        getScrollY,
        getScenes: () => stageController.scenes(),
        getScene: (id) => stageController.scene(id),
        onReady: () => {
          root.dataset.stage = "ready";
        },
        onLost: () => {
          delete root.dataset.stage;
        },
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
