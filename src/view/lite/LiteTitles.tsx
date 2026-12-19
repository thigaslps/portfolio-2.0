"use client";

import { SplitText, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/**
 * Títulos das seções da leve (`data-lite-title`): as linhas sobem de trás de uma máscara quando
 * o título chega na tela, uma vez só. Só transform; com movimento reduzido ficam parados.
 * `autoSplit` refaz as linhas quando a fonte carrega ou a largura muda.
 */
export default function LiteTitles() {
  useGSAP(() => {
    if (prefersReducedMotion()) return;
    for (const title of gsap.utils.toArray<HTMLElement>("[data-lite-title]")) {
      SplitText.create(title, {
        type: "lines",
        mask: "lines",
        linesClass: "lite-line",
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            stagger: 0.09,
            ease: "expo.out",
            scrollTrigger: { trigger: title, start: "top 88%", once: true },
          }),
      });
    }
  });

  return null;
}
