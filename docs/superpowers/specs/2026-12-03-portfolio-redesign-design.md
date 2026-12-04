# Redesign do portfólio para recrutadores

Data: 2026-12-03 · Status: aprovado

## Intenção

O portfólio deixa de vender serviço de freelancer e passa a apresentar o Thiago como
desenvolvedor full stack para recrutadores e tech leads. Em 30 segundos a pessoa precisa
entender quem ele é, o nível, a stack e ver provas reais; depois, ir para LinkedIn, GitHub
ou e-mail. O site em si também é prova técnica: motion e 3D fora da curva, sem atrapalhar
a leitura.

## Objetivos

- Projetos nesta ordem: ChegowIA (`chegowia-platform`), `spellchecker`,
  `apiTaskManagerGlobalParts`, `taskManagerGlobalParts`. Sem `Climate-System` e sem
  `portfolio-2.0`.
- Lista curada no código + dados do GitHub buscados no servidor, com cache e fallback.
- Layout impecável em 390px e 1440px, acessível, com `prefers-reduced-motion` respeitado.
- Partículas 3D (Three.js) como linguagem visual do site, com brincadeiras interativas.
- GSAP 3.15 com plugins: ScrollSmoother, ScrollTrigger, SplitText, Flip, ScrambleText,
  DrawSVG, CustomEase.

## Não objetivos

- Versão em inglês, blog, CMS, formulário de contato com back-end.
- Tailwind v4 ou troca de framework.

## Antiobjetivos (falha mesmo funcionando)

- Preloader que segura o recrutador; texto ilegível atrás das partículas.
- Métricas ou fatos inventados nos textos.
- Página travando em notebook comum ou celular médio.
- Linguagem de freelancer ("orçamento", "seu negócio").

## Abordagens consideradas

1. **Um palco WebGL fixo com partículas que mudam de forma por seção (escolhida).**
   Um único canvas atrás do conteúdo; as partículas formam o nome, explicam o "full stack"
   (interface → API → banco → deploy), viram o símbolo de cada projeto no hover e um "@" no
   contato. Um só renderer, custo previsível, e o 3D tem função (explicar e reagir).
2. WebGL só nos projetos (planos com distorção sobre prints). Exige prints bons dos quatro
   projetos; dois não têm interface pública. Fica sem a narrativa do full stack.
3. Sem Three.js, só GSAP e CSS. Mais leve, mas contraria o pedido explícito.

## Conteúdo e ordem das seções

1. **Hero:** partículas formam "THIAGO SOUZA"; cursor repele, clique gera onda de choque.
   Texto: "Desenvolvedor Full Stack", frase de posicionamento, empresas atuais, links
   (Projetos, LinkedIn, GitHub, e-mail).
2. **Projetos:**
   - 01 ChegowIA: case de destaque com prints reais (capturados de chegowia.com.br) e
     arquitetura tirada do README (multiempresa com Prisma extension, WhatsApp Cloud API,
     IA atrás de interface `AIProvider`, Stripe, WebSocket).
   - 02 spellchecker: demo ao vivo usando o pacote `spellchecker-real-time`, carregado
     sob demanda.
   - 03 API GlobalParts: terminal animado com os endpoints reais (Java 21, Spring Boot 4,
     JPA, MySQL), apresentado como desafio técnico.
   - 04 Task Manager GlobalParts: prints reais rodando front + API localmente.
   - Hover/foco em cada projeto muda a forma das partículas; clique expande detalhes
     com Flip.
3. **Do pixel ao banco:** seção fixa (pin) com scroll scrub; partículas viram janela de
   navegador → grafo de API → cilindros de banco → globo de deploy, cada etapa com a
   stack usada.
4. **Experiência:** Simplex Analytics, ForeLegal, X Software House; linha do tempo
   desenhada com DrawSVG, datas com ScrambleText.
5. **Sobre:** foto `profile-photo.png` e bio curta voltada a recrutador.
6. **Contato:** partículas formam "@"; e-mail (copiar), LinkedIn, GitHub, WhatsApp
   secundário. Easter egg: digitar "thiago" ativa um modo festa nas partículas.

## Direção visual

- Fundo quase preto quente, texto cor de papel, um único acento laranja-avermelhado
  (evolução do laranja atual `#F5A623`).
- Tipografia: Geist (títulos enormes e texto), Instrument Serif itálico em palavras de
  destaque, Geist Mono para datas, tags e endpoints. Via `next/font/google`.
- Ícones: Font Awesome (já no projeto), inclusive marcas (GitHub, LinkedIn, WhatsApp).

## Dados dos projetos

- `src/data/projects.ts`: ordem, títulos, textos, stack, forma de partícula, mídia.
- `src/lib/github.ts`: busca `users/thigaslps/repos?per_page=100` no servidor com
  revalidação de 1h; token `GITHUB_API_KEY` opcional; em falha retorna lista vazia e a
  página usa os dados curados (URL do repo derivada do nome).
- Campos usados do GitHub: `html_url`, `homepage`, `language`, `topics`, `pushed_at`,
  `stargazers_count`.
- Remove a rota `/api/apiGithub` e o fetch no cliente (evita proxy público com o token).

## Motion e 3D

- Palco: `three` com `Points` + `ShaderMaterial`; atributos `aFrom`/`aTo`/`aRandom`,
  uniform de morph com atraso por partícula; repulsão do cursor e onda de choque no
  shader; ~24k partículas no desktop, ~9k no celular; DPR limitado; render pausa com a
  aba oculta.
- Controle por seção via ScrollTrigger (forma alvo, posição do grupo, opacidade).
- ScrollSmoother substitui o Lenis (desligado com movimento reduzido); nav e canvas
  ficam fora do wrapper.
- SplitText com máscara de linhas nos títulos; ScrambleText em datas/tags; DrawSVG na
  linha do tempo; Flip na expansão dos projetos; uma CustomEase da marca.
- Movimento reduzido: sem smoother, sem loop de render (um frame estático do nome no
  hero), conteúdo no estado final.

## Dependências

- Adiciona: `three`, `@types/three`, `spellchecker-real-time`.
- Atualiza: `gsap` 3.12 → 3.15.
- Remove: `framer-motion`, `lenis`, `react-particles`, `tsparticles-slim`,
  `react-hot-toast`.

## Restrições

- Next 16, React 19, Tailwind 3, TypeScript estrito; manter estrutura `src/view/...`
  (componentes em PascalCase, pastas em camelCase).
- Branch `redesign-recrutadores`, commits pequenos, sem push.
- Verificação: lint, build, Playwright headless em 390px e 1440px (normal e movimento
  reduzido), `/code-review`, `localhost` para o Thiago ver.

## Decisões deixadas para o executor

- Formas exatas de cada projeto e do "Do pixel ao banco".
- Microcopy final (sem inventar fatos).
- Tons exatos da paleta dentro da direção acima.
