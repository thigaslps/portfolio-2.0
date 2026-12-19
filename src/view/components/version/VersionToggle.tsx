"use client";

import type { SiteVersion } from "@/lib/siteVersion";
import VersionSwitch from "./VersionSwitch";

const VERSIONS: { id: SiteVersion; label: string; title: string }[] = [
  { id: "3d", label: "3D", title: "Versão 3D, com o universo em WebGL" },
  { id: "leve", label: "Leve", title: "Versão leve, sem 3D" },
];

/** As cores de cada versão: a atual preenchida, a outra em texto claro (é o que se clica). */
const TONES: Record<SiteVersion, { frame: string; current: string; other: string }> = {
  "3d": { frame: "ring-paper/25", current: "bg-paper text-ink", other: "text-paper/80 hover:text-paper" },
  leve: {
    frame: "ring-lite-sand/25",
    current: "bg-lite-amber text-lite-night",
    other: "text-lite-sand/80 hover:text-lite-amber",
  },
};

const SEGMENT =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3.5 text-sm font-medium transition-colors max-[359px]:px-3";

/**
 * As duas versões lado a lado no header, a atual preenchida: mostra que existem duas e em qual
 * a pessoa está. A outra é um link (`VersionSwitch`), que leva junto a seção da tela.
 */
export default function VersionToggle({ current, className = "" }: { current: SiteVersion; className?: string }) {
  const tone = TONES[current];
  return (
    <div
      role="group"
      aria-label="Versão do site"
      className={`inline-flex items-center rounded-full ring-1 ring-inset ${tone.frame} ${className}`}
    >
      {VERSIONS.map((version) =>
        version.id === current ? (
          <span key={version.id} aria-current="page" title={version.title} className={`${SEGMENT} ${tone.current}`}>
            {version.label}
          </span>
        ) : (
          <VersionSwitch key={version.id} to={version.id} title={version.title} className={`${SEGMENT} ${tone.other}`}>
            {version.label}
          </VersionSwitch>
        ),
      )}
    </div>
  );
}
