import { curatedProjects } from "@/data/projects";
import { getGithubRepos } from "@/lib/github";
import { mergeProjects } from "@/lib/mergeProjects";
import { gateScript } from "@/lib/siteVersion";
import Cursor from "@/view/components/cursor/Cursor";
import Stage from "@/view/components/stage/Stage";
import PartyEgg from "@/view/components/partyEgg/PartyEgg";
import SmoothScroll from "@/view/components/smoothScroll/SmoothScroll";
import Topbar from "@/view/components/topBar/Topbar";
import FrameGuard from "@/view/components/version/FrameGuard";
import About from "@/view/layouts/about/About";
import Contact from "@/view/layouts/contact/Contact";
import Experience from "@/view/layouts/experience/Experience";
import Footer from "@/view/layouts/footer/Footer";
import FullStack from "@/view/layouts/fullStack/FullStack";
import HomePage from "@/view/layouts/home/HomePage";
import Projects from "@/view/layouts/projects/Projects";

// Os dados do GitHub são buscados no servidor e renovados a cada hora.
export const revalidate = 3600;

export default async function Home() {
  const projects = mergeProjects(curatedProjects, await getGithubRepos());

  return (
    <>
      {/* No celular, mede os quadros antes de tudo e manda para /leve se não der 60. */}
      <script dangerouslySetInnerHTML={{ __html: gateScript() }} />
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <Topbar />
      <Stage />
      <PartyEgg />
      <Cursor />
      <FrameGuard />
      <SmoothScroll>
        <main id="conteudo" tabIndex={-1} className="relative">
          <HomePage />
          <Projects projects={projects} />
          <FullStack />
          <Experience />
          <About />
          <Contact />
        </main>
        <Footer />
      </SmoothScroll>
    </>
  );
}
