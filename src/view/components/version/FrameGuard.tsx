"use client";

import { useEffect } from "react";
import { GUARD_START, MIN_FPS, guardStep, sustainedFps } from "@/lib/frameRate";
import { isPhone, isWatched, switchVersion, whenGateOpen } from "@/lib/siteVersion";
import { stageController } from "@/view/components/stage/stageController";

/** Cada medida cobre este tempo de página rodando (ms). */
const WINDOW_MS = 2000;
/** Abaixo da metade do mínimo por este tempo (ms), a medida não espera a janela inteira. */
const HOPELESS_MS = 1000;
/** Depois do primeiro quadro do palco (shaders compilando), ao voltar para a aba e depois de descer a qualidade. */
const WARMUP_MS = 800;

/**
 * Vigia o palco rodando em qualquer aparelho que passou na medida do `<head>` (`guardStep`):
 * abaixo de `MIN_FPS`, o computador e o tablet descem um degrau de qualidade uma vez; o celular,
 * ou quem já desceu, troca para a versão leve na mesma seção. O último ritmo medido fica em
 * `data-gate-fps` no `<html>`. Quem escolheu a 3D não é vigiado.
 */
export default function FrameGuard() {
  useEffect(() => {
    let frame = 0;
    let warmup = 0;
    let last = 0;
    let start = 0;
    let intervals: number[] = [];
    let state = GUARD_START;
    const canLower = !isPhone();

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (last) intervals.push(now - last);
      else start = now;
      last = now;
      const elapsed = now - start;
      const hopeless = elapsed >= HOPELESS_MS && (intervals.length * 1000) / elapsed < MIN_FPS / 2;
      if (elapsed < WINDOW_MS && !hopeless) return;

      const fps = sustainedFps(intervals);
      document.documentElement.dataset.gateFps = String(Math.round(fps));
      intervals = [];
      start = now;
      const step = guardStep(state, fps, canLower);
      state = step.state;
      if (step.action === "keep") return;
      // Palco que não desce mais (qualidade forçada ou já no degrau de baixo) vai para a leve.
      if (step.action === "lower" && stageController.stepDownQuality()) {
        begin();
        return;
      }
      stop();
      switchVersion("leve", "fps");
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
      // Sem prazo: em rede lenta o palco pode levar muitos segundos, e vigiado ele não baixa a
      // qualidade sozinho (`adaptive: false`). Sem WebGL ele nunca fica pronto, e nada roda.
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
