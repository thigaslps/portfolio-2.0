"use client";

import Image from "next/image";
import { useRef } from "react";
import type { Project } from "@/types/project";
import AppFrame from "@/view/components/appFrame/AppFrame";
import Glint from "@/view/components/stage/Glint";
import { useStagePrint } from "@/view/components/stage/useStagePrint";
import { useStageScene } from "@/view/components/stage/useStageScene";
import ApiTerminal from "./ApiTerminal";
import { Highlights, ProjectLinks, StackList, projectFacts } from "./ProjectMeta";
import SpellDemo from "./SpellDemo";

/** Prints (painel e, se houver, a loja no celular por cima), demo ao vivo ou terminal. */
function ProjectMedia({ project }: { project: Project }) {
  const { media } = project;
  if (media.type === "spellDemo") return <SpellDemo />;
  if (media.type === "terminal") return <ApiTerminal media={media} />;
  return <ScreenPrints media={media} />;
}

/** Print do painel (desenhado pelo palco, ondulando com a rolagem) e o da loja no celular. */
function ScreenPrints({ media }: { media: Extract<Project["media"], { type: "screens" }> }) {
  const printRef = useRef<HTMLDivElement>(null);
  useStagePrint(printRef);
  const desktop = media.images.find((image) => image.device === "desktop") ?? media.images[0];
  if (!desktop) return null;
  const mobile = media.images.find((image) => image.device === "mobile");
  return (
    <div className={mobile ? "relative pb-16 lg:pb-20 lg:pl-8" : "relative"}>
      <AppFrame title={media.url}>
        {/* Raio de baixo da moldura (rounded-xl menos a borda), para o canvas recortar igual. */}
        <div
          ref={printRef}
          data-gl-print
          data-gl-radius="0 0 11 11"
          data-gl-layers={
            desktop.layers ? JSON.stringify({ w: desktop.width, h: desktop.height, l: desktop.layers }) : undefined
          }
        >
          <Image
            src={desktop.src}
            alt={desktop.alt}
            width={desktop.width}
            height={desktop.height}
            sizes="(min-width: 1024px) 55vw, 100vw"
            className="block h-auto w-full"
          />
        </div>
      </AppFrame>
      {mobile ? (
        <div
          data-speed="1.08"
          className="absolute -bottom-2 right-3 w-[34%] max-w-[240px] rounded-[1.9rem] border border-line bg-ink p-1.5 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.95)] lg:-left-4 lg:right-auto lg:w-[28%]"
        >
          <div className="overflow-hidden rounded-[1.5rem]">
            <Image
              src={mobile.src}
              alt={mobile.alt}
              width={mobile.width}
              height={mobile.height}
              sizes="240px"
              className="block aspect-[9/16] h-auto w-full object-cover object-top"
            />
          </div>
          <Glint />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Um projeto como capítulo: título grande e o objeto 3D dele lado a lado, e
 * embaixo a prova (prints, demo ou terminal) com os destaques e a stack.
 */
export default function ProjectChapter({ project, number }: { project: Project; number: number }) {
  const rootRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useStageScene(project.shape, rootRef, () => ({ station: project.shape, slot: slotRef.current, maxFrac: 0.62 }));
  const headingId = `projeto-${project.repo}`;
  const first = number === 1;

  return (
    <article ref={rootRef} aria-labelledby={headingId} className={first ? "" : "mt-[clamp(6rem,16vh,11rem)]"}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-5">
        <p className="label">
          <span className="text-signal">{String(number).padStart(2, "0")}</span> ·{" "}
          <span data-scramble-in>{project.context}</span>
        </p>
        <p className="label normal-case tracking-normal">{projectFacts(project)}</p>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7 lg:py-10">
          <h3
            id={headingId}
            data-split
            data-reveal
            className={`font-semibold leading-[0.88] tracking-[-0.05em] ${
              first ? "text-[clamp(3.25rem,9vw,8.5rem)]" : "text-[clamp(2.75rem,7vw,6.5rem)]"
            }`}
          >
            {project.title}
          </h3>
          <p className="mt-4 font-serif text-2xl italic text-muted">{project.kind}</p>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-paper/90">{project.summary}</p>
        </div>
        {/* Espaço do objeto 3D do projeto. */}
        <div
          ref={slotRef}
          aria-hidden="true"
          className="mt-6 h-[min(19rem,62svh)] sm:h-[min(24rem,62svh)] lg:col-span-5 lg:mt-0 lg:h-auto lg:min-h-[26rem]"
        />
      </div>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <ProjectMedia project={project} />
        </div>
        <div className="flex flex-col gap-8 lg:col-span-5 lg:pl-6">
          <Highlights items={project.highlights} />
          <StackList stack={project.stack} />
          <ProjectLinks project={project} />
        </div>
      </div>
    </article>
  );
}
