# Thiago Souza · Portfólio

Site pessoal de desenvolvedor full stack, publicado em
[thigasdev.vercel.app](https://thigasdev.vercel.app).

- Partículas em three.js (shader próprio) que formam o nome, mudam de forma a cada seção e
  reagem ao cursor: clique gera uma onda de choque, segurar cria um buraco negro.
- Projetos curados em `src/data/projects.ts` e enriquecidos no servidor pela API do GitHub
  (linguagem, último push, estrelas), com revalidação de 1 hora.
- Demo ao vivo do [spellchecker-real-time](https://www.npmjs.com/package/spellchecker-real-time)
  e terminal animado com as chamadas reais da API Kanban.
- GSAP com ScrollSmoother, ScrollTrigger, SplitText, Flip, ScrambleText e DrawSVG.
  Com `prefers-reduced-motion`, tudo fica parado no estado final.

## Rodando

```bash
npm install
npm run dev      # http://localhost:3000
```

Opcional: `GITHUB_API_KEY` em `.env.local` aumenta o limite de requisições à API do GitHub.
Sem ele, o site funciona com os dados curados.

```bash
npm run lint
npm test         # regras de junção dos projetos (node --test)
npm run build
```

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS, Sass, GSAP 3.15, three.js.
