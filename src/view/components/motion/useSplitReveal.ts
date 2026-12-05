"use client";

import { RefObject } from "react";
import { SplitText, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/**
 * Títulos marcados com `data-split` entram letra por letra quando chegam na
 * tela: cada uma sobe de trás da máscara da linha girando em 3D, como uma placa
 * que vira. Uma vez só; com movimento reduzido, nada.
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
          type: "lines, words, chars",
          mask: "lines",
          // A máscara ganha a classe `split-line-mask` (folga para g, j, p e y em globals.scss).
          linesClass: "split-line",
          autoSplit: true,
          onSplit(self) {
            gsap.set(target, { autoAlpha: 1 });
            return gsap.from(self.chars, {
              yPercent: 125,
              rotateX: -95,
              transformPerspective: 700,
              transformOrigin: "50% 100% -0.2em",
              duration: 1.15,
              ease: "expo.out",
              stagger: { each: 0.028, from: "start" },
              scrollTrigger: { trigger: target, start: "top 85%", once: true },
            });
          },
        });
      });
    },
    { scope },
  );
}
