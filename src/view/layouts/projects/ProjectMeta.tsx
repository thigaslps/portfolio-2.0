import type { Project } from "@/types/project";
import ArrowIcon from "@/view/components/icons/ArrowIcon";

const monthYear = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

/** "TypeScript · atualizado em nov. de 2026", com o que o GitHub informou. */
export function projectFacts(project: Project): string {
  const facts: string[] = [];
  if (project.language) facts.push(project.language);
  if (project.pushedAt) facts.push(`atualizado em ${monthYear.format(new Date(project.pushedAt))}`);
  if (project.stars > 0) facts.push(`${project.stars} ★`);
  return facts.join(" · ");
}

export function ProjectLinks({ project }: { project: Project }) {
  const links = [
    { label: "Código no GitHub", url: project.repoUrl },
    ...(project.liveUrl ? [{ label: "Ver no ar", url: project.liveUrl }] : []),
    ...(project.links ?? []),
  ];

  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-2">
      {links.map((link) => (
        <li key={link.url}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-draw inline-flex min-h-11 items-center gap-1.5 text-[0.95rem] text-paper"
          >
            {link.label}
            <ArrowIcon className="h-3 w-3 text-muted" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function StackList({ stack }: { stack: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Tecnologias">
      {stack.map((item) => (
        <li key={item} className="chip">
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Highlights({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {items.map((item) => (
        <li key={item} className="grid grid-cols-[1rem_1fr] gap-3 text-[0.975rem] leading-relaxed text-paper/85">
          <span aria-hidden="true" className="mt-[0.7em] h-px w-3 bg-signal" />
          {item}
        </li>
      ))}
    </ul>
  );
}
