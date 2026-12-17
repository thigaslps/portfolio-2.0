"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { HOLD_DELAY_MS, INTERACTIVE, PLAY_ZONE } from "@/view/components/stage/interaction";

type CursorState = "hidden" | "idle" | "link" | "magnet" | "play" | "hold" | "down" | "text";

const TEXT_FIELD = "input, textarea, select, [contenteditable]";
const DISABLED = ":disabled, [aria-disabled='true']";
/** Botões que o cursor puxa (o deslocamento vai em `--mx`/`--my`, ver globals.scss). */
const MAGNETIC = ".btn, [data-magnetic]";
/** Quanto o botão anda na direção do ponteiro, em fração da distância ao centro dele. */
const PULL = 0.32;
/** Folga da moldura do cursor em volta do botão, em px. */
const HUG = 6;
/** Lado do anel do cursor, em px (h-9 w-9). */
const RING = 36;

function magnetFor(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const magnet = target.closest<HTMLElement>(MAGNETIC);
  return magnet && !magnet.matches(DISABLED) ? magnet : null;
}

/** Estado do cursor pelo que está embaixo dele. */
function stateFor(target: EventTarget | null): CursorState {
  if (!(target instanceof Element)) return "idle";
  if (target.closest(TEXT_FIELD)) return "text";
  if (magnetFor(target)) return "magnet";
  const interactive = target.closest(INTERACTIVE);
  if (interactive) return interactive.matches(DISABLED) ? "idle" : "link";
  if (target.closest(PLAY_ZONE) && document.documentElement.dataset.stage === "ready") return "play";
  return "idle";
}

/**
 * Cursor próprio: um ponto que segue o mouse e um anel que vem atrás. Cresce
 * sobre o que é clicável; sobre um botão, o anel vira a moldura dele e o botão
 * é puxado na direção do ponteiro (volta com mola ao sair). Nas áreas de
 * brincar, avisa que dá para segurar.
 * Só com mouse e sem movimento reduzido; em campos de texto, com caneta ou toque
 * volta o do sistema.
 */
