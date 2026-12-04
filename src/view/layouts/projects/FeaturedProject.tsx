"use client";

import Image from "next/image";
import { useRef } from "react";
import type { Project } from "@/types/project";
import AppFrame from "@/view/components/appFrame/AppFrame";
import { useStageScene } from "@/view/components/particleStage/useStageScene";
import { Highlights, ProjectLinks, StackList, projectFacts } from "./ProjectMeta";

/** O case principal: texto à esquerda, painel e loja (celular) à direita. */
export default function FeaturedProject({ project }: { project: Project }) {
  const slotRef = useRef<HTMLDivElement>(null);
  // O balão de conversa ocupa o espaço que sobra embaixo dos prints.
  useStageScene("chegowia", slotRef, () => ({ shape: "chegowia", slot: slotRef.current }));

  const screens = project.media.type === "screens" ? project.media : null;
  const desktop = screens?.images.find((image) => image.device === "desktop");
  const mobile = screens?.images.find((image) => image.device === "mobile");
  const headingId = `projeto-${project.repo}`;

  return (
    <article aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-5">
        <p className="label">
          <span className="text-signal">01</span> · {project.context}
        </p>
        <p className="label normal-case tracking-normal">{projectFacts(project)}</p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col lg:col-span-5">
          <h3
            id={headingId}
            className="text-[clamp(3.5rem,9vw,8.5rem)] font-semibold leading-[0.85] tracking-[-0.05em]"
          >
            {project.title}
          </h3>
          <p className="mt-4 font-serif text-2xl italic text-muted">{project.kind}</p>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-paper/90">{project.summary}</p>

          <div className="mt-10 border-t border-line pt-8">
            <Highlights items={project.highlights} />
          </div>

          <div className="mt-10 flex flex-col gap-6">
            <StackList stack={project.stack} />
            <ProjectLinks project={project} />
          </div>
        </div>

        {screens && desktop ? (
          <div className="flex flex-col lg:col-span-7">
            <div className="relative pb-20 lg:pb-28 lg:pl-8">
              <AppFrame title={screens.url}>
                <Image
                  src={desktop.src}
                  alt={desktop.alt}
                  width={desktop.width}
                  height={desktop.height}
                  sizes="(min-width: 1024px) 55vw, 100vw"
                  className="block h-auto w-full"
                />
              </AppFrame>
  
              {mobile ? (
                <div
                  data-speed="1.1"
                  className="absolute -bottom-2 right-3 w-[34%] max-w-[260px] rounded-[1.9rem] border border-line bg-ink p-1.5 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.95)] lg:-left-6 lg:right-auto lg:w-[30%]"
                >
                  <div className="overflow-hidden rounded-[1.5rem]">
                    <Image
                      src={mobile.src}
                      alt={mobile.alt}
                      width={mobile.width}
                      height={mobile.height}
                      sizes="260px"
                      className="block aspect-[9/16] h-auto w-full object-cover object-top"
                    />
                  </div>
                </div>
              ) : null}
            </div>
            <div ref={slotRef} aria-hidden="true" className="hidden min-h-0 flex-1 lg:block" />
          </div>
        ) : null}
      </div>
    </article>
  );
}
