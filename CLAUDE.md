# Portfólio · Thiago Souza

## Visão

Site pessoal (thigasdev.vercel.app) para recrutadores: quem é o Thiago, os projetos com
prova real (prints, demo ao vivo, terminal) e como entrar em contato. Não é site de
freelancer: nada de "orçamento", "briefing" ou chamada de venda.

## Escopo

- Uma página: hero, projetos, "Do pixel ao banco" (stack), experiência, sobre, contato.
- Duas versões do mesmo conteúdo: a 3D em `/` e a leve em `/leve` (sem WebGL, com a
  identidade do portfólio antigo: âmbar e Anton). Aparelho abaixo de 60 quadros vai para a leve.
- Projetos curados em `src/data/projects.ts`, enriquecidos pela API do GitHub no servidor.
- Fora: inglês, blog, CMS, formulário com back-end.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript estrito, Tailwind CSS 3.4 + Sass,
GSAP 3.15 (ScrollSmoother, ScrollTrigger, SplitText, Flip, ScrambleText, DrawSVG,
CustomEase) com `@gsap/react`, three.js (shaders próprios, linhas `LineSegments2` e pós-processamento
`EffectComposer` com bloom e um passe final), Font Awesome,
`spellchecker-real-time` (demo), Lenis (rolagem suave, só na versão leve). Fontes via `next/font/google`: Geist, Geist Mono,
Instrument Serif e, só na versão leve, Anton.

## Estrutura

```
src/app/                 layout, página, globals.scss, imagens OG; leve/ (a versão leve)
src/data/                projects.ts (curadoria e ordem), profile.ts (contatos, nav, textos),
                         experience.ts, stack.ts (dados das duas versões)
src/lib/                 gsap.ts (plugins e helpers), github.ts, mergeProjects.ts (+ teste),
                         siteVersion.ts (qual versão abrir), frameRate.ts (+ teste)
src/types/               tipos de projeto e da API do GitHub
src/view/components/     peças reutilizáveis (stage, sound, cursor, smoothScroll, topBar, appFrame…)
src/view/components/stage/stations/  um objeto 3D por arquivo (buraco negro, pilha, galáxia…)
src/view/layouts/<seção> uma pasta por seção da página
src/view/lite/           seções da versão leve (Lite<Seção>.tsx)
src/view/components/version/  FrameGuard (vigia do 3D no celular), VersionSwitch (botão de troca)
public/projects/         prints reais em WebP
public/sky/              sky.json: estrelas reais e constelações (gerado); moon.webp: a Lua (NASA)
public/earth/            night.webp: a Terra à noite (NASA, domínio público)
scripts/                 build-sky.mjs (gera public/sky/sky.json do catálogo)
docs/superpowers/        spec e plano do redesign
```

## Padrões de código

- Componentes em PascalCase, hooks `useX` em camelCase, pastas de seção em camelCase.
- Imports com alias `@/`. Componentes de seção são `"use client"`; `page.tsx` é servidor.
- Animação sempre via `@/lib/gsap` (registra plugins uma vez) e `useGSAP` com `scope`.
- Palco 3D: cada seção registra uma cena com
  `useStageScene(id, ref, () => ({ station, slot, param?, maxFrac?, footprint? }))`. `station` é o
  objeto 3D (`stations/<nome>.ts`, registrado em `stations/index.ts`), `slot` é o espaço
  vazio reservado para ele (`div` `aria-hidden`; com dois, `visibleSlot(a, b)` pega o que
  está na tela) e `param` é um número que a seção calcula da rolagem (camada da stack,
  emprego da experiência). A cada quadro o palco mede o espaço e desenha o objeto ali,
  com presença (0 a 1) e progresso (-1 a 1) calculados da posição: tudo é função da
  rolagem, sem eventos nem diretor. O objeto é montado quando o espaço chega a 1,5 tela.
  Ele ocupa um quadrado do tamanho do menor lado do espaço; peça larga diz quanto desse
  quadrado ocupa de verdade em `footprint` (`placeInSlot`), e aí usa a largura (o cartão do
  contato abaixo do `lg`).
- Objeto 3D novo: `createX(context): Station` com `object`, `update(frame)`, `dispose()` e,
  se quiser, `burst(força)`, `lens`, `light` (a luz que ele joga nas bordas da página; sem
  ela, sai do centro com a cor de `STATION_TINTS`) e `shape(n, rng)` (pontos da forma para a
  matéria que viaja, amostrados de novo a cada travessia; sem ele, `sampleShape` tira das
  linhas e malhas uma vez só, e
  `userData.shape = false` deixa uma parte de fora). Use os ajudantes de
  `stations/common.ts` (vidro, linhas grossas, pontos de luz, texto em textura). 1 unidade = tamanho do espaço; o
  objeto deve caber em -0,5…0,5. Cores cruas em sRGB (`ColorManagement` desligado) e luz
  somada com cor pré-multiplicada.
- Os objetos 3D não reagem a hover: o ponteiro só inclina um pouco (os prints em WebGL são a
  exceção: ondulam sob o mouse, e os em camadas se abrem um pouco). No toque, a inclinação do aparelho faz o papel do ponteiro
  (`stage/tilt.ts`, relativa ao jeito de segurar); no iOS a permissão é pedida no primeiro
  toque na área de brincar, nunca ao abrir a página. Efeitos pontuais
  por `stageController` (`ripple`, `burst(cenaId)`, `celebrate`, `warp(direção)` no salto
  do menu); a abertura do hero anima `stageController.intro` (0 a 1).
