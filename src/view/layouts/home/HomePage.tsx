"use client";

import { useRef } from "react";
import { profile } from "@/data/profile";
import { ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import ArrowIcon from "@/view/components/icons/ArrowIcon";
import { stageController } from "@/view/components/particleStage/stageController";
import { useStageScene } from "@/view/components/particleStage/useStageScene";

export default function HomePage() {
  const rootRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  // O nome em estrelas, letra por letra em cima do título do DOM.
  useStageScene("inicio", rootRef, () => ({ shape: "name", slot: nameRef.current, fit: "element" }));

  useGSAP(
    () => {
      // Ao rolar, as estrelas do nome se soltam antes de recuar para o fundo do céu.
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: "top top",
        end: "bottom 30%",
        onUpdate: (self) => stageController.setScatter(self.progress),
      });

      if (prefersReducedMotion()) {
        gsap.set("[data-enter]", { autoAlpha: 1 });
        return;
      }

      gsap.fromTo(
        "[data-enter]",
        { autoAlpha: 0, y: 24 },
        { autoAlpha: 1, y: 0, duration: 1.1, stagger: 0.09, delay: 0.9 },
      );
    },
    { scope: rootRef },
  );

  return (
    <section
      id="inicio"
      ref={rootRef}
      tabIndex={-1}
      data-stage-play
      aria-label="Apresentação"
      className="relative flex min-h-[100svh] flex-col justify-end pb-10 pt-[calc(var(--nav-h)+2rem)] sm:pb-14"
    >
      <div className="wrap">
        <p
          data-enter
          data-reveal
          className="label mb-6 hidden [@media(hover:hover)]:block md:absolute md:right-[clamp(1.25rem,4vw,3.5rem)] md:top-[calc(var(--nav-h)+1.5rem)] md:mb-0"
        >
          Clique: onda de choque · Segure: buraco negro
        </p>

        <h1 ref={nameRef} data-stage-name className="stage-text select-none text-paper">
          <span
            data-stage-line
            className="block text-[clamp(5rem,25vw,19rem)] font-semibold leading-[0.86] tracking-[-0.055em]"
          >
            Thiago
          </span>
          <span
            data-stage-line
            className="block pl-[12vw] font-serif text-[clamp(5rem,25vw,19rem)] italic leading-[0.86] tracking-[-0.03em] md:pl-[22vw]"
          >
            Souza
          </span>
        </h1>

        <div className="mt-10 grid grid-cols-1 gap-6 border-t border-line pt-6 md:mt-[6vh] md:grid-cols-12 md:gap-x-6">
          <p data-enter data-reveal className="label md:col-span-12 lg:col-span-2 xl:col-span-3">
            {profile.role}
          </p>
          <p
            data-enter
            data-reveal
            className="max-w-[34rem] text-lg leading-relaxed text-paper/90 md:col-span-12 md:text-xl lg:col-span-5"
          >
            Construo produtos web de ponta a ponta: interface, API, banco e deploy.
            Hoje desenvolvo na ForeLegal e na Simplex Analytics, e mantenho o
            ChegowIA, meu SaaS para restaurantes.
          </p>
          <div
            data-enter
            data-reveal
            className="flex flex-col gap-3 sm:flex-row md:col-span-12 lg:col-span-5 lg:items-start lg:justify-end xl:col-span-4"
          >
            <a href="#projetos" className="btn btn-primary">
              Ver projetos
              <ArrowIcon direction="down" />
            </a>
            <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              LinkedIn
              <ArrowIcon />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
