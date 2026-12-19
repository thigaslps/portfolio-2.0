"use client";

import { useEffect, useRef, useState } from "react";
import { stackLayers } from "@/data/stack";
import { ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useSplitReveal } from "@/view/components/motion/useSplitReveal";
import { useStageScene, visibleSlot } from "@/view/components/stage/useStageScene";
import ArrivalTime from "./ArrivalTime";

/** Quantas telas de rolagem a seção fica presa (uma camada a cada 3/4 de tela). */
const PIN_SCREENS = 3;

/**
 * Quanto o bloco preso passa da altura da tela (celular baixo, ou com as barras do navegador à
 * mostra). Aí ele prende pela parte de baixo: o título, já lido, sai por cima, e o texto da
 * camada fica inteiro na tela.
 */
function overflowOf(pin: HTMLElement | null): number {
  return pin ? Math.max(0, pin.offsetHeight - window.innerHeight) : 0;
}

/**
 * Posição contínua da camada (0 a 4) para um topo de seção na tela (mesma conta do pin, que
 * começa `overflow` px depois do topo da seção chegar ao topo da tela).
 */
function layerPosition(top: number, overflow: number): number {
  return gsap.utils.clamp(0, 0.9999, (-top - overflow) / (window.innerHeight * PIN_SCREENS)) * stackLayers.length;
}

export default function FullStack() {
  const rootRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(true);
  const activeRef = useRef(0);
  const overflowRef = useRef(0);
  useSplitReveal(rootRef);
  // A pilha 3D acompanha a posição da seção: cada camada se destaca na sua vez.
  useStageScene("stack", rootRef, () => ({
    station: "stack",
    slot: visibleSlot(slotRef.current, bandRef.current),
    param: rootRef.current ? layerPosition(rootRef.current.getBoundingClientRect().top, overflowRef.current) : 0,
    maxFrac: 0.8,
  }));

  useEffect(() => {
    if (prefersReducedMotion()) setPinned(false);
  }, []);

  useGSAP(
    () => {
      if (!pinned || prefersReducedMotion()) return;
      const bars = gsap.utils.toArray<HTMLElement>("[data-layer-bar]", rootRef.current);

      ScrollTrigger.create({
        trigger: rootRef.current,
        start: () => {
          overflowRef.current = overflowOf(pinRef.current);
          return `top ${-overflowRef.current}px`;
        },
        end: () => `+=${window.innerHeight * PIN_SCREENS}`,
        pin: pinRef.current,
        anticipatePin: 1,
        onUpdate: (self) => {
          const position = self.progress * stackLayers.length;
          bars.forEach((bar, index) => {
            gsap.set(bar, { scaleX: gsap.utils.clamp(0, 1, position - index) });
          });

          const step = Math.min(stackLayers.length - 1, Math.floor(position));
          if (step !== activeRef.current) {
            activeRef.current = step;
            setActive(step);
          }
        },
      });
    },
    { scope: rootRef, dependencies: [pinned], revertOnUpdate: true },
  );

  // Troca do painel de texto: o que sai sobe e some, o que entra chega por baixo.
  useGSAP(
    () => {
      if (!pinned || prefersReducedMotion()) return;
      const panels = gsap.utils.toArray<HTMLElement>("[data-layer-panel]", rootRef.current);
      panels.forEach((panel, index) => {
        const isActive = index === active;
        gsap.to(panel, {
          autoAlpha: isActive ? 1 : 0,
          y: isActive ? 0 : -14,
          duration: isActive ? 0.7 : 0.35,
          delay: isActive ? 0.15 : 0,
          overwrite: true,
        });
        if (isActive) {
          gsap.fromTo(
            panel.querySelectorAll("[data-chip]"),
            { autoAlpha: 0, y: 10 },
            { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.04, delay: 0.25, overwrite: true },
          );
          const label = panel.querySelector<HTMLElement>("[data-scramble]");
          if (label) {
            gsap.to(label, {
              duration: 0.8,
              scrambleText: { text: label.dataset.scramble ?? "", chars: "01", speed: 0.5 },
            });
          }
        }
      });
    },
    { scope: rootRef, dependencies: [active, pinned] },
  );

  return (
    <section
      id="stack"
      ref={rootRef}
      tabIndex={-1}
      aria-labelledby="stack-titulo"
      className="relative"
    >
      <div
        ref={pinRef}
        className={`flex flex-col justify-center ${
          pinned ? "min-h-[100svh] pb-8 pt-[calc(var(--nav-h)+1rem)] lg:pb-[calc(var(--nav-h)+1rem)]" : "py-24"
        }`}
      >
        <div className="wrap grid grid-cols-1 lg:grid-cols-12 lg:gap-6">
          <div className="lg:col-span-5">
            <h2
              id="stack-titulo"
              data-split
              data-reveal
              className="text-[clamp(3rem,6.5vw,6rem)] font-semibold leading-[0.9] tracking-[-0.045em]"
            >
              Do pixel <span className="font-serif font-normal italic tracking-[-0.02em]">ao banco</span>
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              A stack que uso em cada camada de um produto, da tela ao deploy.
            </p>

            <ol className="mt-10 grid grid-cols-4 gap-3" aria-label="Camadas">
              {stackLayers.map((layer, index) => (
                <li key={layer.label} className="flex flex-col gap-2">
                  <span
                    className={`font-mono text-xs transition-colors duration-300 ${
                      !pinned || index === active ? "text-paper" : "text-muted"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                    <span className="hidden sm:inline"> {layer.label}</span>
                  </span>
                  <span className="relative block h-px w-full overflow-hidden bg-line">
                    <span
                      data-layer-bar
                      className={`absolute inset-0 origin-left bg-signal ${pinned ? "scale-x-0" : "scale-x-100"}`}
                    />
                  </span>
                </li>
              ))}
            </ol>

            {/* No celular e no tablet a pilha 3D fica numa faixa entre as camadas e o texto. */}
            <div ref={bandRef} aria-hidden="true" className="mt-6 h-[clamp(9rem,26svh,17rem)] lg:hidden" />

            {/* Presos, os painéis dividem a mesma célula: ela fica com a altura do maior (o deploy). */}
            <div className={pinned ? "mt-6 grid lg:mt-10" : "mt-10 flex flex-col gap-12"}>
              {stackLayers.map((layer, index) => (
                <article
                  key={layer.label}
                  data-layer-panel
                  aria-hidden={pinned && index !== active ? true : undefined}
                  className={
                    pinned
                      ? `[grid-area:1/1] ${index === 0 ? "" : "invisible opacity-0"}`
                      : ""
                  }
                >
                  <p className="label" data-scramble={`Camada ${String(index + 1).padStart(2, "0")} · ${layer.label}`}>
                    Camada {String(index + 1).padStart(2, "0")} · {layer.label}
                  </p>
                  <h3 className="mt-3 text-2xl font-medium leading-snug tracking-tight md:text-[1.75rem]">
                    {layer.title}
                  </h3>
                  <p className="mt-3 max-w-lg leading-relaxed text-paper/75">{layer.text}</p>
                  <ul className="mt-6 flex flex-wrap gap-2" aria-label={`Tecnologias de ${layer.label}`}>
                    {layer.stack.map((item) => (
                      <li key={item} data-chip className="chip">
                        {item}
                      </li>
                    ))}
                  </ul>
                  {layer.arrival && <ArrivalTime />}
                </article>
              ))}
            </div>
          </div>
          <div ref={slotRef} aria-hidden="true" className="hidden lg:col-span-7 lg:block" />
        </div>
      </div>
    </section>
  );
}
