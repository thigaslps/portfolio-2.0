"use client";

import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { Flip } from "gsap/Flip";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(
  useGSAP,
  ScrollTrigger,
  ScrollSmoother,
  SplitText,
  Flip,
  ScrambleTextPlugin,
  DrawSVGPlugin,
  CustomEase,
);

// Curva da marca: sai rápido e assenta devagar.
CustomEase.create("brand", "0.16, 1, 0.3, 1");
gsap.defaults({ ease: "brand", duration: 0.9 });

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Posição de rolagem que o conteúdo está mostrando agora (suavizada, se houver smoother). */
export function getScrollY(): number {
  const smoother = ScrollSmoother.get();
  return smoother ? smoother.scrollTop() : window.scrollY;
}

/**
 * Rola até uma seção pelo id e leva o foco junto, para teclado e leitor de tela.
 * `smooth: false` pula direto (o Big Crunch volta ao topo com a tela escura).
 */
export function scrollToSection(id: string, smooth = !prefersReducedMotion()): void {
  const target = document.getElementById(id);
  if (!target) return;

  const smoother = ScrollSmoother.get();
  if (smoother) {
    // Seção presa (o hero enquanto o nome cai): o smoother miraria o fim do trecho preso.
    const pinned = ScrollTrigger.getAll().find((trigger) => trigger.pin === target);
    smoother.scrollTo(pinned ? pinned.start : target, smooth, "top top");
  } else {
    target.scrollIntoView({ block: "start" });
  }

  target.focus({ preventScroll: true });
  history.replaceState(null, "", `#${id}`);
}

export {
  gsap,
  Flip,
  ScrollSmoother,
  ScrollTrigger,
  SplitText,
  useGSAP,
};