- Matéria entre seções (`stream.ts`): entre dois objetos seguidos, a travessia
  (`slotTransit` em `presence.ts`) começa quando o de cima começa a sumir e termina quando o
  de baixo está inteiro; dois objetos que cabem juntos na tela não têm travessia. O par e o
  avanço ficam em `data-stream="de>para:valor"` no canvas.
- Big Crunch (`bigCrunch.ts`, no "Voltar ao topo"): escala o wrapper do smoother
  (`ScrollSmoother.get().wrapper()`, o que fica `fixed`; não o `#smooth-wrapper`) e o passe
  final com a mesma `crunchScale`; o palco tira a escala das medidas (`unscaleRect`), a
  rolagem fica pausada, a página fica `inert` e `stageController.onRebirth` toca a abertura
  do hero de novo. É a exceção ao `useGSAP`: efeito da página inteira, fora de componente
  (como `scrollToSection`), que desfaz tudo no fim e refaz o `ScrollTrigger.refresh` se
  houve um no meio.
- Luz na página: `<Glint />` (`stage/Glint.tsx`) dentro de um pai `relative` (`inside` em
  moldura com `overflow-hidden`, que corta a borda). O palco mede o pai (com o raio dos
  cantos: a luz cai na curva, não no canto do retângulo) e move brilho e reflexo só com
  `transform`/`opacity`; o reflexo é uma elipse girada pela normal da borda. Apagada, a
  borda fica `display: none` (camada parada na página custa quadro na rolagem).
- Nome do hero no buraco negro (`stage/name.ts`, regra da queda em `stage/fall.ts`): o hero
  registra o nome (`stageController.registerName`) com as letras paradas e o avanço da
  queda; o palco desenha as letras por cima do pós-processamento (como os prints), com a
  lente de ponto do buraco, maré e desvio para o vermelho, e só depois do primeiro quadro o
  título recebe `data-name-gl="on"` (o CSS esconde as letras do DOM, que ficam no lugar para
  o leitor de tela). Sem WebGL, as do DOM caem pela mesma regra. O hero fica preso (`pin`) por
  `FALL_SCREENS` enquanto o nome cai; `scrollToSection` mira o começo de uma seção presa.
- SplitText com `tag: "span"` deixa a letra `inline`, onde transform não pega: dê
  `inline-block` pela `charsClass` (o nome do hero usa `.name-char`, com camada própria, e a
  brasa `.name-ember`, só com `autoAlpha`).
- O laço do palco roda no `gsap.ticker`, depois do ScrollSmoother: o canvas lê a página na
  posição do mesmo quadro (sem isso o que é desenhado no lugar do DOM anda atrasado).
- Prints em WebGL: `useStagePrint(ref)` num `div` `data-gl-print` em volta da imagem
  (`data-gl-radius` = raios dos cantos em px, ordem do CSS). Sem movimento reduzido, também
  no toque (o `smoothTouch` do ScrollSmoother põe a página no quadro do palco); a onda sob o
  ponteiro e a abertura das camadas, só com mouse. São desenhados depois do
  pós-processamento, e a imagem do DOM só some (`data-gl="on"`) depois do primeiro quadro
  no canvas, se o shader compilou.
- Print em camadas (vista explodida): `layers` na imagem do projeto (`[x, y, largura, altura,
  raio, nível]` em px da imagem, nível 1 a 3) vira `data-gl-layers`. O pai de cada camada é a
  menor de nível mais baixo que a contém (`stage/printLayers.ts`, com teste; no máximo 12
  filhos por camada; com o mesmo tamanho, o pai é a de nível mais alto). Camada que passa da
  borda de outra mais baixa, ou que fica dentro de duas do mesmo nível, invalida o print (ele
  fica plano): o pedaço dela apareceria duas vezes; o teste confere as dos projetos. O
  desenho fica em `stage/layeredPrint.ts`: um plano por camada com a mesma textura, o vão
  que ela deixa na cor do fundo em volta (lida da imagem) e a sombra. A montagem é função da
  posição do print na tela, encolhida para caber na moldura em perspectiva (a moldura recorta,
  nunca atrás do texto); pronto já na tela, fica montado até sair dela. Montado, sai igual ao
  print plano: confira pixel a pixel na mesma rolagem ao mexer.
- Cursor próprio (`cursor/Cursor.tsx`) só com mouse e sem movimento reduzido; as regras de
  área de brincar e do tempo de segurar ficam em `stage/interaction.ts`, usadas pelos dois.
