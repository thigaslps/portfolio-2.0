"use client";

import { useEffect, useRef, useState } from "react";
import { ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { useSplitReveal } from "@/view/components/motion/useSplitReveal";
import { useStageScene } from "@/view/components/stage/useStageScene";

const EXPERIENCES = [
  {
    company: "Simplex Analytics",
    role: "Desenvolvedor full stack · SEO",
    period: "fev. 2026 - atual",
    text: "Desenvolvimento web, melhorias técnicas de SEO e suporte a produtos digitais orientados por dados.",
  },
  {
    company: "ForeLegal",
    role: "Desenvolvedor full stack",
    period: "out. 2024 - atual",
    text: "Interfaces, APIs e funcionalidades de um produto jurídico, com foco em consistência e evolução contínua.",
  },
  {
    company: "X Software House",
    role: "Desenvolvedor full stack",
    period: "ago. 2024 - nov. 2024",
    text: "Projetos sob demanda, integração entre front-end e back-end e entregas com prazo definido.",
  },
];

export default function Experience() {
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ height: number; dots: number[] }>({ height: 0, dots: [] });
  useSplitReveal(rootRef);
  // A galáxia fica no espaço livre embaixo do título; seus marcos acendem com a linha do tempo.
  useStageScene("experiencia", rootRef, () => {
    const list = listRef.current?.getBoundingClientRect();
    const param = list ? gsap.utils.clamp(0, 1, (innerHeight * 0.62 - list.top) / Math.max(list.height, 1)) : 0;
    return { station: "galaxy", slot: slotRef.current, param, maxFrac: 0.78 };
  });

  // A linha do tempo é um SVG do tamanho real da lista, para o DrawSVG medir em pixels.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const items = Array.from(list.querySelectorAll<HTMLElement>("[data-job]"));
      setLine({
        height: list.offsetHeight,
        dots: items.map((item) => item.offsetTop + 14),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  useGSAP(
    () => {
      if (!line.height || prefersReducedMotion()) return;
      const path = rootRef.current?.querySelector("[data-timeline-path]");
      const dots = gsap.utils.toArray<SVGCircleElement>("[data-timeline-dot]", rootRef.current);
      const periods = gsap.utils.toArray<HTMLElement>("[data-period]", rootRef.current);

      gsap.fromTo(
        path ?? [],
        { drawSVG: "0%" },
        {
          drawSVG: "100%",
          ease: "none",
          scrollTrigger: { trigger: listRef.current, start: "top 70%", end: "bottom 60%", scrub: 0.6 },
        },
      );

      dots.forEach((dot, index) => {
        gsap.fromTo(
          dot,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            duration: 0.8,
            scrollTrigger: { trigger: listRef.current, start: () => `top+=${line.dots[index] - 40} 68%`, once: true },
          },
        );
      });

      periods.forEach((period) => {
        gsap.to(period, {
          duration: 1,
          scrambleText: { text: period.dataset.period ?? "", chars: "0123456789.", speed: 0.4 },
          scrollTrigger: { trigger: period, start: "top 85%", once: true },
        });
      });

      ScrollTrigger.refresh();
    },
    { scope: rootRef, dependencies: [line.height], revertOnUpdate: true },
  );

  return (
    <section
      id="experiencia"
      ref={rootRef}
      tabIndex={-1}
      aria-labelledby="experiencia-titulo"
      className="relative py-[clamp(6rem,16vh,12rem)]"
    >
      <div className="wrap grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col lg:col-span-5">
          <h2
            id="experiencia-titulo"
            data-split
            data-reveal
            className="text-[clamp(2.75rem,5.4vw,5.25rem)] font-semibold leading-[0.9] tracking-[-0.045em]"
          >
            Experiência
          </h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-muted">
            Desde 2024 entre produto, software house e SEO técnico.
          </p>
          <div ref={slotRef} aria-hidden="true" className="mt-8 h-[min(18rem,62svh)] sm:h-[min(24rem,62svh)] lg:mt-12 lg:h-auto lg:min-h-0 lg:flex-1" />
        </div>

        <div className="relative lg:col-span-7 lg:col-start-6">
          {line.height > 0 ? (
            <svg
              aria-hidden="true"
              width="24"
              height={line.height}
              viewBox={`0 0 24 ${line.height}`}
              className="absolute left-0 top-0 overflow-visible"
            >
              <path d={`M12 0 V${line.height}`} stroke="var(--line)" strokeWidth="1" />
              <path data-timeline-path d={`M12 0 V${line.height}`} stroke="var(--signal)" strokeWidth="1" />
              {line.dots.map((y) => (
                <circle
                  key={y}
                  data-timeline-dot
                  cx="12"
                  cy={y}
                  r="6"
                  fill="var(--ink)"
                  stroke="var(--signal)"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
          ) : null}

          <ol ref={listRef} className="flex flex-col gap-16 pl-12 sm:pl-16">
            {EXPERIENCES.map((job) => (
              <li key={job.company} data-job className="grid gap-3">
                <p data-period={job.period} className="font-mono text-sm text-signal">
                  {job.period}
                </p>
                <h3
                  data-split
                  data-reveal
                  className="text-[clamp(2rem,4vw,3.5rem)] font-semibold leading-none tracking-[-0.035em]"
                >
                  {job.company}
                </h3>
                <p className="font-serif text-xl italic text-muted">{job.role}</p>
                <p className="max-w-xl leading-relaxed text-paper/80">{job.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
