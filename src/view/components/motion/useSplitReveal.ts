"use client";

import { RefObject } from "react";
import { SplitText, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/**
 * Títulos marcados com `data-split` sobem linha por linha, por trás de uma
 * máscara, quando entram na tela. Uma vez só; com movimento reduzido, nada.
 */
export function useSplitReveal(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const targets = gsap.utils.toArray<HTMLElement>("[data-split]", scope.current);
      if (prefersReducedMotion()) {
        gsap.set(targets, { autoAlpha: 1 });
        return;
      }

      targets.forEach((target) => {
        SplitText.create(target, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit(self) {
            gsap.set(target, { autoAlpha: 1 });
            return gsap.from(self.lines, {
              yPercent: 105,
              duration: 1.1,
              stagger: 0.08,
              scrollTrigger: { trigger: target, start: "top 85%", once: true },
            });
          },
        });
      });
    },
    { scope },
  );
}