- `?stage-quality=high|low` força a qualidade do palco (útil no teste headless).
- Céu real (`stage/celestial.ts`, contas em `stage/celestialMath.ts`): as estrelas do
  catálogo sobre o visitante agora, olhando para o zênite com o norte no alto (o leste fica
  à esquerda); a rolagem desce a vista para o sul. O lugar vem do fuso do navegador (sem
  pedir localização). Parada por `IDLE_SECONDS` e só no topo da página, aparecem as
  constelações (figuras nossas em `scripts/build-sky.mjs`, nomes em português).
  `?sky-time=<data ISO>` mostra o céu de outra hora; não fixe o relógio da página no teste
  (o GSAP para). A Lua e os planetas a olho nu (Vênus, Marte, Júpiter e Saturno) ficam onde
  estão agora (`stage/ephemeris.ts`, com teste contra eclipses e oposições reais) e são
  desenhados em `stage/skyBodies.ts`; os nomes deles aparecem com os das constelações. A Lua é
  uma esfera vista de frente: a textura e a luz do Sol de verdade (a fase sai disso) no quadro
  do disco (`discFrame` em `celestialMath.ts`, com teste: a vista é espelhada, então o leste
  dela sai do produto vetorial no catálogo). Pedaços de shader do céu em `celestialGlsl.ts`.
  Parada mais `EXPOSURE_DELAY` (`interaction.ts`), o céu vira uma foto de longa exposição
  (`stage/skyTrails.ts`): cada estrela ganha o arco que fez em volta do polo até agora (o
  ponto de agora é o da estrela, então ao mexer o arco só encolhe, sem pulo), as figuras e os
  nomes saem, e o arco cresce em `EXPOSURE_SECONDS` até umas três horas de céu. O arco é feito
  de pedaços retos sem ponta redonda nas emendas (somariam duas vezes: pontilhado); pedaço
  curto demais ou esticado pela lente do buraco negro some. Com a exposição na tela, a medida
  do quadro não derruba a qualidade da visita (é enfeite de quem está parado).
- Som (`components/sound/`): sintetizado em WebAudio, sem arquivos nem biblioteca,
  desligado a cada visita; o `AudioContext` nasce no clique que liga (`soundStore`, um estado
  só para os dois botões: header do `md` para cima, menu no celular, onde o header não tem
  espaço). O palco avisa o que aconteceu por `stageController.emit`/`onEffect`
  (`StageEffect`) e `soundEngine.play` escolhe o som; efeito novo com som: emita no palco e
  trate lá. Quem dispara estrondo e onda juntos emite o estrondo antes (ele cobre o baque
  da onda). Aba escondida suspende o áudio; com movimento reduzido os efeitos do palco não
  acontecem e não soam (o fundo e a melodia da rolagem continuam: não dependem de movimento
  na tela). Toda nota sai da pentatônica de ré maior (`sound/scale.ts`, `note(passo)`),
  nunca de uma frequência solta: assim tudo pode tocar junto sem desafinar. Som não tem
  teste de gosto: renderize offline (`OfflineAudioContext`) e ouça antes de entregar; ganho
  de voz que entra atrasada começa em 0 (o padrão do WebAudio é 1).
- Shader: nunca `pow` de base que pode ficar negativa (com antisserrilhado a UV da borda sai
  um pouco da faixa): use `max(x, 0.0)` ou `x * x`. NaN vira preto na entrada do bloom
  (`safeColor` em `post.ts`), mas a origem deve ser corrigida.
- Teste visual do palco na GPU real, headless: Chrome com `--use-gl=angle --use-angle=gl
  --enable-gpu --ignore-gpu-blocklist`. O SwiftShader padrão roda a ~1 quadro/s e esconde
  erros de driver (NaN).
- Títulos: `data-split data-reveal` + `useSplitReveal(ref)` (letra por letra em 3D, de trás
  da máscara da linha; o SplitText põe o texto inteiro em `aria-label`).
- Rótulos que embaralham ao entrar: `data-scramble-in` (só texto, sem marcação dentro) +
  `useScrambleIn(ref)`; o leitor de tela lê uma cópia `sr-only` com o texto real.
- Pilha "Do pixel ao banco": a requisição que atravessa as placas segue
  `stations/stackRoute.ts` (caminho por placa em x/z; o fim de uma é o começo da seguinte, por
  onde ela desce), em função só do `param`; o rastro aparece só enquanto a rolagem anda. A
  placa acende pela posição (parada na chegada, continua acesa) e a Terra fica acesa depois
  do fim (está no ar). Com movimento reduzido a requisição não aparece, como os pacotes do
  barramento: mesmo parada, ela andaria com a rolagem. Os painéis das camadas dividem uma
  célula de grid (a altura é a do maior) e, se o bloco preso passa da altura da tela, o `pin`
  começa em `top -excesso` (prende pela parte de baixo: o título sai por cima, o texto fica).
- Terra do deploy (`stations/earth.ts`, contas em `earthMath.ts`, com teste): vira para a
  cidade de quem visita (`visitorPlace`, o mesmo lugar do céu) com o norte para cima e a
  cidade um pouco abaixo do meio, e a resposta chega num arco que vem do nordeste, de trás do
  horizonte: com a cidade no meio do disco ou o arco vindo do norte, ele seria visto de
  perfil (uma reta). A virada e o arco são `globeFocus` e `replyAt` em `stackRoute.ts`. As
  luzes das cidades saem da cor (`2r - b`: brancas sobre terra e gelo azulados), que resiste
  à imagem reduzida (mip); pelo brilho, elas sumiam. Ela é a única peça do palco que escreve
  profundidade: o que deve sumir atrás dela liga `depthTest` (a requisição e o arco); o resto
  não testa.
