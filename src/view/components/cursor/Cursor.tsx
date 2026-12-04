"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { HOLD_DELAY_MS, INTERACTIVE, PLAY_ZONE } from "@/view/components/stage/interaction";

type CursorState = "hidden" | "idle" | "link" | "play" | "hold" | "down" | "text";

const TEXT_FIELD = "input, textarea, select, [contenteditable]";
const DISABLED = ":disabled, [aria-disabled='true']";

/** Estado do cursor pelo que está embaixo dele. */
function stateFor(target: EventTarget | null): CursorState {
  if (!(target instanceof Element)) return "idle";
  if (target.closest(TEXT_FIELD)) return "text";
  const interactive = target.closest(INTERACTIVE);
  if (interactive) return interactive.matches(DISABLED) ? "idle" : "link";
  if (target.closest(PLAY_ZONE) && document.documentElement.dataset.stage === "ready") return "play";
  return "idle";
}

/**
 * Cursor próprio: um ponto que segue o mouse e um anel que vem atrás. Cresce
 * sobre o que é clicável e, nas áreas de brincar, avisa que dá para segurar.
 * Só com mouse e sem movimento reduzido; em campos de texto, com caneta ou toque
 * volta o do sistema.
 */
export default function Cursor() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const dot = dotRef.current;
      const ring = ringRef.current;
      const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
      if (!root || !dot || !ring || !fine.matches || prefersReducedMotion()) return;

      const html = document.documentElement;
      html.classList.add("has-cursor");

      const dotX = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power3.out" });
      const dotY = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power3.out" });
      const ringX = gsap.quickTo(ring, "x", { duration: 0.5, ease: "power3.out" });
      const ringY = gsap.quickTo(ring, "y", { duration: 0.5, ease: "power3.out" });

      let hover: CursorState = "idle";
      let down = false;
      let holding = false;
      let holdTimer = 0;
      let visible = false;

      const render = () => {
        let state: CursorState = hover;
        if (!visible) state = "hidden";
        else if (holding) state = "hold";
        else if (down && hover !== "text") state = "down";
        root.dataset.state = state;
      };

      const onMove = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") {
          // Caneta ou toque: some o cursor próprio e volta o do sistema.
          visible = false;
          html.classList.remove("has-cursor");
          render();
          return;
        }
        html.classList.add("has-cursor");
        if (!visible) {
          // Na primeira vez (ou ao voltar para a janela) aparece já no lugar.
          gsap.set([dot, ring], { x: event.clientX, y: event.clientY });
          visible = true;
        }
        dotX(event.clientX);
        dotY(event.clientY);
        ringX(event.clientX);
        ringY(event.clientY);
        render();
      };

      const onOver = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        hover = stateFor(event.target);
        render();
      };

      const onDown = (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        down = true;
        window.clearTimeout(holdTimer);
        if (hover === "play") {
          holdTimer = window.setTimeout(() => {
            holding = true;
            render();
          }, HOLD_DELAY_MS);
        }
        render();
      };

      const onUp = () => {
        window.clearTimeout(holdTimer);
        down = false;
        holding = false;
        render();
      };

      const onLeave = (event: PointerEvent) => {
        if (event.relatedTarget) return;
        visible = false;
        render();
      };

      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerover", onOver, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      window.addEventListener("pointerout", onLeave, { passive: true });
      window.addEventListener("blur", onUp);

      return () => {
        window.clearTimeout(holdTimer);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerover", onOver);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("pointerout", onLeave);
        window.removeEventListener("blur", onUp);
        html.classList.remove("has-cursor");
        root.dataset.state = "hidden";
      };
    },
    { scope: rootRef },
  );

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-state="hidden"
      className="group pointer-events-none fixed left-0 top-0 z-[100] mix-blend-difference"
    >
      <div ref={ringRef} className="absolute left-0 top-0">
        <div
          className="-ml-[18px] -mt-[18px] h-9 w-9 transition-[transform,opacity] duration-500 ease-brand
            group-data-[state=hidden]:scale-50 group-data-[state=hidden]:opacity-0
            group-data-[state=text]:scale-50 group-data-[state=text]:opacity-0
            group-data-[state=link]:scale-[1.75]
            group-data-[state=play]:scale-[1.3]
            group-data-[state=down]:scale-[0.8] group-data-[state=down]:duration-150
            group-data-[state=hold]:scale-[0.55] group-data-[state=hold]:duration-[1800ms] group-data-[state=hold]:ease-in"
        >
          <div className="absolute inset-0 rounded-full border border-paper/60 transition-opacity duration-300 group-data-[state=hold]:opacity-0 group-data-[state=play]:opacity-0" />
          <div className="absolute inset-0 rounded-full bg-paper opacity-0 transition-opacity duration-300 group-data-[state=link]:opacity-[0.12]" />
          {/* Nas áreas de brincar o anel vira um redemoinho tracejado. */}
          <div className="absolute inset-0 animate-[spin_3.2s_linear_infinite] rounded-full border border-dashed border-signal opacity-0 transition-opacity duration-300 group-data-[state=hold]:opacity-100 group-data-[state=play]:opacity-100" />
        </div>
        <span className="absolute left-7 top-4 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.18em] text-paper opacity-0 transition-opacity duration-300 group-data-[state=play]:opacity-80">
          Segure
        </span>
        <span className="absolute left-7 top-4 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.18em] text-signal opacity-0 transition-opacity duration-300 group-data-[state=hold]:opacity-100">
          Solte
        </span>
      </div>
      <div ref={dotRef} className="absolute left-0 top-0">
        <div className="-ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-paper transition-[transform,opacity] duration-300 ease-brand group-data-[state=hidden]:opacity-0 group-data-[state=link]:scale-0 group-data-[state=text]:opacity-0 group-data-[state=hold]:scale-150" />
      </div>
    </div>
  );
}
