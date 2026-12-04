# Redesign do portfólio para recrutadores · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o portfólio em uma apresentação para recrutadores, com projetos curados + GitHub no servidor, partículas Three.js interativas e motion GSAP.

**Architecture:** `page.tsx` vira server component que busca os repos (cache 1h) e mescla com a lista curada; seções client usam GSAP (registrado uma vez em `src/lib/gsap.ts`) e conversam com um palco WebGL fixo por um controlador singleton (`stageController`).

**Tech Stack:** Next 16, React 19, TypeScript estrito, Tailwind 3, GSAP 3.15 (+ plugins), three, Font Awesome.

**Spec:** `docs/superpowers/specs/2026-12-03-portfolio-redesign-design.md`

## Global Constraints

- Ordem dos projetos: `chegowia-platform`, `spellchecker`, `apiTaskManagerGlobalParts`, `taskManagerGlobalParts`.
- Sem `Climate-System` e sem `portfolio-2.0` na lista.
- Textos em PT-BR, voltados a recrutador; nada de "orçamento"; sem fatos inventados; sem travessão longo.
- Componentes em PascalCase dentro de `src/view/components/<camelCase>/` e `src/view/layouts/<camelCase>/`.
- Animar só `transform`/`opacity` (e atributos de SVG/uniforms); `prefers-reduced-motion` = estado final.
- Sem dependências além das listadas no spec.

## Review Focus

- GitHub fora do ar, sem token ou com rate limit → página renderiza com dados curados e URL derivada (teste em Task 2).
- Repo ausente na resposta da API → card renderiza sem link de deploy (teste em Task 2).
- WebGL indisponível → nada quebra, canvas some, conteúdo legível (try/catch na criação do renderer, Task 3).
- 320 a 390px com palavras longas (`apiTaskManagerGlobalParts`) → sem overflow horizontal (checagem `scrollWidth` na Task 10).
- Links âncora da nav com ScrollSmoother → rolam até a seção certa e mantêm foco por teclado (Task 4, checado na Task 10).

---

### Task 1: Fundação (deps, fontes, tokens, GSAP, smooth scroll)

**Files:**
- Modify: `package.json`, `tailwind.config.ts`, `src/app/globals.scss`, `src/app/layout.tsx`
- Create: `src/lib/gsap.ts`, `src/view/components/smoothScroll/SmoothScroll.tsx`
- Delete: `src/view/components/LenisWrapper/LenisWrapper.tsx`, `src/view/components/particles/Particles.tsx`

**Interfaces:**
- Produces: `src/lib/gsap.ts` exporta `gsap`, `ScrollTrigger`, `ScrollSmoother`, `SplitText`, `Flip`, `useGSAP`, `prefersReducedMotion(): boolean`, ease `"brand"`.
- Produces: `<SmoothScroll>` com `#smooth-wrapper > #smooth-content`; `scrollToSection(id: string): void`.

- [ ] `npm i gsap@^3.15 three spellchecker-real-time && npm i -D @types/three && npm rm framer-motion lenis react-particles tsparticles-slim react-hot-toast`
- [ ] Fontes Geist, Geist Mono, Instrument Serif via `next/font/google` como variáveis CSS; tokens novos no Tailwind (`ink`, `paper`, `muted`, `line`, `signal`).
- [ ] `npm run build` → sucesso. Commit `chore: atualiza dependências e base visual do redesign`.

### Task 2: Dados dos projetos + GitHub no servidor

**Files:**
- Create: `src/data/projects.ts`, `src/lib/github.ts`, `src/lib/mergeProjects.ts`, `src/lib/mergeProjects.test.ts`
- Delete: `src/app/api/apiGithub/route.ts`

**Interfaces:**
- Produces: `type CuratedProject = { repo: string; title: string; kind: string; summary: string; highlights: string[]; stack: string[]; shape: ShapeId; year: string }`
- Produces: `type GithubRepo = { name: string; html_url: string; homepage: string | null; language: string | null; topics: string[]; pushed_at: string; stargazers_count: number }`
- Produces: `mergeProjects(curated: CuratedProject[], repos: GithubRepo[]): Project[]` onde `Project = CuratedProject & { repoUrl: string; liveUrl: string | null; language: string | null; pushedAt: string | null; stars: number }`
- Produces: `getGithubRepos(): Promise<GithubRepo[]>` (revalidate 3600, token opcional, `[]` em erro)