- Vidro (`glassMaterial`): na qualidade alta e com vidro na tela, o palco desenha antes o céu
  sozinho em meia resolução (`stage/backdrop.ts`: a câmera vê só a camada `BACKDROP_LAYER`, que
  as peças do céu e o céu real recebem), e o vidro o mostra ampliado em volta do meio da peça,
  desviado pela normal e com as cores um pouco separadas; a borda reflete o céu. Só a face da
  frente faz isso (as duas somariam o céu duas vezes), e ela cobre mais o que está atrás, para o
  céu de verdade não aparecer junto (imagem dupla). No desenho em meia resolução o tamanho dos
  pontos (`context.pixelRatio`) cai pela metade junto. Fora disso,
  `glassBackdrop.uBackdropOn` fica em 0 e o vidro é o escuro de sempre. Peça nova do fundo
  entra em `backdrop.render(...)`; objeto com vidro é achado sozinho (`userData.glass`).
- Cartão do contato (`stations/card.ts`, desenho das faces em `cardFace.ts`): as faces são
  um canvas com um canal por papel (R = texto claro, G = texto apagado, B = força da folha
  holográfica); o shader pinta a folha pela direção do olho no plano do cartão, então ela
  muda com a inclinação (mouse ou giroscópio). O texto vem de `profile` e do endereço da
  página. O pulsar é desenhado antes (atrás) e espia pelo canto; copiar o e-mail (`burst`)
  vira o cartão para o verso, segura e volta, com a supernova por trás.
- Saída de elementos com a rolagem: pela posição do próprio elemento (`trigger` nele), nunca
  pela rolagem desde o topo da página; no celular o elemento começa abaixo da dobra.
- Gatilho com `once` não vai preso a uma timeline (`gsap.timeline({ scrollTrigger })`): o
  ScrollTrigger adia a primeira medida dela, o gatilho criado logo depois a faz no meio do laço
  dele e, com a página aberta já rolada (chegada por `#`), o `once` se mata ali e quebra
  ("reading 'end'"). Timeline pausada + `ScrollTrigger.create({ once, onEnter: play })`.
- Nada `fixed` dentro de elemento que o GSAP move com `transform` (o header): o `fixed` fica
  preso a ele. O menu do celular é irmão do header.
- Botões magnéticos: `.btn` e `[data-magnetic]`; o cursor anima `--mx`/`--my` e o CSS aplica
  com `translate` (soma com o `transform` do hover/clique). Só com o cursor próprio.
- Erros de rede do GitHub não quebram a página: `getGithubRepos()` devolve `[]` e a URL do
  repositório é derivada do nome.
- Versão leve x 3D (`lib/siteVersion.ts`): um script no `<head>` de `/` (`gateScript()`,
  função serializada com `toString`, então `capFps` não pode usar nada de fora) decide antes
  de pintar, em qualquer aparelho (quem escolheu a 3D na visita e robôs, pelo user agent,
  pulam a medida). A página fica com `data-gate="medindo"` (escondida), mede uns 20 quadros
  (no máximo 0,7 s) e, abaixo de `MIN_CAP` (45) pelo quartil dos intervalos (o teto da tela,
  que não liga para um tranco do carregamento), vai para `/leve` com `location.replace`. Telas
  de 48 e 50 Hz passam (é o teto delas), e o teto medido fica em `data-gate-cap`. Relógio
  arredondado (intervalos de 0 ms, Firefox com resistFingerprinting) mede pelo tempo todo. Com menos de 8 intervalos no tempo (tarefa longa no meio, como a
  hidratação) a medida não vale e a 3D abre vigiada: num celular de 60, um tranco de 0,8 s
  mandava para a leve. Passou: `data-gate="3d"`, `data-gate-watch="on"` e o evento
  `portfolio:gate`. Quem depende da medida espera `whenGateOpen()` (o palco, o tempo da
  abertura do hero, o `FrameGuard`): a hidratação pode vir antes do fim dela.
- `FrameGuard` vigia todo aparelho que passou: depois do primeiro quadro do palco (sem prazo:
  em rede lenta ele demora, e sem vigia o 3D lento ficaria sem saída) e 0,8 s de aquecimento,
  janelas de 2 s (`windowFps`: a média sem os 5% piores; com menos de 20 quadros, a mediana,
  para uma pausa sozinha não reprovar; nunca com menos de 3). Abaixo da metade da marca, fecha
  em 1 s. A marca é `guardBar` (`MIN_FPS`, ou 95% do teto numa tela de 48 ou 50 Hz) e a regra é
  `guardStep` (`lib/frameRate.ts`, com teste): abaixo dela na primeira janela ou em duas
  seguidas depois, reprova. Reprovado perto dela (80%), fora do celular a 3D desce um degrau de
  qualidade uma vez, se houver um que não muda a cara (`stageController.stepDownQuality()`: só
  do 0 para o 1, que mantém bloom e antisserrilhado; tablet e máquina de até 4 núcleos já
  começam no 1 e não têm), e a medida recomeça; o celular (`isPhone()`: toque e menor lado
  abaixo de 600px), ou quem não desceu, troca para a leve na seção em que a pessoa está. Vigiado, o palco não baixa a qualidade sozinho (`adaptive: false`); só quem escolheu a
  3D fica com a queda automática antiga. O último ritmo medido fica em `data-gate-fps`.
