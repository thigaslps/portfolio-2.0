"use client";

import { RefObject } from "react";
import { ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Rótulos marcados com `data-scramble-in` (só texto, sem marcação dentro)
 * aparecem embaralhados e assentam no texto certo quando chegam na tela. O
 * leitor de tela lê uma cópia escondida com o texto real; a que embaralha fica
 * fora dele. Uma vez só; com movimento reduzido, nada.
 */
export function useScrambleIn(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const labels = gsap.utils.toArray<HTMLElement>("[data-scramble-in]", scope.current);
      const restore: (() => void)[] = [];

      labels.forEach((label) => {
        const text = label.textContent ?? "";
        const spoken = document.createElement("span");
        spoken.className = "sr-only";
        spoken.textContent = text;
        const shown = document.createElement("span");
        shown.setAttribute("aria-hidden", "true");
        shown.textContent = text;
        label.replaceChildren(spoken, shown);
        restore.push(() => {
          label.textContent = text;
        });

        const scramble = gsap
          .timeline({ paused: true })
          .from(shown, { autoAlpha: 0, duration: 0.25, ease: "none" })
          .to(shown, { duration: 0.9, scrambleText: { text, chars: CHARS, revealDelay: 0.25, speed: 0.6 } }, 0);
        // Gatilho à parte, não `timeline({ scrollTrigger })`: preso a uma timeline, o ScrollTrigger
        // adia a primeira medida dele, e o gatilho criado nesse meio (o título da seção seguinte)
        // a faz na hora. Com a página aberta já rolada (chegada por `#`, recarga no meio), o `once`
        // deste se matava no meio do laço daquele: "Cannot read properties of undefined ('end')".
        ScrollTrigger.create({ trigger: label, start: "top 90%", once: true, onEnter: () => scramble.play() });
      });

      return () => restore.forEach((undo) => undo());
    },
    { scope },
  );
}
