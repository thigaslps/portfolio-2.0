"use client";

import { useRef } from "react";
import type { ProjectMedia } from "@/types/project";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import AppFrame from "@/view/components/appFrame/AppFrame";

type TerminalMedia = Extract<ProjectMedia, { type: "terminal" }>;

/** As chamadas reais da API, digitadas uma a uma quando o terminal aparece. */
export default function ApiTerminal({ media }: { media: TerminalMedia }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const blocks = gsap.utils.toArray<HTMLElement>("[data-exchange]", rootRef.current);
      const commands = gsap.utils.toArray<HTMLElement>("[data-command]", rootRef.current);
      const outputs = gsap.utils.toArray<HTMLElement>("[data-status], [data-body]", rootRef.current);
      const root = rootRef.current;
      if (!root) return;
      // O terminal começa dentro de um painel fechado (display: none); um
      // ScrollTrigger dispararia na carga. O IntersectionObserver só vê o que aparece.
      const tl = gsap.timeline({ paused: true });

      // Começa tudo limpo; cada chamada é digitada e respondida em sequência.
      tl.set(outputs, { autoAlpha: 0 }, 0).call(
        () => commands.forEach((command) => (command.textContent = "")),
        undefined,
        0,
      );

      blocks.forEach((block) => {
        const command = block.querySelector<HTMLElement>("[data-command]");
        const status = block.querySelector<HTMLElement>("[data-status]");
        const body = block.querySelector<HTMLElement>("[data-body]");
        if (!command || !status || !body) return;

        const full = command.dataset.command ?? "";
        const typed = { chars: 0 };
        tl.to(typed, {
            chars: full.length,
            duration: full.length * 0.022,
            ease: "none",
            onUpdate: () => {
              command.textContent = full.slice(0, Math.round(typed.chars));
            },
          })
          .to(status, {
            autoAlpha: 1,
            duration: 0.5,
            scrambleText: { text: status.dataset.status ?? "", chars: "0123456789", speed: 0.6 },
          })
          .to(body, { autoAlpha: 1, duration: 0.4 }, "<0.15");
      });

      timeline.current = tl;
      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          tl.play(0);
        },
        { threshold: 0.3 },
      );
      observer.observe(root);
      return () => observer.disconnect();
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef}>
      <AppFrame title={`terminal · ${media.baseUrl}`}>
        <div
          className="max-h-[28rem] overflow-auto px-4 py-4 font-mono text-[0.8rem] leading-relaxed sm:text-sm"
          aria-label="Exemplos de chamadas à API"
          role="region"
          tabIndex={0}
        >
          {media.exchanges.map((exchange) => {
            const command = `curl -X ${exchange.method} ${media.baseUrl}${exchange.path}`;
            return (
              <div key={`${exchange.method}${exchange.path}`} data-exchange className="mb-4 last:mb-0">
                <p className="whitespace-pre-wrap break-all">
                  <span className="text-signal">$ </span>
                  <span data-command={command}>{command}</span>
                </p>
                <p data-status={exchange.status} className="text-emerald-400/90">
                  {exchange.status}
                </p>
                <pre data-body className="whitespace-pre-wrap break-words text-muted">
                  {exchange.body}
                </pre>
              </div>
            );
          })}
        </div>
      </AppFrame>
      <button
        type="button"
        onClick={() => timeline.current?.restart()}
        className="link-draw mt-3 inline-flex min-h-11 items-center font-mono text-xs text-muted hover:text-paper"
      >
        Rodar de novo
      </button>
    </div>
  );
}
