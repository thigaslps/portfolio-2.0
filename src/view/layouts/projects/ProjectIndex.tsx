"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Project } from "@/types/project";
import { Flip, ScrollTrigger, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import AppFrame from "@/view/components/appFrame/AppFrame";
import { pointerMovedRecently, trackPointerIntent } from "@/view/components/particleStage/pointerIntent";
import { stageController } from "@/view/components/particleStage/stageController";
import type { ProjectShapeId } from "@/view/components/particleStage/types";
import { useStageScene } from "@/view/components/particleStage/useStageScene";
import ApiTerminal from "./ApiTerminal";
import { Highlights, ProjectLinks, StackList, projectFacts } from "./ProjectMeta";
import SpellDemo from "./SpellDemo";

function ProjectMediaView({ project }: { project: Project }) {
  const { media } = project;
  if (media.type === "spellDemo") return <SpellDemo />;
  if (media.type === "terminal") return <ApiTerminal media={media} />;

  const image = media.images[0];
  return (
    <AppFrame title={media.url}>
      <Image
        src={image.src}
        alt={image.alt}
        width={image.width}
        height={image.height}
        sizes="(min-width: 1024px) 50vw, 100vw"
        className="block h-auto w-full"
      />
    </AppFrame>
  );
}

/**
 * Projetos 02 em diante, como um índice: um aberto por vez. A troca usa Flip
 * (os títulos deslizam para o novo lugar) e as partículas assumem a forma do
 * projeto em foco, no espaço livre à direita.
 */
export default function ProjectIndex({ projects, firstNumber }: { projects: Project[]; firstNumber: number }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<Flip.FlipState | null>(null);
  const [openRepo, setOpenRepo] = useState<string | null>(projects[0]?.repo ?? null);
  const openShape = useRef<ProjectShapeId>(projects[0]?.shape ?? "spellchecker");
  const hoverShape = useRef<ProjectShapeId | null>(null);

  useStageScene("lista", rootRef, () => ({
    shape: hoverShape.current ?? openShape.current,
    slot: slotRef.current,
  }));
  // O palco só troca a forma se a lista for a cena na tela.
  const showShape = () => stageController.invalidate("lista");
  useEffect(() => trackPointerIntent(), []);

  useGSAP(
    () => {
      const state = flipState.current;
      if (!state) return;
      flipState.current = null;

      const opened = rootRef.current?.querySelector<HTMLElement>("[data-open-details]");
      if (prefersReducedMotion()) {
        ScrollTrigger.refresh();
        return;
      }

      Flip.from(state, {
        duration: 0.8,
        ease: "brand",
        onComplete: () => ScrollTrigger.refresh(),
      });

      if (opened) {
        gsap.fromTo(
          opened.children,
          { autoAlpha: 0, y: 24 },
          { autoAlpha: 1, y: 0, duration: 0.8, delay: 0.1, stagger: 0.06, clearProps: "transform" },
        );
      }
    },
    { dependencies: [openRepo], scope: rootRef },
  );

  const toggle = (project: Project) => {
    const heads = rootRef.current?.querySelectorAll("[data-flip-id]");
    if (heads) flipState.current = Flip.getState(heads);
    const opening = openRepo !== project.repo;
    setOpenRepo(opening ? project.repo : null);
    if (opening) {
      openShape.current = project.shape;
      showShape();
    }
  };

  return (
    <div
      ref={rootRef}
      className="grid grid-cols-1 lg:grid-cols-12 lg:gap-6"
      onMouseLeave={() => {
        if (hoverShape.current === null) return;
        hoverShape.current = null;
        showShape();
      }}
    >
      <div className="border-t border-line lg:col-span-7">
        {projects.map((project, index) => {
          const open = openRepo === project.repo;
          const number = String(firstNumber + index).padStart(2, "0");
          const detailsId = `detalhes-${project.repo}`;
          const point = () => {
            if (hoverShape.current === project.shape) return;
            hoverShape.current = project.shape;
            showShape();
          };

          return (
            <article key={project.repo} className="border-b border-line" aria-labelledby={`titulo-${project.repo}`}>
              <h3>
                <button
                  type="button"
                  data-flip-id={project.repo}
                  aria-expanded={open}
                  aria-controls={detailsId}
                  onClick={() => toggle(project)}
                  // Só movimento real do mouse: conteúdo rolando por baixo do cursor não conta.
                  onPointerMove={(event) => {
                    if (event.pointerType === "mouse" && pointerMovedRecently()) point();
                  }}
                  onFocus={point}
                  className="group grid w-full grid-cols-[2.75rem_1fr_auto] items-baseline gap-x-3 py-7 text-left sm:grid-cols-[3.5rem_1fr_auto] sm:py-9"
                >
                  <span className="font-mono text-sm text-muted transition-colors duration-300 group-hover:text-signal">
                    {number}
                  </span>
                  <span
                    id={`titulo-${project.repo}`}
                    className="text-[clamp(2.1rem,4.6vw,4rem)] font-semibold leading-[0.95] tracking-[-0.04em] transition-transform duration-500 ease-brand group-hover:translate-x-2"
                  >
                    {project.title}
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative block h-4 w-4 self-center text-muted transition-colors group-hover:text-paper"
                  >
                    <span className="absolute left-0 top-1/2 h-px w-4 -translate-y-1/2 bg-current" />
                    <span
                      className={`absolute left-1/2 top-0 h-4 w-px -translate-x-1/2 bg-current transition-transform duration-500 ease-brand ${
                        open ? "scale-y-0" : "scale-y-100"
                      }`}
                    />
                  </span>
                  <span className="col-start-2 mt-3 text-[0.95rem] text-muted">
                    {project.kind} <span className="text-paper/40">·</span> {project.context}
                  </span>
                </button>
              </h3>

              <div
                id={detailsId}
                hidden={!open}
                data-open-details={open ? "" : undefined}
                className="pb-14 sm:pl-[calc(3.5rem+0.75rem)]"
              >
                <p className="max-w-2xl text-lg leading-relaxed text-paper/90">{project.summary}</p>
                <div className="mt-8">
                  <ProjectMediaView project={project} />
                </div>
                <div className="mt-10">
                  <Highlights items={project.highlights} />
                </div>
                <div className="mt-8 flex flex-col gap-6">
                  <StackList stack={project.stack} />
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <ProjectLinks project={project} />
                    <p className="label normal-case tracking-normal">{projectFacts(project)}</p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div ref={slotRef} aria-hidden="true" className="hidden lg:col-span-5 lg:block" />
    </div>
  );
}
