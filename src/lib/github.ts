import type { GithubRepo } from "@/types/project";
import { GITHUB_USER } from "./mergeProjects";

const REVALIDATE_SECONDS = 3600;

function isGithubRepo(value: unknown): value is GithubRepo {
  if (typeof value !== "object" || value === null) return false;
  const repo = value as Record<string, unknown>;
  return typeof repo.name === "string" && typeof repo.html_url === "string";
}

function pickRepo(repo: GithubRepo): GithubRepo {
  return {
    name: repo.name,
    html_url: repo.html_url,
    homepage: typeof repo.homepage === "string" ? repo.homepage : null,
    language: typeof repo.language === "string" ? repo.language : null,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    pushed_at: typeof repo.pushed_at === "string" ? repo.pushed_at : null,
    stargazers_count:
      typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
  };
}

/**
 * Lista os repositórios públicos no servidor, com cache de 1h. O token
 * (`GITHUB_API_KEY`) é opcional: só aumenta o limite de requisições. Qualquer
 * falha devolve lista vazia e a página segue com os dados curados.
 */
export async function getGithubRepos(): Promise<GithubRepo[]> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (process.env.GITHUB_API_KEY) {
    headers.Authorization = `Bearer ${process.env.GITHUB_API_KEY}`;
  }

  try {
    const response = await fetch(
      `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&type=owner`,
      {
        headers,
        next: { revalidate: REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(6000),
      },
    );

    if (!response.ok) {
      console.error(`[github] ${response.status} ao listar repositórios`);
      return [];
    }

    const data: unknown = await response.json();
    return Array.isArray(data) ? data.filter(isGithubRepo).map(pickRepo) : [];
  } catch (error) {
    console.error("[github] falha ao listar repositórios", error);
    return [];
  }
}
