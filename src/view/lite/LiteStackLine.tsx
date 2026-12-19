"use client";

import { useRef } from "react";
import { ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/** Altura da tela em que a ponta da linha anda (a leitura acontece por aí). */
const READ_LINE = "65%";

/**
 * A linha das camadas de "Do pixel ao banco": se preenche com a rolagem, como a requisição
 * descendo, e cada camada (`data-layer-dot`, no mesmo pai) acende quando a ponta chega nela.
 * Só transform e opacity; com movimento reduzido fica inteira e acesa.
 */
export default function LiteStackLine() {
  const lineRef = useRef<HTMLSpanElement>(null);

  useGSAP(() => {
    const line = lineRef.current;
    const wrapper = line?.parentElement;
    const fill = line?.querySelector<HTMLElement>("[data-fill]");
    const head = line?.querySelector<HTMLElement>("[data-head]");
    if (!line || !wrapper || !fill || !head) return;
    const dots = gsap.utils.toArray<HTMLElement>("[data-layer-dot]", wrapper);

    const light = (reach: number) => {
      for (const dot of dots) {
        const on = reach >= Number(dot.dataset.at) ? "on" : "off";
        if (dot.dataset.on !== on) dot.dataset.on = on;
      }
    };
    // Posição de cada ponto ao longo da linha, medida só no refresh (nada de layout na rolagem).
    let length = 0;
    const measure = () => {
      length = line.offsetHeight;
      const top = line.getBoundingClientRect().top;
      for (const dot of dots) {
        const box = dot.getBoundingClientRect();
        dot.dataset.at = String(box.top + box.height / 2 - top);
      }
    };

    if (prefersReducedMotion()) {
      measure();
      gsap.set(fill, { scaleY: 1 });
      gsap.set(head, { autoAlpha: 0 });
      light(Infinity);
      return;
    }

    const setFill = gsap.quickSetter(fill, "scaleY");
    const setHead = gsap.quickSetter(head, "y", "px");
    const apply = (progress: number) => {
      setFill(progress);
      setHead(progress * length);
      light(progress * length);
    };
    measure();
    ScrollTrigger.create({
      trigger: line,
      start: `top ${READ_LINE}`,
      end: `bottom ${READ_LINE}`,
      onRefresh: (self) => {
        measure();
        apply(self.progress);
      },
      onUpdate: (self) => apply(self.progress),
    });
  });

  return (
    <span ref={lineRef} aria-hidden="true" className="absolute bottom-3 left-[7px] top-3 w-px bg-lite-seam">
      <span data-fill className="absolute inset-0 origin-top scale-y-0 bg-lite-amber" />
      <span data-head className="absolute left-0 top-0 block">
        <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lite-amber shadow-[0_0_16px_4px_rgb(245_166_35/0.5)]" />
      </span>
    </span>
  );
}
