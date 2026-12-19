export const profile = {
  name: "Thiago Souza",
  role: "Desenvolvedor full stack",
  email: "thiagolpssouza@gmail.com",
  github: "https://github.com/thigaslps",
  linkedin: "https://www.linkedin.com/in/thigaslps/",
  whatsapp:
    "https://wa.me/5562986251491?text=Ol%C3%A1%2C%20Thiago!%20Vi%20seu%20portf%C3%B3lio.",
  /** Apresentação do hero. */
  intro:
    "Construo produtos web de ponta a ponta: interface, API, banco e deploy. Hoje desenvolvo na ForeLegal e na Simplex Analytics, e mantenho o ChegowIA, meu SaaS para restaurantes.",
  /** Os parágrafos do "Sobre mim". */
  about: [
    "Sou o Thiago, desenvolvedor full stack. Trabalho com TypeScript de ponta a ponta: Next.js, React e Vue na interface, Node.js e NestJS na API, e PHP ou Java quando o projeto pede.",
    "Meu foco é entregar a funcionalidade inteira: modelar o banco, escrever a regra de negócio, montar a tela e acompanhar até o deploy. Foi assim que construí o ChegowIA, do zero.",
  ],
  /** A base técnica, em uma linha. */
  base: "TypeScript, Next.js, NestJS, MySQL e PostgreSQL",
};

export const navLinks = [
  { id: "projetos", label: "Projetos" },
  { id: "stack", label: "Stack" },
  { id: "experiencia", label: "Experiência" },
  { id: "contato", label: "Contato" },
] as const;