export default function Cursor() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const dot = dotRef.current;
      const ring = ringRef.current;
      const frame = frameRef.current;
      const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
      if (!root || !dot || !ring || !frame || !fine.matches || prefersReducedMotion()) return;

      const html = document.documentElement;
      html.classList.add("has-cursor");

      const dotX = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power3.out" });
      const dotY = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power3.out" });
      // O anel vem só um pouco atrás: com 0,5 s ele ficava até 100 px longe do ponto e parecia
      // não acompanhar.
      const ringX = gsap.quickTo(ring, "x", { duration: 0.16, ease: "power3.out" });
      const ringY = gsap.quickTo(ring, "y", { duration: 0.16, ease: "power3.out" });
      const frameX = gsap.quickTo(frame, "x", { duration: 0.22, ease: "power3.out" });
      const frameY = gsap.quickTo(frame, "y", { duration: 0.22, ease: "power3.out" });

      let hover: CursorState = "idle";
      let down = false;
      let holding = false;
      let holdTimer = 0;
      let visible = false;
      const pointer = { x: -1, y: -1 };

      const render = () => {
        let state: CursorState = hover;
        if (!visible) state = "hidden";
        else if (holding) state = "hold";
        else if (down && hover !== "text" && hover !== "magnet") state = "down";
        root.dataset.state = state;
      };

      // Ímã: cada botão guarda quanto foi puxado; o CSS aplica com `translate`, que soma
      // com o `transform` do hover e do clique do `.btn` sem brigar com ele.
      let magnet: HTMLElement | null = null;
      const pulls = new Map<HTMLElement, { x: number; y: number }>();
      const pullOf = (element: HTMLElement) => {
        let pull = pulls.get(element);
        if (!pull) {
          pull = { x: 0, y: 0 };
          pulls.set(element, pull);
        }
        return pull;
      };
      const pullTo = (element: HTMLElement, x: number, y: number, spring = false) => {
        const pull = pullOf(element);
        gsap.to(pull, {
          x,
          y,
          duration: spring ? 0.9 : 0.35,
          ease: spring ? "elastic.out(1, 0.45)" : "power3.out",
          overwrite: true,
          onUpdate: () => {
            element.style.setProperty("--mx", `${pull.x}px`);
            element.style.setProperty("--my", `${pull.y}px`);
          },
        });
      };

      // A moldura acompanha o botão (inclusive o puxão e a rolagem) a cada quadro.
      const follow = () => {
        if (!magnet) return;
        const rect = magnet.getBoundingClientRect();
        const away =
          pointer.x < rect.left - 2 || pointer.x > rect.right + 2 || pointer.y < rect.top - 2 || pointer.y > rect.bottom + 2;
        if (away) {
          // A página rolou e tirou o botão de baixo do ponteiro parado (talvez pondo outro).
          const under = document.elementFromPoint(pointer.x, pointer.y);
          hover = stateFor(under);
          switchTo(under);
          render();
          return;
        }
        frameX(rect.left + rect.width / 2);
        frameY(rect.top + rect.height / 2);
      };

      const engage = (element: HTMLElement) => {
        magnet = element;
        const width = element.offsetWidth + HUG * 2;
        const height = element.offsetHeight + HUG * 2;
        const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
        Object.assign(frame.style, {
          width: `${width}px`,
          height: `${height}px`,
          marginLeft: `${-width / 2}px`,
          marginTop: `${-height / 2}px`,
          borderRadius: `${Math.min(radius + HUG, height / 2)}px`,
        });
        // Nasce do anel: do tamanho e no lugar dele, abrindo até o botão.
        gsap.killTweensOf(frame, "scaleX,scaleY,opacity");
        gsap.set(frame, {
          x: gsap.getProperty(ring, "x"),
          y: gsap.getProperty(ring, "y"),
          scaleX: RING / width,
          scaleY: RING / height,
        });
        gsap.to(frame, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.5, ease: "expo.out" });
        gsap.ticker.add(follow);
        follow();
      };

      function release() {
        if (!magnet) return;
        pullTo(magnet, 0, 0, true);
        const width = magnet.offsetWidth + HUG * 2;
        const height = magnet.offsetHeight + HUG * 2;
        magnet = null;
        gsap.ticker.remove(follow);
        // Sem isso a abertura (mais longa), se ainda rodando, terminava visível por cima.
        gsap.killTweensOf(frame, "scaleX,scaleY,opacity");
        gsap.to(frame, { scaleX: RING / width, scaleY: RING / height, opacity: 0, duration: 0.3, ease: "power2.out" });
      }

      /** Engata o ímã do botão embaixo do ponteiro (ou solta, se não há). */
      const switchTo = (target: EventTarget | null) => {
        const next = magnetFor(target);
        if (next === magnet) return;
        release();
        if (next) engage(next);
      };

      const track = (event: PointerEvent) => {
        switchTo(event.target);
        if (!magnet) return;
        const rect = magnet.getBoundingClientRect();
        const pull = pullOf(magnet);
        // O retângulo medido já inclui o puxão: o centro parado é ele menos o puxão.
        const cx = rect.left + rect.width / 2 - pull.x;
        const cy = rect.top + rect.height / 2 - pull.y;
        pullTo(magnet, (event.clientX - cx) * PULL, (event.clientY - cy) * PULL);
      };

      const onMove = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") {
          // Caneta ou toque: some o cursor próprio e volta o do sistema.
          visible = false;
          release();
          html.classList.remove("has-cursor");
          render();
          return;
        }
        html.classList.add("has-cursor");
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        if (!visible) {
          // Na primeira vez (ou ao voltar para a janela) aparece já no lugar.
          gsap.set([dot, ring], { x: event.clientX, y: event.clientY });
          visible = true;
        }
        dotX(event.clientX);
        dotY(event.clientY);
        ringX(event.clientX);
        ringY(event.clientY);
        track(event);
        render();
      };

      const onOver = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        hover = stateFor(event.target);
        switchTo(event.target);
        render();
      };

      const onDown = (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        down = true;
        window.clearTimeout(holdTimer);
        if (magnet) gsap.to(frame, { scaleX: 0.97, scaleY: 0.92, duration: 0.12, ease: "power2.out", overwrite: "auto" });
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
        if (magnet) gsap.to(frame, { scaleX: 1, scaleY: 1, duration: 0.5, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
        down = false;
        holding = false;
        render();
      };

      const onLeave = (event: PointerEvent) => {
        if (event.relatedTarget) return;
        visible = false;
        release();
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
        gsap.ticker.remove(follow);
        for (const [element, pull] of pulls) {
          gsap.killTweensOf(pull);
          element.style.removeProperty("--mx");
          element.style.removeProperty("--my");
        }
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
            group-data-[state=magnet]:scale-150 group-data-[state=magnet]:opacity-0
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
      {/* Sobre um botão o anel vira a moldura dele (medida na hora, em Cursor). */}
      <div ref={frameRef} className="absolute left-0 top-0 border border-paper/60 opacity-0" />
      <div ref={dotRef} className="absolute left-0 top-0">
        <div className="-ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-paper transition-[transform,opacity] duration-300 ease-brand group-data-[state=hidden]:opacity-0 group-data-[state=link]:scale-0 group-data-[state=magnet]:scale-0 group-data-[state=text]:opacity-0 group-data-[state=hold]:scale-150" />
      </div>
    </div>
  );
}
