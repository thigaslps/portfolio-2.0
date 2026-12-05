"use client";

import { profile } from "@/data/profile";
import { scrollToSection } from "@/lib/gsap";
import ArrowIcon from "@/view/components/icons/ArrowIcon";

export default function Footer() {
  return (
    <footer className="border-t border-line py-8">
      <div className="wrap flex flex-col gap-4 font-mono text-xs text-muted lg:flex-row lg:items-center lg:justify-between">
        <p>
          © {new Date().getFullYear()} {profile.name}. Next.js, GSAP e Three.js.
        </p>
        <p className="hidden [@media(hover:hover)]:block">Dica: digite “thiago” em qualquer lugar da página.</p>
        <button
          type="button"
          onClick={() => scrollToSection("inicio")}
          className="link-draw inline-flex min-h-11 items-center gap-2 self-start whitespace-nowrap text-paper lg:self-auto"
        >
          Voltar ao topo
          <ArrowIcon direction="up" className="h-3 w-3" />
        </button>
      </div>
    </footer>
  );
}
