"use client";

import Image from "next/image";
import { useRef } from "react";
import { profile } from "@/data/profile";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useLiteScroll } from "./liteScroll";
import ArrowIcon from "@/view/components/icons/ArrowIcon";

/** Na saída do hero, quanto o nome fica para trás e a foto adianta (fração da altura da tela). */
const NAME_LAG = 0.16;
const PHOTO_LEAD = 0.07;

/**
 * Hero da versão leve: o nome em Anton enorme e a foto inteira, em cor (no antigo ela ficava
 * apagada atrás de um degradê). A entrada toca uma vez, só com transform e opacity. Com a
 * rolagem suave e lado a lado (lg), nome e foto saem em velocidades diferentes; empilhados no
 * celular, o nome desceria sobre a foto.
 */
export default function LiteHero() {
  const rootRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set("[data-reveal]", { autoAlpha: 1 });
        return;
      }
      gsap
        .timeline({ delay: 0.1 })
        .set("[data-name]", { autoAlpha: 1 }, 0)
        .fromTo(
          "[data-name-line]",
          { yPercent: 110 },
          { yPercent: 0, duration: 1.3, stagger: 0.1, ease: "expo.out" },
          0,
        )
        .fromTo("[data-photo]", { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, ease: "power2.out" }, 0.2)
        .fromTo("[data-photo] img", { scale: 1.08 }, { scale: 1, duration: 1.8 }, 0.2)
        .fromTo("[data-enter]", { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, stagger: 0.08 }, 0.4);
    },
    { scope: rootRef },
  );

  useLiteScroll(({ smooth }) => {
    const root = rootRef.current;
    if (!smooth || !root) return;
    const media = gsap.matchMedia();
    media.add("(min-width: 1024px)", () => {
      const scrollTrigger = { trigger: root, start: "top top", end: "bottom top", scrub: true };
      gsap.to(root.querySelector("[data-name]"), {
        y: () => window.innerHeight * NAME_LAG,
        ease: "none",
        scrollTrigger,
      });
      gsap.to(root.querySelector("[data-photo]"), {
        y: () => -window.innerHeight * PHOTO_LEAD,
        ease: "none",
        scrollTrigger: { ...scrollTrigger },
      });
    });
    return () => media.revert();
  });

  return (
    <section
      id="inicio"
      ref={rootRef}
      tabIndex={-1}
      aria-label="Apresentação"
      className="relative overflow-hidden pb-16 pt-[calc(var(--nav-h)+1.25rem)] lg:flex lg:min-h-[100svh] lg:items-center lg:pb-16 lg:pt-[calc(var(--nav-h)+1.5rem)]"
    >
      {/* O nascer âmbar atrás do nome: um degradê parado, sem custo na rolagem. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-38svh] h-[95svh] w-[170vw] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(245_166_35/0.22),rgb(255_106_26/0.07)_55%,transparent)] lg:left-[28%] lg:w-[95vw]"
      />

      <div className="wrap relative grid grid-cols-1 gap-y-6 [grid-template-areas:'top'_'photo'_'bottom'] lg:grid-cols-[1.25fr_1fr] lg:gap-x-[clamp(2.5rem,5vw,6rem)] lg:gap-y-10 lg:[grid-template-areas:'top_photo'_'bottom_photo']">
        <div className="[grid-area:top] lg:self-end">
          <p data-reveal data-enter className="text-lg font-medium text-lite-amber">
            {profile.role}
          </p>
          <h1
            data-reveal
            data-name
            className="mt-3 font-display text-[clamp(4.5rem,29vw,9rem)] uppercase leading-[0.88] text-lite-sand sm:text-[clamp(6rem,19vw,10rem)] lg:text-[clamp(7rem,11vw,12rem)]"
          >
            <span className="block overflow-hidden pb-[0.04em]">
              <span data-name-line className="block">
                Thiago
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.04em]">
              <span data-name-line className="block">
                Souza
              </span>
            </span>
          </h1>
        </div>

        <div
          data-reveal
          data-photo
          className="relative overflow-hidden rounded-[1.75rem] border border-lite-seam bg-lite-night-2 [grid-area:photo] lg:self-center"
        >
          <Image
            src="/profile-photo.png"
            alt="Thiago Souza sorrindo, de camisa azul-marinho, em um escritório"
            width={1536}
            height={1024}
            priority
            sizes="(min-width: 1024px) 40vw, 100vw"
            className="block aspect-[16/10] h-auto w-full object-cover object-[50%_30%] sm:aspect-[3/2] lg:aspect-[4/5]"
          />
        </div>

        <div className="[grid-area:bottom] lg:self-start">
          <p data-reveal data-enter className="max-w-[34rem] text-[1.0625rem] leading-relaxed text-lite-sand/85 sm:text-lg md:text-xl">
            {profile.intro}
          </p>
          <div data-reveal data-enter className="mt-6 flex flex-wrap gap-3 sm:mt-8">
            <a href="#projetos" className="btn btn-amber">
              Ver projetos
              <ArrowIcon direction="down" />
            </a>
            <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="btn btn-line">
              LinkedIn
              <ArrowIcon />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