- A escolha (botão ou automática) fica no `sessionStorage` (`portfolio-versao`), só nesta
  visita; `portfolio-versao-motivo = "fps"` faz a leve mostrar o aviso uma vez. Troca sempre
  por `switchVersion()` (com `location.replace`, para o voltar não pular entre versões) ou
  `<VersionSwitch to>`; as duas versões usam os mesmos `id` de seção, então o `#` vale nas duas.
  No header das duas, em todos os tamanhos, fica o `<VersionToggle current>`: as duas versões
  lado a lado, a atual preenchida (no celular da 3D, o GitHub e o LinkedIn ficam no menu para
  ele caber). O rodapé das duas também troca; os menus não repetem (o header fica por cima).
- Versão leve: seções estáticas são componentes de servidor; só tem cliente o que precisa
  (header, hero com a entrada, contato, aviso, rodapé). Nada de WebGL; animação em CSS ou
  GSAP só com `transform`/`opacity`. Conteúdo sempre dos mesmos dados da 3D (`src/data`):
  texto novo entra lá, não na seção.
- Rolagem da versão leve: `LiteScroll` liga o Lenis (nunca o ScrollSmoother, que é da 3D) com
  a roda e o trackpad sempre; no toque (`syncTouch`) só se a medida rápida der `MIN_FPS` ou
  mais, senão fica a rolagem nativa. Movimento reduzido: sem Lenis. Quem precisa dele usa
  `useLiteScroll(({ lenis, smooth }) => …)` (roda de novo se a rolagem for refeita e desfaz o
  anterior) ou `liteLenis()`; efeito preso à rolagem só com `smooth`. Área com rolagem própria
  (o terminal, campo de texto) leva `data-lenis-prevent`. O Lenis anda no `gsap.ticker` e avisa
  o ScrollTrigger a cada rolagem.
- Teste do celular lento no headless: troque o `requestAnimationFrame` por um preso em 30 Hz
  (`addInitScript`, sem dois quadros a menos de um período) ou use o
  `Emulation.setCPUThrottlingRate` do CDP.
- Testes: `node --test` com type stripping (`src/**/*.test.ts`), para regra de dados.
- Comentários e textos em português do Brasil. Nunca usar travessão; usar hífen ou ponto.

## Padrões de UI

- Paleta (tailwind.config.ts): `ink` #0B0B0A (fundo), `ink-2`, `ink-3`, `paper` #EDEAE3
  (texto), `muted` #9A968D, `line` #2A2926, `signal` #FF5A1F (único acento).
- Tipografia: Geist para títulos enormes e texto; Instrument Serif itálico em uma palavra de
  destaque por título; Geist Mono para rótulos, datas e endpoints (`.label`).
- Classes base em `globals.scss`: `.wrap`, `.label`, `.btn`, `.btn-primary`, `.btn-ghost`,
  `.chip`, `.link-draw`, `.skip-link`.
- Movimento: ease da marca `brand` (0.16, 1, 0.3, 1); animar só `transform` e `opacity`
  no DOM; com `prefers-reduced-motion` tudo fica no estado final, sem smoother, e os
  objetos 3D aparecem parados (o palco só redesenha quando a rolagem muda).
- Céu: estrelas em cápsula que esticam com a velocidade da rolagem (as de perto), o céu
  real ao fundo (as estrelas do catálogo, com a cor pela temperatura), lente gravitacional
  do buraco negro nas duas, estrelas cadentes raras e luzes difusas bem fracas nas bordas.
  A Lua (com a fase de agora) e os planetas no lugar de verdade, sem cintilar. Parado no
  topo, aparecem as constelações em traço fino com o nome; parado mais tempo, o céu vira uma
  foto de longa exposição, com os arcos das estrelas em volta do polo.
- Um objeto 3D por seção, nítido (vidro escuro com borda acesa, linhas finas, pontos de
  luz): buraco negro (hero), balão de conversa (ChegowIA), teclas que corrigem "voce"
  (spellchecker), servidor com GET/POST/PUT/DELETE (API Kanban), quadro Kanban (Task
  Manager), pilha de quatro placas (stack), galáxia com os empregos (experiência), planeta
  com eclipse nascendo de trás da foto (sobre) e cartão de vidro com o pulsar atrás
  (contato). Na pilha, uma requisição
  nasce num cartão da tela e desce pela API e pelo banco até a Terra do deploy, com a rolagem.
  A Terra é a de noite, com as luzes das cidades: cresce na vez do deploy, vira para a
  cidade de quem visita e recebe a resposta num arco de luz. O painel do deploy diz quanto
  esta página levou para chegar (Navigation Timing, medido no navegador e não enviado).
  Objeto nunca fica atrás de texto: sem espaço livre, só o céu (atrás da foto pode).
- Pós-processamento: bloom leve, ondas de choque no espaço, aberração cromática pela
  velocidade da rolagem, vinheta e granulação; no salto do menu, desfoque radial e estrelas
  esticadas (velocidade da luz).
- Entre um objeto e o seguinte, grãos nítidos saem da forma de cima e pousam na de baixo
  com a rolagem. "Voltar ao topo" faz o Big Crunch: tudo cai num ponto, o topo volta no
  escuro e o universo renasce num clarão.
