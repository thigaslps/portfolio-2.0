"use client";

import { ReactNode, useRef } from "react";
import {
  ScrollSmoother,
  ScrollTrigger,
  prefersReducedMotion,
  scrollToSection,
  useGSAP,
} from "@/lib/gsap";
import { stageController } from "@/view/components/stage/stageController";

export default function SmoothScroll({ children }: { children: ReactNode }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const reduce = prefersReducedMotion();
    const smoother = reduce
      ? null
      : ScrollSmoother.create({
          wrapper: "#smooth-wrapper",
          content: "#smooth-content",
          smooth: 1.6,
          effects: true,
          // No toque, bem pouco (o dedo manda): basta para a página andar no mesmo quadro do
          // palco, e os prints em WebGL ficarem colados na moldura também no celular.
          smoothTouch: 0.1,
          // Seções (tabIndex -1) só recebem foco de scrollToSection, que já rolou até elas.
          // Sem isto o smoother centraliza a seção inteira e passa do ponto nas altas.
          onFocusIn: (_self, event) =>
            !(event.target instanceof Element && event.target.matches('[tabindex="-1"]')),
        });

    // Links internos (#secao) passam pelo smoother e levam o foco junto.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>(
        'a[href^="#"]',
      );
      const id = anchor?.getAttribute("href")?.slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!id || !target) return;

      event.preventDefault();
      // Salto longo vira viagem pelo espaço no palco, só quando o smoother anima o caminho:
      // no toque (`smoothTouch` curto) o salto é quase instantâneo e o borrão viria depois de chegar.
      const distance = target.getBoundingClientRect().top;
      const travels = smoother !== null && ScrollTrigger.isTouch !== 1;
      if (travels && Math.abs(distance) > window.innerHeight * 0.6) stageController.warp(distance);
      scrollToSection(id);
    };

    document.addEventListener("click", onClick);

    const initialHash = window.location.hash.slice(1);
    if (initialHash) {
      document.fonts.ready.then(() => scrollToSection(initialHash));
    }

    return () => {
      document.removeEventListener("click", onClick);
      smoother?.kill();
    };
  }, { scope: wrapperRef });

  return (
    <div id="smooth-wrapper" ref={wrapperRef}>
      <div id="smooth-content">{children}</div>
    </div>
  );
}
