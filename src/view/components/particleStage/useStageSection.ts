"use client";

import { RefObject, useRef } from "react";
import { ScrollTrigger, useGSAP } from "@/lib/gsap";
import { stageController } from "./stageController";
import type { StageTarget } from "./types";

type StageSectionOptions = {
  start?: string;
  end?: string;
  /** Forma ao voltar para antes do gatilho (ex.: apagar a forma). */
  onLeaveBack?: () => StageTarget;
};

/**
 * Quando a seção ocupa o meio da tela, as partículas assumem a forma pedida.
 * `getTarget` é lido na hora, então a seção pode trocar a forma (ex.: projeto
 * em foco) sem recriar o gatilho.
 */
export function useStageSection(
  ref: RefObject<HTMLElement | null>,
  getTarget: () => StageTarget,
  { start = "top 55%", end = "bottom 45%", onLeaveBack }: StageSectionOptions = {},
) {
  const trigger = useRef<ScrollTrigger | null>(null);
  useGSAP(
    () => {
      if (!ref.current) return;
      trigger.current = ScrollTrigger.create({
        trigger: ref.current,
        start,
        end,
        onEnter: () => stageController.go(getTarget()),
        onEnterBack: () => stageController.go(getTarget()),
        onLeaveBack: onLeaveBack ? () => stageController.go(onLeaveBack()) : undefined,
      });
    },
    { scope: ref },
  );
  return trigger;
}
