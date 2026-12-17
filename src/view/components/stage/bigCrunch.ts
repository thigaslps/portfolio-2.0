import { ScrollSmoother, ScrollTrigger, gsap, prefersReducedMotion, scrollToSection } from "@/lib/gsap";
import { crunchFade, crunchScale } from "./crunch";
import { stageController } from "./stageController";

/** Quanto dura a queda, o escuro no ponto e a expansão de volta. */
const CRUNCH_SECONDS = 1.15;
const HOLD_SECONDS = 0.3;
const BANG_SECONDS = 1.8;

let running = false;

/** Centro da tela no espaço do wrapper (fixo com o smoother; no fluxo da página sem ele). */
function viewportCenter(wrapper: HTMLElement): string {
  const fixed = getComputedStyle(wrapper).position === "fixed";
  const top = fixed ? 0 : wrapper.offsetTop - window.scrollY;
  return `50% ${window.innerHeight / 2 - top}px`;
}

/**
 * Big Crunch do "Voltar ao topo": a página e o palco caem juntos num ponto (a mesma
 * escala nos dois), o topo volta com a tela escura e o universo renasce do ponto,
 * com a abertura do hero tocando de novo. Sem palco ou com movimento reduzido, só rola.
 * Roda fora de componente (como `scrollToSection`): tudo o que muda é desfeito no fim.
 */
export function bigCrunch(): void {
  if (running) return;
  // O wrapper que o smoother deixa fixo na tela. Um ancestral dele com `transform`
  // passaria a ser a referência do `fixed` e a página sairia da tela.
  const smoother = ScrollSmoother.get();
  const wrapper = smoother?.wrapper();
  if (!smoother || !wrapper || prefersReducedMotion() || !stageController.isReady()) {
    scrollToSection("inicio");
    return;
  }
  running = true;
  const header = document.querySelector<HTMLElement>("[data-topbar]");
  const crunch = stageController.crunch;
  const fading = header ? [wrapper, header] : [wrapper];
  // Invisível, a página não pode receber clique nem foco (o `inert` sai no fim).
  const setInert = (on: boolean) => fading.forEach((element) => (element.inert = on));
  // Um refresh no meio (resize, rotação) mede tudo encolhido: refaz no fim, sem a escala.
  let refreshed = false;
  const onRefresh = () => {
    refreshed = true;
  };

  let rising = false;
  const apply = () => {
    gsap.set(wrapper, { scale: crunchScale(crunch.value) });
    gsap.set(fading, { opacity: crunchFade(crunch.value, rising) });
  };
  const finish = () => {
    smoother.paused(false);
    crunch.value = 0;
    crunch.bang = 0;
    gsap.set(fading, { clearProps: "opacity" });
    gsap.set(wrapper, { clearProps: "transform,transformOrigin" });
    setInert(false);
    document.getElementById("inicio")?.focus({ preventScroll: true });
    ScrollTrigger.removeEventListener("refresh", onRefresh);
    if (refreshed) ScrollTrigger.refresh();
    running = false;
  };

  // Rolar no meio da queda não leva a lugar nenhum: tudo volta ao topo.
  smoother.paused(true);
  setInert(true);
  ScrollTrigger.addEventListener("refresh", onRefresh);
  gsap.set(wrapper, { transformOrigin: viewportCenter(wrapper) });
  stageController.emit({ type: "crunch", seconds: CRUNCH_SECONDS });
  gsap
    .timeline({ onComplete: finish, onInterrupt: finish })
    .to(crunch, { value: 1, duration: CRUNCH_SECONDS, ease: "power3.in", onUpdate: apply })
    .call(
      () => {
        // No escuro: volta ao topo de uma vez e o universo renasce do ponto. O smoother
        // mede a seção pelo retângulo na tela: sem a escala nesse instante (a página
        // está invisível), senão ele calcula o topo encolhido e quase não sai do lugar.
        gsap.set(wrapper, { scale: 1 });
        smoother.paused(false);
        scrollToSection("inicio", false);
        gsap.set(wrapper, { transformOrigin: viewportCenter(wrapper), scale: crunchScale(crunch.value) });
        crunch.bang = 1;
        rising = true;
        stageController.emit({ type: "bang" });
        stageController.ripple(window.innerWidth / 2, window.innerHeight / 2, 1.8);
        stageController.rebirth();
      },
      [],
      `+=${HOLD_SECONDS}`,
    )
    .to(crunch, { bang: 0, duration: 0.7, ease: "power2.out" })
    .to(crunch, { value: 0, duration: BANG_SECONDS, ease: "expo.out", onUpdate: apply }, "<");
}
