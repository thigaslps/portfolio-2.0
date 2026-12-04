# Portfólio · Thiago Souza

## Visão

Site pessoal (thigasdev.vercel.app) para recrutadores: quem é o Thiago, os projetos com
prova real (prints, demo ao vivo, terminal) e como entrar em contato. Não é site de
freelancer: nada de "orçamento", "briefing" ou chamada de venda.

## Escopo

- Uma página: hero, projetos, "Do pixel ao banco" (stack), experiência, sobre, contato.
- Projetos curados em `src/data/projects.ts`, enriquecidos pela API do GitHub no servidor.
- Fora: inglês, blog, CMS, formulário com back-end.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript estrito, Tailwind CSS 3.4 + Sass,
GSAP 3.15 (ScrollSmoother, ScrollTrigger, SplitText, Flip, ScrambleText, DrawSVG,
CustomEase) com `@gsap/react`, three.js (Points + ShaderMaterial, sem pós-processamento), Font Awesome,
`spellchecker-real-time` (demo). Fontes via `next/font/google`: Geist, Geist Mono,
Instrument Serif.

## Estrutura

```
src/app/                 layout, página, globals.scss, imagens OG
src/data/                projects.ts (curadoria e ordem), profile.ts (contatos, nav)
src/lib/                 gsap.ts (plugins e helpers), github.ts, mergeProjects.ts (+ teste)
src/types/               tipos de projeto e da API do GitHub
src/view/components/     peças reutilizáveis (particleStage, smoothScroll, topBar, appFrame…)
src/view/layouts/<seção> uma pasta por seção da página
public/projects/         prints reais em WebP
docs/superpowers/        spec e plano do redesign
```

## Padrões de código

- Componentes em PascalCase, hooks `useX` em camelCase, pastas de seção em camelCase.
- Imports com alias `@/`. Componentes de seção são `"use client"`; `page.tsx` é servidor.
- Animação sempre via `@/lib/gsap` (registra plugins uma vez) e `useGSAP` com `scope`.
- Palco 3D: cada seção registra uma cena com `useStageScene(id, ref, ({ top }) => alvo)`.
  O alvo diz a forma e o espaço vazio reservado para ela (`slot`, um `div` `aria-hidden`
  que só aparece onde há espaço livre). O diretor (`director.ts`) escolhe a cena pela
  posição da página: vale a menor área que cruza o meio da tela, depois de um instante
  parada nela. As seções nunca mandam o palco trocar de forma; quando o alvo muda por
  outro motivo (hover, camada), avisam com `stageController.invalidate(id)`. Efeitos
  pontuais seguem por `stageController` (`shockwave`, `celebrate`, `setScatter`).
- Saltos de rolagem passam por `scrollToSection(id)`, que avisa o palco (evento
  `section-jump`) para ir direto à cena do destino.
- Hover que mexe no palco só conta com movimento real do mouse (`pointerMovedRecently`).
- Títulos com revelação por linha: `data-split data-reveal` + `useSplitReveal(ref)`.
- Erros de rede do GitHub não quebram a página: `getGithubRepos()` devolve `[]` e a URL do
  repositório é derivada do nome.
- Testes: `node --test` com type stripping (`src/**/*.test.ts`), para regra de dados.
- Comentários e textos em português do Brasil. Nunca usar travessão; usar hífen ou ponto.

## Padrões de UI

- Paleta (tailwind.config.ts): `ink` #0B0B0A (fundo), `ink-2`, `ink-3`, `paper` #EDEAE3
  (texto), `muted` #9A968D, `line` #2A2926, `signal` #FF5A1F (único acento).
- Tipografia: Geist para títulos enormes e texto; Instrument Serif itálico em uma palavra de
  destaque por título; Geist Mono para rótulos, datas e endpoints (`.label`).
- Classes base em `globals.scss`: `.wrap`, `.label`, `.btn`, `.btn-primary`, `.btn-ghost`,
  `.chip`, `.link-draw`, `.skip-link`.
- Movimento: ease da marca `brand` (0.16, 1, 0.3, 1); animar só `transform` e `opacity`;
  com `prefers-reduced-motion` tudo fica no estado final, sem smoother e sem formas 3D
  (só o nome e o céu parados).
- Céu: estrelas em profundidade (a câmera avança com a rolagem), luzes difusas bem fracas
  nas bordas e formas como constelações (poeira com aura + estrelas fortes ligadas por
  linhas que seguem os traços). Luz somada com cor pré-multiplicada. Forma nunca fica
  atrás de texto: sem espaço livre, só o céu.
- Alvos de toque com no mínimo 44px; foco visível com contorno `signal`.

## Modelo de dados

`CuratedProject` (repo, título, tipo, contexto, resumo, destaques, stack, forma de
partícula, mídia, links extras, `liveUrl`) + `GithubRepo` (html_url, homepage, language,
topics, pushed_at, stargazers_count) → `mergeProjects()` → `Project`. A ordem é a da
curadoria; repositório fora da lista não aparece.

## Integrações

- API do GitHub: `GET /users/thigaslps/repos`, no servidor, revalidação de 1 h.
  `GITHUB_API_KEY` opcional (só aumenta o limite de requisições), em `.env.local`.

## Comandos

```bash
npm run dev     # http://localhost:3000
npm run lint
npm test
npm run build
```

## Decisões

- 2026-12-03 · Redesign para recrutadores: um palco WebGL único (three.js) atrás do
  conteúdo; as partículas formam o nome no hero e mudam de forma por seção.
- 2026-12-03 · Ordem dos projetos: ChegowIA, spellchecker, API Kanban (GlobalParts),
  Task Manager (GlobalParts). `portfolio-2.0` e `Climate-System` ficam fora.
- 2026-12-03 · ChegowIA sem link de deploy (`liveUrl: null`) enquanto chegowia.com.br
  estiver fora do ar.
- 2026-12-03 · Busca do GitHub saiu do cliente (rota `/api/apiGithub` removida) para não
  expor proxy público com o token.
- 2026-12-03 · Lenis, framer-motion, tsparticles e react-hot-toast removidos; ScrollSmoother
  e o palco próprio substituem.
- 2026-12-03 · Brincadeiras do palco: clique = onda de choque, segurar = buraco negro
  (só em `[data-stage-play]`), digitar "thiago" = modo festa, copiar e-mail = comemoração.
- 2026-12-03 · Palco guiado por posição, não por eventos: com gatilhos por seção valia o
  último evento disparado, o que mostrava a forma errada e fora de hora. Um diretor único
  decide pela posição; saltos vão direto ao destino e o caminho é ignorado até a página
  parar.
- 2026-12-03 · Formas só em espaço vazio reservado (`slot`), nunca atrás de texto; a
  nebulosa de ruído foi trocada por luzes lisas nas bordas (a primeira versão parecia
  fumaça suja).
- 2026-12-03 · ScrollSmoother com `onFocusIn` recusando seções (`tabindex="-1"`): o foco
  que `scrollToSection` dá na seção fazia o smoother centralizá-la e parar até 1350px
  depois do começo dela.