- Os objetos iluminam o que está perto: molduras dos projetos e borda de cima da foto
  (eclipse). Botões não recebem luz. O nome do hero
  chega em brasa; ao rolar, o hero fica preso e o nome cai no buraco negro: espiral, maré
  (espaguetificação), lente com anel de Einstein, desvio para o vermelho e as letras
  congelando no horizonte.
- Cursor próprio: ponto + anel; sobre botão, o anel vira a moldura do botão.
- Som (opcional): acordes de fundo que trocam devagar (ré com nona, si menor, lá com nona)
  e estrelas que tocam notas soltas; na rolagem, uma melodia corre pela escala no sentido
  dela (quanto mais rápida, mais notas), com um brilho e um ar agudo. Clique = uma nota;
  segurar = acorde suspenso que cresce com um arpejo subindo, e soltar resolve no ré maior
  com um grave redondo; o Big Crunch engole o fundo e renasce num acorde inteiro. Reverberação
  longa e eco de um lado ao outro. Botão só com ícone no header; no menu do celular, por
  extenso.
- Prints em camadas: o painel do ChegowIA e o quadro do Task Manager entram
  desmontados, inclinados, com menu, cartões e botões no ar e a borda acesa; com a rolagem
  deitam e as camadas pousam, as de cima por último, até virar o print exato. Mouse em cima
  abre um pouco e inclina para o ponteiro.
- Alvos de toque com no mínimo 44px; foco visível com contorno `signal`.
- Versão leve (tokens `lite.*` no Tailwind): `night` #100F0D, `night-2`, `night-3`, `sand`
  #F3EEE4 (texto), `dust` #A9A296, `amber` #F5A623 (acento), `seam` #2D2A24. Títulos em Anton
  maiúsculo (`font-display`), texto em Geist. Classes em `globals.scss`: `.btn-amber`,
  `.btn-line`, `.btn-night` (sobre `.btn`), `.lite-outline` (letra vazada), `.lite-canvas`
  (fundo pontilhado das mídias); faixa de palavras (`lite-belt`). Contato numa faixa âmbar de
  ponta a ponta.
- Movimento da leve: títulos das seções com `data-lite-title` sobem de trás de uma máscara uma
  vez (`LiteTitles`, SplitText; `.lite-line-mask` dá folga para o acento do Anton). Com a
  rolagem suave: a faixa acelera e segue o sentido da rolagem (muda só o `playbackRate` da
  animação de CSS) e, do `lg` para cima, o nome do hero fica para trás e a foto adianta. A linha
  da stack se preenche com a rolagem e acende cada camada (`LiteStackLine`). O menu do computador
  marca a seção atual (`aria-current`). Corretor ao vivo (`LiteSpellDemo`) só baixa o dicionário
  quando a pessoa pede; a lógica é a mesma da 3D (`useSpellChecker`).

## Modelo de dados

`CuratedProject` (repo, título, tipo, contexto, resumo, destaques, stack, objeto 3D
(`shape`), mídia (prints com `layers` opcionais), links extras, `liveUrl`) + `GithubRepo` (html_url, homepage, language,
topics, pushed_at, stargazers_count) → `mergeProjects()` → `Project`. A ordem é a da
curadoria; repositório fora da lista não aparece.

## Integrações

- API do GitHub: `GET /users/thigaslps/repos`, no servidor, revalidação de 1 h.
  `GITHUB_API_KEY` opcional (só aumenta o limite de requisições), em `.env.local`.
- Catálogo de estrelas: Yale Bright Star Catalogue, 5ª edição revisada (domínio público),
  baixado à mão e convertido por `scripts/build-sky.mjs`; nada é buscado fora em produção.
- Terra à noite: Black Marble 2016 (NASA Earth Observatory, domínio público), baixada à mão do
  Wikimedia Commons (`File:BlackMarble20161km.jpg`) e reduzida a 1024 x 512 com o ImageMagick
  (comando abaixo); a página só usa a cópia em `public/earth/`.
- Lua: NASA Scientific Visualization Studio, CGI Moon Kit (Ernie Wright/USRA, Noah Petro/NASA
  GSFC; dados LROC WAC e LOLA), material da NASA. Cor (`lroc_color_poles_1k.jpg`) e relevo
  (`ldem_3_8bit.jpg`) baixados à mão e juntos num WebP sem perda de 256 x 128 (vermelho =
  brilho, verde = altura; comandos abaixo). Com perda, a compressão misturava os canais e o
  relevo ganhava degraus falsos na borda dos mares.
- Posições da Lua e dos planetas: fórmulas, sem serviço. Planetas pelos elementos aproximados
  do JPL (ssd.jpl.nasa.gov/planets/approx_pos.html, tabela 1) e a Lua pela fórmula de baixa
  precisão do Astronomical Almanac.

## Comandos

