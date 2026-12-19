"use client";

import { useEffect } from "react";
import { MIN_FPS, sustainedFps } from "@/lib/frameRate";
import { isWatched, switchVersion, whenGateOpen } from "@/lib/siteVersion";
import { stageController } from "@/view/components/stage/stageController";

/** Cada medida cobre este tempo de página rodando (ms). */
const WINDOW_MS = 2000;
/** Depois do primeiro quadro do palco (shaders compilando) e ao voltar para a aba. */
const WARMUP_MS = 800;

/**
 * No celular que passou na medida do `<head>`, vigia o palco rodando: abaixo de `MIN_FPS`
 * logo na primeira medida (a pessoa acabou de chegar) ou em duas seguidas depois (o aparelho
 * esquentou), troca para a versão leve na mesma seção. Fora disso não faz nada.
 */
export default function FrameGuard() {
  useEffect(() => {
    let frame = 0;
    let warmup = 0;
    let last = 0;
    let start = 0;
    let intervals: number[] = [];
    let measured = 0;
    let failures = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (last) intervals.push(now - last);
      else start = now;
      last = now;
      if (now - start < WINDOW_MS) return;

      const fps = sustainedFps(intervals);
      intervals = [];
      start = now;
      measured += 1;
      failures = fps < MIN_FPS ? failures + 1 : 0;
      if (failures >= (measured === 1 ? 1 : 2)) {
        stop();
        switchVersion("leve", "fps");
      }
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(warmup);
      frame = 0;
      last = 0;
      intervals = [];
    };

    const begin = () => {
      stop();
      if (document.hidden) return;
      warmup = window.setTimeout(() => {
        frame = requestAnimationFrame(tick);
      }, WARMUP_MS);
    };

    // Aba escondida não desenha: a medida recomeça (com aquecimento) quando ela volta.
    let ready = false;
    const onVisibility = () => {
      if (!ready) return;
      if (document.hidden) stop();
      else begin();
    };

    let gone = false;
    let stopWaiting = () => {};
    // A hidratação pode vir antes do fim da medida do <head>: só ela diz se há o que vigiar.
    whenGateOpen().then(() => {
      if (gone || !isWatched()) return;
      document.addEventListener("visibilitychange", onVisibility);
      // Sem prazo: em rede lenta o palco pode levar muitos segundos, e nesses celulares ele não
      // baixa a qualidade sozinho (`adaptive: false`). Sem WebGL ele nunca fica pronto, e nada roda.
      stopWaiting = stageController.whenReady(() => {
        ready = true;
        begin();
      });
    });

    return () => {
      gone = true;
      stop();
      stopWaiting();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
