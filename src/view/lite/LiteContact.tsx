"use client";

import { faGithub, faLinkedinIn, faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRef, useState } from "react";
import { profile } from "@/data/profile";
import ArrowIcon from "@/view/components/icons/ArrowIcon";

const CHANNELS = [
  { label: "LinkedIn", url: profile.linkedin, icon: faLinkedinIn },
  { label: "GitHub", url: profile.github, icon: faGithub },
  { label: "WhatsApp", url: profile.whatsapp, icon: faWhatsapp },
];

/** Contato na versão leve: a faixa âmbar do portfólio antigo, agora com o e-mail na frente. */
export default function LiteContact() {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef(0);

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
  };

  return (
    <section id="contato" tabIndex={-1} aria-labelledby="contato-titulo" className="bg-lite-amber text-lite-night">
      <div className="wrap py-[clamp(5rem,14vh,9rem)]">
        <h2 id="contato-titulo" data-lite-title className="font-display text-[clamp(4.25rem,17vw,12rem)] uppercase leading-[0.9]">
          Vamos conversar
        </h2>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-lite-night/75">
          Para vagas e processos seletivos, o e-mail e o LinkedIn são os caminhos mais rápidos.
        </p>

        <div className="mt-12 flex flex-col gap-5 border-t border-lite-night/20 pt-8 md:flex-row md:items-center md:justify-between">
          <a
            href={`mailto:${profile.email}`}
            className="link-draw break-all text-[clamp(1.35rem,3.4vw,2.5rem)] font-semibold tracking-tight"
          >
            {profile.email}
          </a>
          <button type="button" onClick={copyEmail} className="btn btn-night shrink-0 self-start md:self-auto">
            <span aria-live="polite">{copied ? "Copiado" : "Copiar e-mail"}</span>
          </button>
        </div>

        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CHANNELS.map((channel) => (
            <li key={channel.label}>
              <a
                href={channel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 items-center justify-between gap-3 rounded-full border border-lite-night/25 px-5 font-semibold transition-colors duration-200 hover:bg-lite-night hover:text-lite-amber"
              >
                <span className="flex items-center gap-3">
                  <FontAwesomeIcon icon={channel.icon} className="h-4 w-4" />
                  {channel.label}
                </span>
                <ArrowIcon className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
