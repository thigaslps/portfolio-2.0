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
        },
      ],
    },
  },
];
