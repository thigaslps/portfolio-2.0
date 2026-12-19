import Image from "next/image";
import type { ReactNode } from "react";
import type { Project, ProjectMedia } from "@/types/project";
import ArrowIcon from "@/view/components/icons/ArrowIcon";
import { projectFacts } from "@/view/layouts/projects/ProjectMeta";

/** Destaques por projeto: no celular, cinco viravam uma parede de texto. */
const HIGHLIGHTS = 3;

/** Moldura de janela, como a da versão 3D, nas cores da leve. */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-lite-seam bg-lite-night-2 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
      <div className="flex h-8 items-center gap-3 border-b border-lite-seam px-3.5">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
        </span>
        <span className="truncate font-mono text-[0.68rem] text-lite-dust">{title}</span>
      </div>
      {children}
    </div>
  );
}

function Screens({ media }: { media: Extract<ProjectMedia, { type: "screens" }> }) {
  const desktop = media.images.find((image) => image.device === "desktop") ?? media.images[0];
  if (!desktop) return null;
  const mobile = media.images.find((image) => image.device === "mobile");

  return (
    <div className={`relative w-full ${mobile ? "pb-12 sm:pb-16" : ""}`}>
      <Frame title={media.url}>
        <div className="overflow-hidden">
          <Image
            src={desktop.src}
            alt={desktop.alt}
            width={desktop.width}
            height={desktop.height}
            sizes="(min-width: 1024px) 52vw, 100vw"
            className="block h-auto w-full transition-transform duration-700 ease-brand group-hover:scale-[1.025]"
          />
        </div>
      </Frame>
      {mobile ? (
        <div className="absolute bottom-0 right-3 w-[31%] max-w-[210px] rounded-[1.6rem] border border-lite-seam bg-lite-night p-1.5 shadow-[0_30px_70px_-25px_rgba(0,0,0,0.95)] sm:right-6">
          <div className="overflow-hidden rounded-[1.2rem]">
            <Image
              src={mobile.src}
              alt={mobile.alt}
              width={mobile.width}
              height={mobile.height}
              sizes="210px"
              className="block aspect-[9/17] h-auto w-full object-cover object-top"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A correção da biblioteca, parada: o que foi digitado e o que ficou depois do espaço. */
function SpellExample() {
  const fixed = "text-lite-amber underline decoration-lite-amber/50 decoration-2 underline-offset-[6px]";
  return (
    <Frame title="spellchecker-real-time">
      <div className="flex flex-col gap-6 p-5 sm:p-8">
        <div>
          <p className="text-sm text-lite-dust">Digitado</p>
          <p className="mt-2 text-xl text-lite-sand/55 sm:text-2xl">voce nao precisa de acentuacao aqui</p>
        </div>
        <div className="h-px bg-lite-seam" />
        <div>
          <p className="text-sm text-lite-dust">Corrigido a cada espaço, sem API</p>
          <p className="mt-2 text-xl leading-relaxed sm:text-2xl">
            <span className={fixed}>você</span> <span className={fixed}>não</span> precisa de{" "}
            <span className={fixed}>acentuação</span> aqui
          </p>
        </div>
      </div>
    </Frame>
  );
}

const METHOD_COLORS = {
  GET: "text-sky-300",
  POST: "text-emerald-300",
  PUT: "text-lite-amber",
  DELETE: "text-rose-300",
} as const;

/** As chamadas reais da API, como estão na versão 3D (lá elas são digitadas). */
function Terminal({ media }: { media: Extract<ProjectMedia, { type: "terminal" }> }) {
  return (
    <Frame title={`terminal · ${media.baseUrl}`}>
      <div
        role="region"
        aria-label="Exemplos de chamadas à API"
        tabIndex={0}
        data-lenis-prevent
        className="max-h-[26rem] overflow-auto p-4 font-mono text-[0.78rem] leading-relaxed sm:p-5 sm:text-[0.82rem]"
      >
        {media.exchanges.map((exchange) => (
          <div key={`${exchange.method}${exchange.path}`} className="mb-4 last:mb-0">
            <p className="break-all">
              <span className="text-lite-amber">$ </span>
              curl -X <span className={METHOD_COLORS[exchange.method]}>{exchange.method}</span> {media.baseUrl}
              {exchange.path}
            </p>
            <p className="text-emerald-400/90">{exchange.status}</p>
            <pre className="whitespace-pre-wrap break-words text-lite-dust">{exchange.body}</pre>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Visual({ project }: { project: Project }) {
  const { media } = project;
  if (media.type === "spellDemo") return <SpellExample />;
  if (media.type === "terminal") return <Terminal media={media} />;
  return <Screens media={media} />;
}

function LiteProject({ project }: { project: Project }) {
  const headingId = `projeto-${project.repo}`;
  const facts = projectFacts(project);
  const links = [
    { label: "Código no GitHub", url: project.repoUrl },
    ...(project.liveUrl ? [{ label: "Ver no ar", url: project.liveUrl }] : []),
    ...(project.links ?? []),
  ];

  return (
    <article
      aria-labelledby={headingId}
      className="group grid grid-cols-1 overflow-hidden rounded-[1.75rem] border border-lite-seam bg-lite-night-2 lg:grid-cols-12"
    >
      <div className="lite-canvas flex items-center p-4 sm:p-8 lg:col-span-7 lg:p-12">
        <Visual project={project} />
      </div>

      <div className="flex flex-col gap-6 border-t border-lite-seam p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0 lg:p-10">
        <div>
          <p className="text-sm font-medium text-lite-amber">{project.context}</p>
          <h3 id={headingId} className="mt-2 font-display text-[clamp(2.75rem,6vw,4.25rem)] uppercase leading-[0.92]">
            {project.title}
          </h3>
          <p className="mt-3 text-lite-dust">{project.kind}</p>
        </div>

        <p className="text-[1.05rem] leading-relaxed text-lite-sand/90">{project.summary}</p>

        <ul className="flex flex-col gap-3">
          {project.highlights.slice(0, HIGHLIGHTS).map((item) => (
            <li
              key={item}
              className="grid grid-cols-[0.75rem_1fr] gap-3 text-[0.95rem] leading-relaxed text-lite-sand/80"
            >
              <span aria-hidden="true" className="mt-[0.6em] h-1.5 w-1.5 rotate-45 bg-lite-amber" />
              {item}
            </li>
          ))}
        </ul>

        <ul className="flex flex-wrap gap-2" aria-label="Tecnologias">
          {project.stack.map((item) => (
            <li
              key={item}
              className="rounded-full border border-lite-seam bg-lite-night px-3 py-1 font-mono text-xs text-lite-sand/85"
            >
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-col gap-3 border-t border-lite-seam pt-5">
          {facts ? <p className="font-mono text-xs text-lite-dust">{facts}</p> : null}
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-draw inline-flex min-h-11 items-center gap-1.5 text-[0.95rem] text-lite-sand"
                >
                  {link.label}
                  <ArrowIcon className="h-3 w-3 text-lite-amber" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

export default function LiteProjects({ projects }: { projects: Project[] }) {
  return (
    <section id="projetos" tabIndex={-1} aria-labelledby="projetos-titulo" className="py-[clamp(5rem,14vh,9rem)]">
      <div className="wrap">
        <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
          <h2
            id="projetos-titulo" data-lite-title
            className="font-display text-[clamp(3.75rem,13vw,9rem)] uppercase leading-[0.86] md:col-span-7"
          >
            Projetos
          </h2>
          <p className="max-w-md text-lg leading-relaxed text-lite-dust md:col-span-5 md:justify-self-end">
            Um SaaS completo, uma biblioteca publicada no npm e um desafio técnico full stack em Java e Next.js. Todos
            com código aberto no GitHub.
          </p>
        </header>

        <div className="mt-12 flex flex-col gap-6 md:mt-16 lg:gap-8">
          {projects.map((project) => (
            <LiteProject key={project.repo} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}
