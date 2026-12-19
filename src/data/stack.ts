/** Uma camada de "Do pixel ao banco", de cima (a tela) para baixo (o deploy). */
export type StackLayer = {
  label: string;
  title: string;
  text: string;
  stack: string[];
  /** Mostra quanto esta página levou para chegar (medido no navegador). */
  arrival?: boolean;
};

export const stackLayers: StackLayer[] = [
  {
    label: "Interface",
    title: "Telas rápidas, acessíveis e fáceis de mudar",
    text: "Painéis, lojas e páginas públicas com renderização no servidor, SEO técnico e componentes que se reaproveitam.",
    stack: ["Next.js", "React", "Vue", "TypeScript", "Tailwind CSS", "Sass", "GSAP"],
  },
  {
    label: "API",
    title: "Regras de negócio em módulos com fronteira clara",
    text: "REST e tempo real com autenticação JWT, permissões por papel e integrações externas atrás de interfaces.",
    stack: ["Node.js", "NestJS", "Java", "Spring Boot", "PHP", "Socket.io"],
  },
  {
    label: "Dados",
    title: "Modelagem relacional com isolamento por empresa",
    text: "Schemas versionados em migrations e o tenant aplicado no próprio ORM, para nenhuma consulta cruzar dados de clientes.",
    stack: ["MySQL", "PostgreSQL", "Prisma", "Spring Data JPA"],
  },
  {
    label: "Deploy",
    title: "Do container local até o ar",
    text: "Ambiente local em Docker, deploy na Vercel e no Render, e cuidado com performance e SEO técnico depois do lançamento.",
    stack: ["Docker", "Vercel", "Render", "Git"],
    arrival: true,
  },
];
