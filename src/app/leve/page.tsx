import type { Metadata } from "next";
import { Anton } from "next/font/google";
import { curatedProjects } from "@/data/projects";
import { getGithubRepos } from "@/lib/github";
import { mergeProjects } from "@/lib/mergeProjects";
import LiteAbout from "@/view/lite/LiteAbout";
import LiteBelt from "@/view/lite/LiteBelt";
import LiteContact from "@/view/lite/LiteContact";
import LiteExperience from "@/view/lite/LiteExperience";
import LiteFooter from "@/view/lite/LiteFooter";
import LiteHeader from "@/view/lite/LiteHeader";
import LiteHero from "@/view/lite/LiteHero";
import LiteNotice from "@/view/lite/LiteNotice";
import LiteProjects from "@/view/lite/LiteProjects";
import LiteScroll from "@/view/lite/LiteScroll";
import LiteStack from "@/view/lite/LiteStack";
import LiteTitles from "@/view/lite/LiteTitles";

// Os mesmos dados da versão 3D, renovados a cada hora.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Thiago Souza · Desenvolvedor Full Stack (versão leve)",
  // O mesmo conteúdo da 3D: a busca fica com ela.
  alternates: { canonical: "/" },
};

const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

/**
 * Versão leve: o portfólio antigo (âmbar, Anton, foto no hero) com o conteúdo de hoje e sem
 * WebGL. É para onde vai o celular que não roda a 3D a 60 quadros (`lib/siteVersion.ts`).
 */
export default async function LitePage() {
  const projects = mergeProjects(curatedProjects, await getGithubRepos());

  return (
    <div className={anton.variable}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <LiteHeader />
      <LiteNotice />
      <LiteScroll />
      <LiteTitles />
      <div className="bg-lite-night text-lite-sand">
        <main id="conteudo" tabIndex={-1}>
          <LiteHero />
          <LiteBelt />
          <LiteProjects projects={projects} />
          <LiteStack />
          <LiteExperience />
          <LiteAbout />
          <LiteContact />
        </main>
        <LiteFooter />
      </div>
    </div>
  );
}
