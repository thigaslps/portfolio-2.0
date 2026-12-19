"use client";

import { useRef } from "react";
import { gsap } from "@/lib/gsap";
import { useLiteScroll } from "./liteScroll";

/** O que corre na faixa: a base de cada camada da stack. */
const WORDS = ["TypeScript", "Next.js", "React", "NestJS", "Java", "MySQL", "PostgreSQL", "Docker"];

/** Velocidade da rolagem (px por quadro) que soma uma vez a velocidade normal da faixa. */
const BOOST_PER_PX = 1 / 7;
const MAX_BOOST = 5;

/**
 * Faixa que corre entre o hero e os projetos, como a do portfólio antigo. A animação é de CSS
 * (transform no compositor). Com a rolagem suave, ela acelera com a rolagem e segue o sentido
 * dela; só a velocidade da animação muda (`playbackRate`), ela continua no compositor.
 * Enfeite: o leitor de tela pula, a stack está na seção dela.
 */
export default function LiteBelt() {
  const trackRef = useRef<HTMLDivElement>(null);

  useLiteScroll(({ lenis, smooth }) => {
    const animation = trackRef.current?.getAnimations()[0];
    if (!lenis || !smooth || !animation) return;

    // Para andar para trás sem chegar ao começo (lá ela pararia): o laço é igual em qualquer volta.
    const loop = Number(animation.effect?.getTiming().duration) || 0;
    animation.currentTime = loop * 1000;

    let direction = 1;
    let target = 1;
    let rate = 1;
    const settle = () => {
      target += (direction - target) * 0.06;
      rate += (target - rate) * 0.18;
      animation.playbackRate = rate;
      if (Math.abs(rate - direction) < 0.01 && Math.abs(target - direction) < 0.01) {
        animation.playbackRate = rate = target = direction;
        gsap.ticker.remove(settle);
      }
    };
    const off = lenis.on("scroll", ({ velocity, direction: heading }) => {
      if (heading) direction = heading;
      target = direction * (1 + Math.min(Math.abs(velocity) * BOOST_PER_PX, MAX_BOOST));
      gsap.ticker.add(settle);
    });

    return () => {
      off();
      gsap.ticker.remove(settle);
      animation.playbackRate = 1;
    };
  });

  return (
    <div aria-hidden="true" className="overflow-hidden border-y border-lite-seam bg-lite-night-2 py-6 sm:py-8">
      <div ref={trackRef} className="lite-belt flex w-max">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {WORDS.map((word, index) => (
              <span key={word} className="flex items-center">
                <span
                  className={`font-display text-[clamp(2.75rem,7vw,5.5rem)] uppercase leading-none ${
                    index % 2 === 1 ? "lite-outline" : "text-lite-sand"
                  }`}
                >
                  {word}
                </span>
                <span className="mx-[clamp(1.25rem,3vw,2.5rem)] h-2.5 w-2.5 rotate-45 bg-lite-amber" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
