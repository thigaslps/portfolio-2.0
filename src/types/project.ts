import type { ProjectShapeId } from "@/view/components/particleStage/types";

export type ProjectImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
  device: "desktop" | "mobile";
};

export type ProjectLink = {
  label: string;
  url: string;
};

export type TerminalExchange = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  status: string;
  body: string;
};

export type ProjectMedia =
  | { type: "screens"; url: string; images: ProjectImage[] }
  | { type: "spellDemo" }
  | { type: "terminal"; baseUrl: string; exchanges: TerminalExchange[] };

/** O que o código decide sobre cada projeto: ordem, textos e visual. */
export type CuratedProject = {
  repo: string;
  title: string;
  kind: string;
  context: string;
  summary: string;
  highlights: string[];
  stack: string[];
  shape: ProjectShapeId;
  media: ProjectMedia;
  /** Links além do repositório e do deploy (ex.: pacote no npm). */
  links?: ProjectLink[];
  /** `null` esconde o deploy mesmo que o GitHub informe um; string força um endereço. */
  liveUrl?: string | null;
};

/** O recorte da resposta de `GET /users/{user}/repos` que o site usa. */
export type GithubRepo = {
  name: string;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  pushed_at: string | null;
  stargazers_count: number;
};

export type Project = Omit<CuratedProject, "liveUrl"> & {
  repoUrl: string;
  liveUrl: string | null;
  language: string | null;
  pushedAt: string | null;
  stars: number;
};
