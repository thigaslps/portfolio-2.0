"use client";

import { faGithub, faLinkedinIn, faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRef, useState } from "react";
import { profile } from "@/data/profile";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import ArrowIcon from "@/view/components/icons/ArrowIcon";
import { useScrambleIn } from "@/view/components/motion/useScrambleIn";
import { useSplitReveal } from "@/view/components/motion/useSplitReveal";
import { stageController } from "@/view/components/stage/stageController";
import { useStageScene } from "@/view/components/stage/useStageScene";

const CHANNELS = [
  { label: "LinkedIn", url: profile.linkedin, icon: faLinkedinIn },
  { label: "GitHub", url: profile.github, icon: faGithub },
  { label: "WhatsApp", url: profile.whatsapp, icon: faWhatsapp },
];

/**
 * O cartão é largo (com o pulsar no canto, ocupa uns 0,8 x 0,7 do quadrado do palco). Abaixo do
 * `lg` o espaço dele é largo e baixo, e pelo menor lado ele saía com uns 190 px num celular.
 */
const CARD_FOOTPRINT = { width: 0.8, height: 0.7 };

export default function Contact() {
  const rootRef = useRef<HTMLElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef(0);
  useSplitReveal(rootRef);
  useScrambleIn(rootRef);
  const stackedRef = useRef<MediaQueryList | null>(null);
  useStageScene("contato", rootRef, () => {
    stackedRef.current ??= window.matchMedia("(max-width: 1023px)");
    const footprint = stackedRef.current.matches ? CARD_FOOTPRINT : undefined;
    return { station: "card", slot: slotRef.current, maxFrac: 0.7, footprint };
  });

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from("[data-channel]", {
        autoAlpha: 0,
        y: 20,
        stagger: 0.07,
        scrollTrigger: { trigger: "[data-channels]", start: "top 90%", once: true },
      });
    },
    { scope: rootRef },
  );

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
    } catch {
      window.location.href = `mailto:${profile.email}`;
      return;
    }
    setCopied(true);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 2400);

    // Comemoração: o cartão vira, o pulsar atrás dele vira supernova e o espaço ondula a partir
    // do botão (a supernova antes, para o som do estrondo cobrir o da onda).
    stageController.burst("contato", 1);
    const box = copyRef.current?.getBoundingClientRect();
    if (box) stageController.ripple(box.left + box.width / 2, box.top + box.height / 2, 1.6);
  };

  return (
    <section
      id="contato"
      ref={rootRef}
      tabIndex={-1}
      data-stage-play
      aria-labelledby="contato-titulo"
      className="relative flex flex-col justify-center pb-[clamp(6rem,16vh,12rem)] pt-10 lg:min-h-[100svh] lg:pt-[clamp(6rem,16vh,12rem)]"
    >
      <div className="wrap grid grid-cols-1 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <p className="label" data-scramble-in>
            Contato
          </p>
          <h2
            id="contato-titulo"
            data-split
            data-reveal
            className="mt-5 text-[clamp(3.25rem,8.5vw,8rem)] font-semibold leading-[0.88] tracking-[-0.05em]"
          >
            Vamos <span className="font-serif font-normal italic tracking-[-0.02em]">conversar</span>
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
            Para vagas e processos seletivos, o e-mail e o LinkedIn são os caminhos mais rápidos.
          </p>

          <div className="mt-12 flex flex-col gap-4 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={`mailto:${profile.email}`}
              className="link-draw break-all text-[clamp(1.35rem,3vw,2.25rem)] font-medium tracking-tight text-paper"
            >
              {profile.email}
            </a>
            <button
              ref={copyRef}
              type="button"
              onClick={copyEmail}
              className="btn btn-primary min-h-12 shrink-0 self-start px-5 sm:self-auto"
            >
              <span aria-live="polite">{copied ? "Copiado" : "Copiar e-mail"}</span>
            </button>
          </div>

          <ul data-channels className="mt-10 grid grid-cols-1 border-t border-line sm:grid-cols-3">
            {CHANNELS.map((channel) => (
              <li key={channel.label} data-channel className="border-b border-line sm:border-b-0 sm:border-r sm:last:border-r-0">
                <a
                  href={channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-16 items-center justify-between gap-3 py-5 text-paper sm:justify-center sm:px-5"
                >
                  <span className="flex items-center gap-3">
                    <FontAwesomeIcon icon={channel.icon} className="h-4 w-4 text-muted transition-colors group-hover:text-signal" />
                    {channel.label}
                  </span>
                  <ArrowIcon className="h-3 w-3 text-muted transition-transform duration-300 ease-brand group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div ref={slotRef} aria-hidden="true" className="order-first mb-6 h-[min(19rem,58svh)] sm:h-[min(20rem,58svh)] lg:order-none lg:col-span-5 lg:mb-0 lg:h-auto" />
      </div>
    </section>
  );
}