```bash
npm run dev     # http://localhost:3000
npm run lint
npm test
npm run build
node scripts/build-sky.mjs caminho/para/bsc5.dat   # regera public/sky/sky.json
magick BlackMarble20161km.jpg -resize 1024x512 -quality 82 -define webp:method=6 public/earth/night.webp
magick lroc_color_poles_1k.jpg -colorspace Gray -resize 256x128 albedo.png
magick ldem_3_8bit.jpg -colorspace Gray -resize 256x128 height.png
magick albedo.png height.png -size 256x128 xc:black -combine -define webp:lossless=true -define webp:method=6 public/sky/moon.webp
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
- 2026-12-04 · Partículas formando letras e desenhos saíram (pareciam borradas e soltas, e
  mudavam com o hover). No lugar, um objeto 3D nítido por seção, guiado só pela rolagem.
- 2026-12-04 · Diretor de cenas e eventos de salto removidos: cada objeto vale pela posição
  do seu espaço na tela (presença e progresso), o que deixa o palco sempre coerente com a
  rolagem, inclusive em saltos do menu.
- 2026-12-04 · Buraco negro com raymarch de Schwarzschild (raios curvados e disco com
  Doppler) em um quadrado; o nome do hero é sugado por ele ao rolar (SplitText).
- 2026-12-04 · Pós-processamento entra (bloom, ondas, aberração): três níveis de qualidade
  pela máquina, com queda automática se o quadro passar de 1/38 s.
- 2026-12-04 · Espaços dos objetos limitados pela altura da tela (`min(…, 62svh)`) e o nome
  do hero por `min(22vw, 26svh)`, para celular deitado e tablet.
- 2026-12-04 · Tela cinza da seção Sobre em diante (GPU AMD): o feixe do pulsar fazia `pow` de
  UV negativa na borda e gerava NaN, que o bloom espalhava pela tela. Corrigido na origem, com
  proteção contra NaN na entrada do bloom e no passe final.
- 2026-12-05 · Abertura: chegando pelo topo, um ponto de luz colapsa no buraco negro (disco
  cresce girando, clarão e onda no espaço) e o nome acende letra por letra; rolar, tocar ou
  apertar tecla adianta. Salto pelo menu vira viagem na velocidade da luz.
- 2026-12-05 · Prints dos projetos em WebGL (ondulam com a rolagem e com o mouse) só com mouse:
  no toque a rolagem nativa anda fora do quadro do palco. Com shader recusado pelo driver, fica
  a imagem do DOM (a moldura chegou a ficar vazia durante o desenvolvimento).
- 2026-12-05 · Sobre só com "Base": "Hoje", "Produto próprio" e "Open source" saíram (o
  ChegowIA e o spellchecker já estão nos projetos). Abaixo de lg, menos espaço até o Contato.
- 2026-12-05 · Menu do celular fora do header e texto de baixo do hero saindo pela própria
  posição: no celular o menu vazava por cima da barra e o texto apagava enquanto era lido.
- 2026-12-05 · Títulos letra por letra em 3D, rótulos embaralhando, planeta com eclipse no
  Sobre e botões magnéticos com o cursor virando a moldura deles.
- 2026-12-05 · Partículas voltam só como a matéria que atravessa de um objeto para o
  seguinte (grãos nítidos em cápsula, presos à rolagem). As de 2026-12-04 formavam letras e
  desenhos e pareciam borradas.
- 2026-12-05 · Big Crunch no "Voltar ao topo" e luz dos objetos nas bordas da página. Com
  movimento reduzido, o "Voltar ao topo" só rola e a luz fica parada.
- 2026-12-05 · A queda do nome em espiral e o giro da abertura não aconteciam (letras
  `inline`); corrigido com `inline-block`.
- 2026-12-07 · Reflexo da luz nas bordas: era um círculo de 16rem centrado no canto do
  retângulo do botão (fora da pílula) e aparecia como uma luz solta ao lado do "Copiar
  e-mail". Agora cai na curva e é uma elipse pequena deitada na borda. Depois a luz saiu
  dos botões (hero e "Copiar e-mail"): o brilho atrás deles não convencia. Fica nas molduras
  e na foto.
- 2026-12-08 · O nome caindo no buraco negro passou para o palco (lente, maré e desvio para
  o vermelho) e o hero fica preso 0,7 tela durante a queda: sem isso o buraco saía pelo topo
  antes das letras chegarem (no celular, logo no começo da rolagem).
- 2026-12-08 · Giroscópio no celular: inclinar o aparelho mexe o céu e os objetos como o
  mouse no computador. Sem permissão pedida ao abrir (no iOS, só ao tocar o céu).
- 2026-12-08 · Requisição atravessando a pilha "Do pixel ao banco", presa à rolagem (rolar
  para cima a traz de volta); cada placa acende quando ela chega e o globo acende no fim.
- 2026-12-08 · Céu real ao fundo: as estrelas do catálogo sobre o visitante, na hora de
  agora, e as constelações com a pessoa parada no topo. Mais abaixo não: quem lê também
  fica parado, e no celular as linhas cruzavam o texto.
- 2026-12-08 · Som opcional, desligado por padrão: recrutador costuma abrir com o som do
  computador ligado, e som que toca sozinho espanta. Sintetizado (sem arquivos para baixar).
  A primeira versão (ruído filtrado na rolagem, serra subindo ao segurar) era desagradável e
  opaca: refeita com notas de uma escala só, timbre macio e espaço (reverberação e eco).
- 2026-12-17 · Prints em camadas: a interface entra desmontada e se monta com a rolagem,
  mostrando o print como componentes. No lugar da entrada por máscara nesses prints; só com
  mouse, como os prints em WebGL.
- 2026-12-17 · A Terra no fim da pilha: o globo em linhas do deploy virou a Terra à noite, que
  cresce na vez dele (as placas de cima sobem mais para dar espaço), vira para a cidade de
  quem visita e recebe a resposta. O arco vem de trás do horizonte, não de um servidor no
  mapa: a página sai da borda da rede mais perto de quem visita, e apontar uma cidade para o
  servidor seria inventar. O tempo no painel é o do navegador (até o último byte do HTML).
- 2026-12-18 · Cartão holográfico no contato: na frente, com o nome, a função e os contatos, e o
  pulsar atrás dele, espiando pelo canto (a luz passa pelas bordas). O pulsar e a supernova
  ficam: trocar um pelo outro perderia a comemoração ao copiar o e-mail, que agora também vira
  o cartão. O guilhoché é de elipses uma dentro da outra: com um miolo sem linhas, parecia um
  buraco no cartão. No celular o espaço dele ficou um pouco mais alto (o cartão é largo).
- 2026-12-18 · Vidro de verdade só na qualidade alta: o céu atrás é desenhado uma segunda vez,
  em meia resolução, e só com vidro na tela (sem custo medido em 1440 nem em 2560). Cada peça
  amplia o céu em volta do próprio meio, como um bloco grosso: só com o desvio pela normal, as
  faces retas não mostravam nada (o céu atrás é escuro quase todo).
- 2026-12-18 · Lua e planetas de verdade no céu, nas posições de agora e com a fase da Lua. A
  Lua é desenhada com 2,6° (a de verdade tem 0,52°, uns 7 px nesta vista: um ponto sem fase
  nem mares); o lugar e a fase continuam os de verdade. Cheia, o brilho passa do limiar do
  bloom só um pouco (antes ela virava um disco branco sem os mares).
- 2026-12-18 · Versão leve em `/leve` para celular que não segura 60 quadros: o 3D a 24 quadros
  num iPhone 13 Pro Max (Modo de Pouca Energia ou aquecido trava a tela nisso) ficava travado e
  borrado. Computador, notebook e tablet sempre abrem a 3D; celular mede antes de pintar e,
  depois, o 3D rodando. Botão de troca nas duas versões (header e rodapé da leve, menu e
  rodapé da 3D) e escolha guardada só na visita. A leve usa o visual do portfólio antigo
  (âmbar, Anton, foto no hero), modernizado, com o conteúdo de hoje para recrutadores: o
  antigo era de freelancer (orçamento, WhatsApp como chamada principal).
- 2026-12-18 · Lenis volta, só na versão leve: suaviza a rolagem do próprio navegador, sem mover
  a página inteira com transform como o ScrollSmoother (mais barato no celular fraco, e o
  `fixed` e os `#` continuam nativos). No toque só liga em aparelho que desenha a 50 quadros ou
  mais: a leve é para o celular que não desenha, e lá a rolagem por código andaria no ritmo
  dele (24 a 30), enquanto a nativa corre fora do JavaScript. A 3D continua no ScrollSmoother
  (Big Crunch, hero preso e palco dependem dele). Instalado com `--legacy-peer-deps`: o Lenis
  declara `@nuxt/kit` como par opcional, que pede um `jiti` diferente do do Tailwind.
