"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useScrambleIn } from "@/view/components/motion/useScrambleIn";
import { useSplitReveal } from "@/view/components/motion/useSplitReveal";
import Glint from "@/view/components/stage/Glint";
import { useStageScene } from "@/view/components/stage/useStageScene";

const FACTS = [{ term: "Base", detail: "TypeScript, Next.js, NestJS, MySQL e PostgreSQL" }];

export default function About() {
  const rootRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useSplitReveal(rootRef);
  useScrambleIn(rootRef);
  // Planeta com eclipse nascendo de trás da foto (o espaço é centrado na borda de cima dela).
  useStageScene("sobre", rootRef, () => ({ station: "planet", slot: slotRef.current, maxFrac: 0.8 }));

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const frame = rootRef.current?.querySelector("[data-photo-frame]");
      const photo = rootRef.current?.querySelector("[data-photo]");
      const image = photo?.querySelector("img");
      if (!frame || !photo || !image) return;

      // A moldura sobe por cima do planeta e a foto acende dentro dela; o zoom desacelera
      // com a rolagem. A moldura nunca fica transparente: é ela que esconde a metade de
      // baixo do planeta.
      const enter = { trigger: frame, start: "top 85%", once: true };
      gsap.fromTo(frame, { yPercent: 14 }, { yPercent: 0, duration: 1.2, scrollTrigger: enter });
      gsap.fromTo(image, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.2, ease: "power2.out", scrollTrigger: enter });
      gsap.fromTo(
        photo,
        { scale: 1.18 },
        { scale: 1, ease: "none", scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true } },
      );
      gsap.from("[data-fact]", {
        autoAlpha: 0,
        y: 18,
        stagger: 0.08,
        scrollTrigger: { trigger: "[data-facts]", start: "top 85%", once: true },
      });
    },
    { scope: rootRef },
  );

  return (
    <section
      id="sobre"
      ref={rootRef}
      tabIndex={-1}
      aria-labelledby="sobre-titulo"
      className="relative pb-10 pt-[clamp(6rem,16vh,12rem)] lg:pb-[clamp(6rem,16vh,12rem)]"
    >
      <div className="wrap grid grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-6">
        <div className="relative lg:col-span-6">
          <div
            ref={slotRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-[20%] top-0 aspect-square w-[80%] -translate-y-1/2 lg:left-[32%]"
          />
          <div data-photo-frame className="relative overflow-hidden rounded-2xl border border-line bg-ink-2">
            <div data-photo className="will-change-transform">
              <Image
                src="/profile-photo.png"
                alt="Thiago Souza sorrindo, de camisa azul-marinho, em um escritório"
                width={1536}
                height={1024}
                sizes="(min-width: 1024px) 48vw, 100vw"
                className="block h-auto w-full"
              />
            </div>
            <Glint inside />
          </div>
        </div>

        <div className="lg:col-span-5 lg:col-start-8">
          <h2
            id="sobre-titulo"
            data-split
            data-reveal
            className="text-[clamp(3rem,6.5vw,6rem)] font-semibold leading-[0.9] tracking-[-0.045em]"
          >
            Sobre <span className="font-serif font-normal italic tracking-[-0.02em]">mim</span>
          </h2>
          <div className="mt-8 flex flex-col gap-5 text-lg leading-relaxed text-paper/85">
            <p>
              Sou o Thiago, desenvolvedor full stack. Trabalho com TypeScript de ponta a ponta:
              Next.js, React e Vue na interface, Node.js e NestJS na API, e PHP ou Java quando o
              projeto pede.
            </p>
            <p>
              Meu foco é entregar a funcionalidade inteira: modelar o banco, escrever a regra de
              negócio, montar a tela e acompanhar até o deploy. Foi assim que construí o ChegowIA,
              do zero.
            </p>
          </div>

          <dl data-facts className="mt-10 grid grid-cols-1 gap-x-6 gap-y-5 border-t border-line pt-8 sm:grid-cols-2">
            {FACTS.map((fact) => (
              <div key={fact.term} data-fact>
                <dt className="label" data-scramble-in>
                  {fact.term}
                </dt>
                <dd className="mt-1.5 text-paper">{fact.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
