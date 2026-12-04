import type { CuratedProject, GithubRepo, Project } from "../types/project.ts";

export const GITHUB_USER = "thigaslps";

function normalizeUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Junta a lista curada (que manda na ordem e nos textos) com o que o GitHub
 * devolve. Repositórios fora da lista são ignorados; se o GitHub não responder,
 * cada projeto sai com o link derivado do nome e sem deploy.
 */
export function mergeProjects(
  curated: CuratedProject[],
  repos: GithubRepo[],
): Project[] {
  const byName = new Map(repos.map((repo) => [repo.name.toLowerCase(), repo]));

  return curated.map(({ liveUrl: liveOverride, ...project }) => {
    const repo = byName.get(project.repo.toLowerCase());

    return {
      ...project,
      repoUrl: repo?.html_url ?? `https://github.com/${GITHUB_USER}/${project.repo}`,
      liveUrl:
        liveOverride === undefined
          ? normalizeUrl(repo?.homepage)
          : normalizeUrl(liveOverride),
      language: repo?.language ?? null,
      pushedAt: repo?.pushed_at ?? null,
      stars: repo?.stargazers_count ?? 0,
    };
  });
}
