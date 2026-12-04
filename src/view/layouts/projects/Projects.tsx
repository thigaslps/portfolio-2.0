"use client";

import { useRef } from "react";
import type { Project } from "@/types/project";
import { useSplitReveal } from "@/view/components/motion/useSplitReveal";
import FeaturedProject from "./FeaturedProject";
import ProjectIndex from "./ProjectIndex";

export default function Projects({ projects }: { projects: Project[] }) {
  const rootRef = useRef<HTMLElement>(null);
  useSplitReveal(rootRef);

  const [featured, ...others] = projects;

  return (
    <section
      id="projetos"
      ref={rootRef}
      tabIndex={-1}
      aria-labelledby="projetos-titulo"
      className="relative py-[clamp(6rem,16vh,12rem)]"
    >
      <div className="wrap">
        <header className="mb-14 grid grid-cols-1 items-end gap-6 md:mb-20 md:grid-cols-12">
          <h2
            id="projetos-titulo"
            data-split
            data-reveal
            className="text-[clamp(3.25rem,8vw,7.5rem)] font-semibold leading-[0.9] tracking-[-0.045em] md:col-span-7"
          >
            Projetos
          </h2>
          <p className="max-w-md text-lg leading-relaxed text-muted md:col-span-5 md:justify-self-end">
            Um SaaS completo, uma biblioteca publicada no npm e um desafio técnico
            full stack em Java e Next.js. Todos com código aberto no GitHub.
          </p>
        </header>

        {featured ? <FeaturedProject project={featured} /> : null}

        {others.length > 0 ? (
          <div className="mt-[clamp(5rem,14vh,9rem)]">
            <ProjectIndex projects={others} firstNumber={2} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
