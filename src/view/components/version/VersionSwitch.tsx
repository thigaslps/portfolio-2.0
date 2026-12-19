"use client";

import type { MouseEvent, ReactNode } from "react";
import { LITE_PATH, switchVersion, type SiteVersion } from "@/lib/siteVersion";

type VersionSwitchProps = {
  to: SiteVersion;
  className?: string;
  title?: string;
  children: ReactNode;
};

/**
 * Link para a outra versão. Com JS, guarda a escolha da visita (a 3D não mede mais o
 * celular, nem o manda de volta) e leva junto a seção que está na tela.
 */
export default function VersionSwitch({ to, className, title, children }: VersionSwitchProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchVersion(to);
  };

  return (
    <a href={to === "3d" ? "/" : LITE_PATH} onClick={onClick} className={className} title={title}>
      {children}
    </a>
  );
}
