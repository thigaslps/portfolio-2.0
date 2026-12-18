import type { CuratedProject } from "@/types/project";

/**
 * Projetos exibidos, nesta ordem. O GitHub só completa link, deploy, linguagem
 * e data do último push (ver `src/lib/mergeProjects.ts`).
 */
export const curatedProjects: CuratedProject[] = [
  {
    repo: "chegowia-platform",
    title: "ChegowIA",
    kind: "SaaS multiempresa para restaurantes e delivery",
    context: "Produto próprio",
    summary:
      "Pedido online, salão com QR por mesa, cozinha, caixa e entrega no mesmo fluxo, com atendimento por IA no WhatsApp oficial de cada restaurante.",
    highlights: [
      "Isolamento multiempresa em duas camadas: tenant explícito em cada domínio e uma extensão do Prisma que injeta o companyId em toda query.",
      "WhatsApp Cloud API conectado pelo Embedded Signup da Meta, com o token de cada empresa cifrado em repouso.",
      "IA atrás da interface AIProvider: cada assistente recebe só o contexto e as ferramentas da sua função, e ações sensíveis pedem confirmação.",
      "NFC-e com assinatura XMLDSig e contingência offline: a venda nunca espera a SEFAZ.",
      "Pedidos em tempo real por WebSocket e assinatura no Stripe Billing, com o consumo de IA e WhatsApp na fatura seguinte.",
    ],
    stack: [
      "Next.js 16",
      "React 19",
      "NestJS",
      "Prisma",
      "MySQL",
      "Socket.io",
      "Stripe",
      "WhatsApp Cloud API",
      "Tailwind CSS",
    ],
    shape: "chegowia",
    // O domínio de produção está fora do ar; o link volta quando o deploy voltar.
    liveUrl: null,
    media: {
      type: "screens",
      url: "ChegowIA · Painel do restaurante",
      images: [
        {
          src: "/projects/chegowia-cardapio.webp",
          alt: "Painel do ChegowIA: cardápio da empresa com importação de planilha organizada por IA",
          width: 1800,
          height: 1125,
          device: "desktop",
          // [x, y, largura, altura, raio, nível] em px da imagem.
          layers: [
            // Menu lateral: empresa, item ativo e sair.
            [0, 0, 320, 1125, 0, 1],
            [20, 102, 280, 128, 16, 2],
            [15, 485, 290, 52, 12, 2],
            [15, 1070, 290, 52, 12, 2],
            // Barra de cima e o botão de tema.
            [320, 0, 1480, 80, 0, 1],
            [1721, 15, 49, 50, 12, 2],
            // Ações do cardápio e os números.
            [1128, 161, 275, 55, 12, 2],
            [1414, 161, 174, 55, 12, 2],
            [1599, 161, 161, 55, 12, 2],
            [360, 246, 456, 92, 8, 1],
            [831, 246, 457, 92, 8, 1],
            [1304, 246, 456, 92, 8, 1],
            // Importação por IA: passos, arquivo, avisos e botões.
            [360, 369, 1400, 663, 24, 1],
            [1499, 390, 234, 54, 12, 2],
            [387, 563, 438, 80, 12, 2],
            [841, 563, 438, 80, 12, 2],
            [1296, 563, 438, 80, 12, 2],
            [387, 671, 1346, 240, 16, 2],
            [407, 691, 1305, 103, 12, 3],
            [1494, 835, 218, 54, 12, 3],
            [387, 936, 665, 75, 12, 2],
            [1068, 936, 665, 75, 12, 2],
          ],
        },
        {
          src: "/projects/chegowia-loja.webp",
          alt: "Loja pública do ChegowIA no celular, com o cardápio de uma hamburgueria de demonstração",
          width: 780,
          height: 1688,
          device: "mobile",
        },
      ],
    },
  },
  {
    repo: "spellchecker",
    title: "spellchecker",
    kind: "Biblioteca npm de correção ortográfica",
    context: "Open source",
    summary:
      "Corrige português enquanto a pessoa digita, direto no navegador e sem API externa. Ao apertar espaço, troca a palavra; quando há mais de uma opção, sugere num card clicável.",
    highlights: [
      "Distância de Levenshtein (0, 1 e 2) contra um dicionário de 261 mil palavras em português.",
      "Normaliza acentos para comparar e preserva a pontuação e a maiúscula do começo da frase.",
      "Publicada como spellchecker-real-time: uma chamada liga a correção em qualquer input ou textarea.",
    ],
    stack: ["TypeScript", "fast-levenshtein", "npm"],
    shape: "spellchecker",
    media: { type: "spellDemo" },
    links: [{ label: "npm", url: "https://www.npmjs.com/package/spellchecker-real-time" }],
  },
  {
    repo: "apiTaskManagerGlobalParts",
    title: "API Kanban",
    kind: "API REST em Java para um quadro Kanban",
    context: "Desafio técnico · Global Parts",
    summary:
      "Back-end de um quadro Kanban: cria, edita, avança e exclui tarefas, e devolve o quadro agrupado em TODO, DOING e DONE.",
    highlights: [
      "Bean Validation (@NotBlank, @NotNull) nos payloads de criação e edição.",
      "O fluxo de status fica no back-end: changeStatusTask avança de TODO para DOING e de DOING para DONE.",
      "Banco e porta configurados por variáveis de ambiente, com padrões para rodar local num comando.",
    ],
    stack: ["Java 21", "Spring Boot 4", "Spring Data JPA", "MySQL", "Maven"],
    shape: "apiTask",
    media: {
      type: "terminal",
      baseUrl: "localhost:4000",
      exchanges: [
        {
          method: "GET",
          path: "/api/kanbanBoard",
          status: "200 OK",
          body: '{ "response": { "TODO": [1], "DOING": [], "DONE": [1] },\n  "message": "Dados carregados com sucesso" }',
        },
        {
          method: "POST",
          path: "/api/addTask",
          status: "201 Created",
          body: '{ "message": "Tarefa adicionada com sucesso" }',
        },
        {
          method: "PUT",
          path: "/api/changeStatusTask/1",
          status: "200 OK",
          body: '{ "message": "Status atualizado com sucesso" }',
        },
        {
          method: "DELETE",
          path: "/api/deleteTask/2",
          status: "200 OK",
          body: '{ "message": "Tarefa excluída com sucesso" }',
        },
      ],
    },
  },
  {
    repo: "taskManagerGlobalParts",
    title: "Task Manager",
    kind: "Front-end Kanban em Next.js",
    context: "Desafio técnico · Global Parts",
    summary:
      "A interface que consome a API Kanban: colunas A Fazer, Em Progresso e Concluído, com criação, edição, prioridade e troca de status das tarefas.",
    highlights: [
      "Modais de criação e edição com data de conclusão, prioridade e status inicial.",
      "Comunicação com a API isolada em utils, fora dos componentes de tela.",
      "Layout responsivo do desktop ao celular, com transições em Framer Motion.",
    ],
    stack: ["Next.js", "React", "TypeScript", "Tailwind CSS", "MUI", "Framer Motion"],
    shape: "taskManager",
    media: {
      type: "screens",
      url: "Task Manager · Quadro",
      images: [
        {
          src: "/projects/taskmanager-quadro.webp",
          alt: "Quadro Kanban do Task Manager com tarefas em A Fazer, Em Progresso e Concluído",
          width: 1800,
          height: 1125,
          device: "desktop",
          // [x, y, largura, altura, raio, nível] em px da imagem.
          layers: [
            [20, 20, 1760, 85, 4, 1],
            [20, 125, 264, 53, 4, 2],
            // Colunas, cartões e os botões de cada cartão (excluir, editar, avançar).
            [20, 198, 574, 906, 4, 1],
            [40, 279, 534, 200, 4, 2],
            [429, 429, 35, 38, 4, 3],
            [479, 429, 35, 38, 4, 3],
            [529, 429, 35, 38, 4, 3],
            [40, 499, 534, 200, 4, 2],
            [429, 649, 35, 38, 4, 3],
            [479, 649, 35, 38, 4, 3],
            [529, 649, 35, 38, 4, 3],
            [40, 719, 534, 200, 4, 2],
            [429, 869, 35, 38, 4, 3],
            [479, 869, 35, 38, 4, 3],
            [529, 869, 35, 38, 4, 3],
            [613, 198, 574, 906, 4, 1],
            [634, 279, 532, 200, 4, 2],
            [1021, 429, 35, 38, 4, 3],
            [1071, 429, 35, 38, 4, 3],
            [1121, 429, 35, 38, 4, 3],
            [634, 499, 532, 200, 4, 2],
            [1021, 649, 35, 38, 4, 3],
            [1071, 649, 35, 38, 4, 3],
            [1121, 649, 35, 38, 4, 3],
            [1206, 198, 574, 906, 4, 1],
            [1226, 279, 534, 160, 4, 2],
            [1226, 459, 534, 160, 4, 2],
          ],
        },
      ],
    },
  },
];
