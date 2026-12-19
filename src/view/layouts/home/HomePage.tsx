"use client";

import { useRef } from "react";
import { profile } from "@/data/profile";
import { ScrollTrigger, SplitText, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { whenGateOpen } from "@/lib/siteVersion";
import ArrowIcon from "@/view/components/icons/ArrowIcon";
import { REST_SHADOW, fallLocal, fallPose } from "@/view/components/stage/fall";
import { placeInSlot } from "@/view/components/stage/placement";
import { stageController } from "@/view/components/stage/stageController";
import type { NameTarget } from "@/view/components/stage/types";
import { useStageScene } from "@/view/components/stage/useStageScene";

/** Posição de um elemento dentro de um ancestral, sem contar transformações. */
function offsetWithin(element: HTMLElement, ancestor: HTMLElement | null) {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/** O buraco negro ocupa até esta fração da altura da tela (mesmo valor no palco). */
const HOLE_MAX = 0.74;
/** Abertura: quanto dura a formação do buraco negro e quando o nome e o resto entram. */
const FORM_SECONDS = 2.1;
const COLLAPSE_AT = 0.72;
/** Sem palco (WebGL lento ou ausente), a abertura começa assim mesmo depois disto. */
const READY_TIMEOUT_MS = 1400;
/**
 * Quanto o hero fica preso na tela (em telas de rolagem) enquanto o nome cai no buraco.
 * Sem isso o buraco saía pelo topo antes das letras chegarem (no celular, logo no começo).
 */
const FALL_SCREENS = 0.7;

export default function HomePage() {
  const rootRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useStageScene("inicio", rootRef, () => ({ station: "blackHole", slot: slotRef.current, maxFrac: HOLE_MAX }));

  useGSAP(
    (_context, contextSafe) => {
      const name = nameRef.current;
      const slot = slotRef.current;
      if (!name || !slot) return;

      if (prefersReducedMotion()) {
        gsap.set([name, "[data-enter]"], { autoAlpha: 1 });
        return;
      }

      const holeCenter = () =>
        placeInSlot(slot.getBoundingClientRect(), { width: innerWidth, height: innerHeight }, HOLE_MAX);

      const split = SplitText.create(name.querySelectorAll("[data-name-line]"), {
        type: "chars",
        tag: "span",
        charsClass: "name-char",
      });
      gsap.set(name, { autoAlpha: 1 });
      // Brasa de cada letra: a mesma letra em âmbar por cima, só a opacidade muda. A letra
      // vem do CSS (`attr(data-char)`): como texto, o nome sairia dobrado ao copiar e na busca.
      const chars = split.chars as HTMLElement[];
      const embers = chars.map((char) => {
        const ember = document.createElement("span");
        ember.className = "name-ember";
        ember.setAttribute("aria-hidden", "true");
        ember.dataset.char = char.textContent ?? "";
        char.appendChild(ember);
        return ember;
      });
      // Perspectiva fixa: animada junto, ela ia a zero no fim do giro e deformava a letra.
      gsap.set(chars, { transformPerspective: 900 });

      // Abertura: um ponto de luz colapsa no buraco negro, com uma onda no espaço, e o
      // nome acende letra por letra junto. Sem o ponto, só o nome e o resto entram.
      const buildIntro = (fromPoint: boolean) => {
        const formation = { value: fromPoint ? 0 : 1 };
        stageController.intro.value = formation.value;
        const timeline = gsap.timeline({ paused: true });
        if (fromPoint) {
          timeline.to(
            formation,
            {
              value: 1,
              duration: FORM_SECONDS,
              ease: "none",
              onUpdate: () => {
                stageController.intro.value = formation.value;
              },
            },
            0,
          );
          timeline.call(
            () => {
              const hole = holeCenter();
              if (hole) stageController.ripple(hole.cx, hole.cy, 1.3);
            },
            [],
            COLLAPSE_AT,
          );
        }
        // Cada letra gira de trás para a frente, como se acendesse, e chega em brasa.
        const lettersAt = fromPoint ? COLLAPSE_AT - 0.05 : 0.35;
        timeline.from(
          split.chars,
          {
            yPercent: 60,
            rotateX: -100,
            autoAlpha: 0,
            transformOrigin: "50% 100% -60px",
            stagger: 0.05,
            duration: 1.5,
            ease: "expo.out",
          },
          lettersAt,
        );
        timeline.fromTo(
          embers,
          { autoAlpha: fromPoint ? 0.95 : 0.6 },
          { autoAlpha: 0, stagger: 0.05, duration: 1.6, ease: "power2.in" },
          lettersAt,
        );
        timeline.fromTo(
          "[data-enter]",
          { autoAlpha: 0, y: 24 },
          { autoAlpha: 1, y: 0, duration: 1.1, stagger: 0.09 },
          fromPoint ? 1.25 : 1.1,
        );
        return timeline;
      };

      // Só chegando pelo topo a abertura começa do ponto de luz.
      const atTop = window.scrollY < 10 && (!location.hash || location.hash === "#inicio");
      let intro = buildIntro(atTop);

      // Começa no primeiro quadro do palco (ou sem ele, depois de um tempo).
      // Rolar, tocar ou apertar uma tecla adianta.
      let started = false;
      const start = () => {
        if (started) return;
        started = true;
        intro.play();
      };
      // No celular o tempo só conta depois da medida de quadros: antes dela a página está
      // escondida e o palco nem começou.
      let fallback = 0;
      let gone = false;
      whenGateOpen().then(() => {
        if (!gone) fallback = window.setTimeout(start, atTop ? READY_TIMEOUT_MS : 0);
      });
      const stopWaiting = stageController.whenReady(start);
      const hurry = () => intro.timeScale(5);
      const hurryEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      hurryEvents.forEach((type) => window.addEventListener(type, hurry, { passive: true, once: true }));

      // Big Crunch do rodapé: o universo renasce no topo e a abertura toca de novo. As letras
      // voltam ao lugar antes: a abertura anima a partir de onde elas estão (engolidas).
      const replay = () => {
        started = true;
        intro.kill();
        gsap.set(chars, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
        intro = buildIntro(true);
        intro.play();
      };
      // `contextSafe`: o que o renascimento anima entra no contexto e sai junto na limpeza.
      const stopRebirth = stageController.onRebirth(contextSafe ? contextSafe(replay) : replay);

      // Saída: ao rolar, as letras caem em espiral no buraco negro, as mais perto primeiro.
      // Com o palco, quem desenha a queda é ele (com a lente e a maré do buraco); a queda
      // pelo DOM fica para quando não há WebGL.
      let origins: { x: number; y: number; width: number; height: number; delay: number }[] = [];
      const measure = () => {
        const base = rootRef.current?.getBoundingClientRect();
        const hole = placeInSlot(slot.getBoundingClientRect(), { width: innerWidth, height: innerHeight }, HOLE_MAX);
        if (!base) return;
        const raw = chars.map((char) => {
          const offset = offsetWithin(char, rootRef.current);
          return { x: base.left + offset.x + char.offsetWidth / 2, y: base.top + offset.y + char.offsetHeight / 2 };
        });
        const distances = raw.map((point) => (hole ? Math.hypot(hole.cx - point.x, hole.cy - point.y) : 0));
        const far = Math.max(...distances, 1);
        origins = raw.map((point, index) => ({
          x: point.x - base.left,
          y: point.y - base.top,
          width: chars[index].offsetWidth,
          height: chars[index].offsetHeight,
          delay: (distances[index] / far) * 0.45,
        }));
      };

      const falling: NameTarget = {
        element: name,
        chars,
        letters: () => {
          const base = rootRef.current?.getBoundingClientRect();
          if (!base) return [];
          return origins.map((origin) => ({ ...origin, x: base.left + origin.x, y: base.top + origin.y }));
        },
        fall: 0,
      };
      const stopName = stageController.registerName(falling);

      // As letras do DOM: paradas no lugar enquanto o palco desenha a queda (o CSS as
      // esconde); sem ele, caem pela mesma regra do palco (sem a lente e a maré), para a
      // troca no meio da queda não dar salto. A abertura, enquanto toca, é dona delas.
      const poseLetters = () => {
        if (intro.progress() < 1) return;
        if (name.dataset.nameGl === "on") {
          gsap.set(chars, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
          gsap.set(embers, { autoAlpha: 0 });
          return;
        }
        const base = rootRef.current?.getBoundingClientRect();
        const hole = holeCenter();
        if (!base || !hole) return;
        const center = { x: hole.cx, y: hole.cy, shadow: hole.size * REST_SHADOW };
        chars.forEach((char, index) => {
          const origin = origins[index];
          if (!origin) return;
          const rest = { ...origin, x: base.left + origin.x, y: base.top + origin.y };
          const pose = fallPose(rest, center, fallLocal(falling.fall, origin.delay), index);
          gsap.set(embers[index], { autoAlpha: pose.heat });
          gsap.set(char, {
            x: pose.x - rest.x,
            y: pose.y - rest.y,
            scale: pose.scale,
            rotation: (pose.spin * 180) / Math.PI,
            opacity: pose.alpha,
          });
        });
      };
      // O palco liga e desliga a troca no quadro dele, não na rolagem: o DOM acompanha.
      const handover = new MutationObserver(poseLetters);
      handover.observe(name, { attributes: true, attributeFilter: ["data-name-gl"] });

      ScrollTrigger.create({
        trigger: rootRef.current,
        start: "top top",
        end: () => `+=${innerHeight * FALL_SCREENS}`,
        pin: true,
        anticipatePin: 1,
        // Primeiro da página: os gatilhos de baixo medem já com o espaço deste.
        refreshPriority: 1,
        onRefresh: measure,
        onUpdate: (self) => {
          // O smoother assenta a uma fração de px do topo: menos de meio px rolado é parado.
          falling.fall = self.progress * (self.end - self.start) < 0.5 ? 0 : self.progress;
          if (intro.progress() < 1) {
            // Parado no topo (a abertura tocando de novo depois do Big Crunch): não atropela.
            if (self.progress === 0) return;
            intro.progress(1);
          }
          // Com o palco desenhando, as do DOM já estão paradas (`handover`).
          if (name.dataset.nameGl !== "on") poseLetters();
        },
      });

      // O texto de baixo sobe e some quando ele mesmo chega ao alto da tela. Pela posição
      // dele, e não pela rolagem desde o topo: no celular ele começa abaixo da dobra e
      // sumia enquanto ainda era lido.
      const foot = rootRef.current?.querySelector("[data-hero-foot]");
      if (foot) {
        gsap.to(foot, {
          y: -60,
          autoAlpha: 0,
          ease: "none",
          // Dentro do hero preso: o início conta o trecho em que ele fica parado.
          scrollTrigger: { trigger: foot, start: "top 30%", end: "bottom top", scrub: true, pinnedContainer: rootRef.current },
        });
      }

      return () => {
        gone = true;
        window.clearTimeout(fallback);
        stopWaiting();
        stopRebirth();
        stopName();
        handover.disconnect();
        intro.kill();
        hurryEvents.forEach((type) => window.removeEventListener(type, hurry));
        stageController.intro.value = 1;
      };
    },
    { scope: rootRef },
  );

  return (
    <section
      id="inicio"
      ref={rootRef}
      tabIndex={-1}
      data-stage-play
      aria-label="Apresentação"
      className="relative flex min-h-[100svh] flex-col pb-10 pt-[var(--nav-h)] sm:pb-14"
    >
      {/* Espaço do buraco negro: faixa no topo no celular, metade direita no desktop. */}
      <div
        ref={slotRef}
        aria-hidden="true"
        className="pointer-events-none min-h-[32svh] flex-1 md:min-h-[30svh] lg:absolute lg:bottom-[14%] lg:right-0 lg:top-[var(--nav-h)] lg:min-h-0 lg:w-[40%] xl:w-[50%]"
      />

      <div className="wrap relative lg:mt-auto">
        <p
          data-enter
          data-reveal
          className="label mb-6 hidden [@media(hover:hover)]:block md:absolute md:right-[clamp(1.25rem,4vw,3.5rem)] md:top-[-2rem] md:mb-0 lg:bottom-[calc(100%+1.5rem)] lg:left-[clamp(1.25rem,4vw,3.5rem)] lg:right-auto lg:top-auto"
        >
          Clique: onda · Segure: buraco negro
        </p>

        <h1 ref={nameRef} data-reveal className="select-none text-paper">
          <span
            data-name-line
            className="block text-[clamp(3.5rem,min(22vw,26svh),15rem)] font-semibold leading-[0.86] tracking-[-0.055em]"
          >
            Thiago
          </span>
          <span
            data-name-line
            className="block pl-[10vw] font-serif text-[clamp(3.5rem,min(22vw,26svh),15rem)] italic leading-[0.86] tracking-[-0.03em] md:pl-[16vw]"
          >
            Souza
          </span>
        </h1>

        <div data-hero-foot>
          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-line pt-6 md:mt-[5vh] md:grid-cols-12 md:gap-x-6">
            <p data-enter data-reveal className="label md:col-span-12 lg:col-span-2 xl:col-span-3">
              {profile.role}
            </p>
            <p
              data-enter
              data-reveal
              className="max-w-[34rem] text-lg leading-relaxed text-paper/90 md:col-span-12 md:text-xl lg:col-span-5"
            >
              {profile.intro}
            </p>
            <div
              data-enter
              data-reveal
              className="flex flex-col gap-3 sm:flex-row md:col-span-12 lg:col-span-5 lg:items-start lg:justify-end xl:col-span-4"
            >
              <a href="#projetos" className="btn btn-primary">
                Ver projetos
                <ArrowIcon direction="down" />
              </a>
              <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                LinkedIn
                <ArrowIcon />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