- 2026-12-18 · Rolagem da 3D mais macia (`smooth` 1,6) e com `smoothTouch` 0,1 no toque: o
  suficiente para a página andar no quadro do palco, o que libera os prints em WebGL e os em
  camadas no celular (antes só com mouse). Medido no headless com a GPU, o celular emulado fez
  os mesmos quadros com e sem eles. No celular, o cartão do contato usa a largura do espaço
  (de uns 190 para uns 300 px) e a pilha "Do pixel ao banco" prende pela parte de baixo em
  tela baixa (o texto da camada do deploy era cortado).
- 2026-12-19 · A troca automática para a leve vale para qualquer aparelho abaixo de 60 quadros,
  não só para o celular: a 3D travando num notebook fraco passa a impressão errada. Antes de
  trocar, o computador que começa na qualidade de cima tenta um degrau que não muda a cara
  (placa de vídeo integrada perto do limite fica na 3D); tablet e máquina de até 4 núcleos já
  começam um degrau abaixo, e o seguinte tira o bloom, então vão direto. Telas de 48 e 50 Hz
  ficam na 3D (rodam no teto delas) e robôs não são medidos. Custo: a medida antes de pintar deixa a página escura
  até uns 0,7 s na primeira visita da aba (em paralelo com o carregamento), e um computador lento ainda vê a 3D alguns segundos (sem
  GPU, uns 8 s do começo; antes ficava na 3D a 1 quadro por segundo). Junto, o seletor 3D / Leve
  no header das duas versões: a troca só existia no rodapé e no menu do celular.
- 2026-12-18 · Céu em longa exposição, parado no topo depois das constelações. Os rastros são
  arcos calculados (do agora para trás), não uma imagem acumulada quadro a quadro: assim a
  estrela fica no lugar certo, nada fica manchado quando a página rola, e ao mexer o arco só
  encolhe. Sem movimento reduzido: com ele, a pessoa parada não muda nada na tela.
