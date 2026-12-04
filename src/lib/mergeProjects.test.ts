import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeProjects } from "./mergeProjects.ts";
import type { CuratedProject, GithubRepo } from "../types/project.ts";

function curated(repo: string, extra: Partial<CuratedProject> = {}): CuratedProject {
  return {
    repo,
    title: repo,
    kind: "kind",
    context: "context",
    summary: "summary",
    highlights: [],
    stack: [],
    shape: "spellchecker",
    media: { type: "spellDemo" },
    ...extra,
  };
}

function repo(name: string, extra: Partial<GithubRepo> = {}): GithubRepo {
  return {
    name,
    html_url: `https://github.com/thigaslps/${name}`,
    homepage: null,
    language: "TypeScript",
    topics: [],
    pushed_at: "2026-11-01T00:00:00Z",
    stargazers_count: 2,
    ...extra,
  };
}

const order = [
  "chegowia-platform",
  "spellchecker",
  "apiTaskManagerGlobalParts",
  "taskManagerGlobalParts",
];

test("mantém a ordem curada, qualquer que seja a ordem da API", () => {
  const repos = [...order].reverse().map((name) => repo(name));
  const result = mergeProjects(order.map((name) => curated(name)), repos);
  assert.deepEqual(
    result.map((project) => project.repo),
    order,
  );
});

test("repositórios fora da lista curada não aparecem", () => {
  const repos = [repo("Climate-System"), repo("portfolio-2.0"), repo("spellchecker")];
  const result = mergeProjects([curated("spellchecker")], repos);
  assert.deepEqual(
    result.map((project) => project.repo),
    ["spellchecker"],
  );
});

test("sem resposta da API, usa a URL derivada e não inventa deploy", () => {
  const [project] = mergeProjects([curated("spellchecker")], []);
  assert.equal(project.repoUrl, "https://github.com/thigaslps/spellchecker");
  assert.equal(project.liveUrl, null);
  assert.equal(project.language, null);
  assert.equal(project.pushedAt, null);
  assert.equal(project.stars, 0);
});

test("homepage vazia vira null e homepage sem protocolo ganha https", () => {
  const [empty, bare] = mergeProjects(
    [curated("a"), curated("b")],
    [repo("a", { homepage: "  " }), repo("b", { homepage: "exemplo.com.br" })],
  );
  assert.equal(empty.liveUrl, null);
  assert.equal(bare.liveUrl, "https://exemplo.com.br");
});

test("liveUrl null na lista curada esconde o deploy informado pelo GitHub", () => {
  const [project] = mergeProjects(
    [curated("chegowia-platform", { liveUrl: null })],
    [repo("chegowia-platform", { homepage: "https://chegowia.com.br" })],
  );
  assert.equal(project.liveUrl, null);
});

test("nome do repositório casa sem diferenciar maiúsculas", () => {
  const [project] = mergeProjects(
    [curated("SpellChecker")],
    [repo("spellchecker", { stargazers_count: 7, language: "TypeScript" })],
  );
  assert.equal(project.stars, 7);
  assert.equal(project.language, "TypeScript");
  assert.equal(project.repoUrl, "https://github.com/thigaslps/spellchecker");
});