- [ ] Teste (`node --test src/lib/mergeProjects.test.ts`): mantém a ordem curada; repo ausente → `repoUrl = https://github.com/thigaslps/<repo>`, `liveUrl = null`; `homepage` vazio → `null`; repos extras (`Climate-System`) não aparecem.
- [ ] Rodar → FAIL; implementar; rodar → PASS. Commit `feat: lista curada de projetos com dados do GitHub no servidor`.

### Task 3: Palco de partículas (Three.js)

**Files:**
- Create: `src/view/components/particleStage/ParticleStage.tsx`, `shapes.ts`, `shaders.ts`, `stageController.ts`

**Interfaces:**
- Produces: `type ShapeId = "name" | "scatter" | "interface" | "api" | "database" | "deploy" | "chegowia" | "spellchecker" | "apiTask" | "taskManager" | "contact"`
- Produces: `stageController.morphTo(shape: ShapeId, opts?: { duration?: number })`, `.scrub(from: ShapeId, to: ShapeId, t: number)`, `.setLayout(layout: { x: number; scale: number; opacity: number })`, `.shockwave(clientX: number, clientY: number)`, `.party(on: boolean)`
- Comandos chegando antes do palco montar são guardados e aplicados quando ele monta.

- [ ] Gerador de formas determinístico (seed) para N pontos; texto amostrado em canvas 2D.
- [ ] Shader com morph escalonado por `aRandom`, ruído ocioso, repulsão do cursor, onda de choque, pontos redondos aditivos.
- [ ] N = 24000 (≥ 768px) / 9000; DPR ≤ 1.75; pausa com aba oculta; falha de WebGL → não renderiza.
- [ ] Verificação: screenshot headless mostra o nome em partículas. Commit `feat: palco de partículas em three.js`.

### Task 4: Nav + Hero

- Create: `src/view/components/topBar/Topbar.tsx` (reescrito), `src/view/layouts/home/HomePage.tsx` (reescrito)
- [ ] Nav fixa fora do smoother; links usam `scrollToSection`; menu mobile acessível (`aria-expanded`, Esc fecha).
- [ ] Hero: SplitText com máscara de linhas, clique no hero → `stageController.shockwave`. Commit.

### Task 5: Projetos

- Create: `src/view/layouts/projects/Projects.tsx` (reescrito), `FeaturedProject.tsx`, `ProjectRow.tsx`, `SpellDemo.tsx`, `ApiTerminal.tsx`; `public/projects/*.webp`
- [ ] Capturar prints reais (headless) de chegowia.com.br e do Task Manager rodando local.
- [ ] Hover/foco em linha → `morphTo(project.shape)`; clique expande com `Flip`.
- [ ] `SpellDemo` importa `spellchecker-real-time` sob demanda quando entra na viewport. Commit.

### Task 6: Do pixel ao banco

- Create: `src/view/layouts/fullStack/FullStack.tsx`
- [ ] Pin + scrub com 4 etapas → `stageController.scrub("interface"→"api"→"database"→"deploy")`; texto de cada etapa com a stack. Commit.

### Task 7: Experiência

- Modify: `src/view/layouts/experience/Experience.tsx`
- [ ] Linha SVG com DrawSVG scrub; datas com ScrambleText ao entrar. Commit.

### Task 8: Sobre + Contato + easter egg

- Modify: `src/view/layouts/about/About.tsx`, `src/view/layouts/footer/Footer.tsx`
- [ ] Contato → `morphTo("contact")`; copiar e-mail com feedback; digitar "thiago" → `party(true)` por alguns segundos. Commit.

### Task 9: Limpeza e documentação

- [ ] Remover assets e seções sem uso (`Services`, `MyStack`, `public/techs`, `iconsAnimated`, PNG de ícones, `.playwright-mcp/`), adicionar `.playwright-mcp` ao `.gitignore`.
- [ ] Metadata para recrutador + Open Graph; `CLAUDE.md` do projeto; README. Commit.

### Task 10: QA e entrega

- [ ] `npm run lint` e `npm run build` limpos.
- [ ] Script Playwright headless: 390px e 1440px, normal e `reducedMotion: "reduce"`; screenshots; `document.documentElement.scrollWidth <= innerWidth`; zero erros no console.
- [ ] `/code-review` e correções; `npm run dev` e link para o Thiago.
