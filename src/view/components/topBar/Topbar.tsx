"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGithub, faLinkedinIn } from "@fortawesome/free-brands-svg-icons";
import { navLinks, profile } from "@/data/profile";
import { ScrollSmoother, ScrollTrigger, gsap, useGSAP } from "@/lib/gsap";
import SoundToggle from "@/view/components/sound/SoundToggle";
import VersionToggle from "@/view/components/version/VersionToggle";

export default function Topbar() {
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMenuLinkRef = useRef<HTMLAnchorElement>(null);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Some ao descer, volta ao subir; ganha fundo depois do topo.
  useGSAP(() => {
    const header = headerRef.current;
    if (!header) return;
    const show = gsap.quickTo(header, "yPercent", { duration: 0.45, ease: "power3.out" });

    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (self) => {
        const y = self.scroll();
        setScrolled(y > 40);
        if (y < 120 || self.direction === -1) show(0);
        else show(-110);
      },
    });
  }, { scope: headerRef });

  // O menu e o botão dele somem a partir do `md` (celular deitado): aberto, travaria a página.
  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (wide.matches) setOpen(false);
    };
    onChange();
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, [open]);

  useEffect(() => {
    const smoother = ScrollSmoother.get();
    smoother?.paused(open);
    document.body.style.overflow = open ? "hidden" : "";
    if (open) firstMenuLinkRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // GitHub e LinkedIn: no celular vão para o menu, para o seletor de versão caber no header.
  const iconLink =
    "hidden h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:text-paper md:inline-flex";
  const menuExtra =
    "flex h-11 w-fit items-center gap-3 font-mono text-xs uppercase tracking-wider text-muted transition-colors hover:text-paper";

  return (
    <>
      <header
        ref={headerRef}
        data-topbar
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
          scrolled && !open ? "bg-ink/75 backdrop-blur-md" : ""
        }`}
      >
        <nav aria-label="Principal" className="wrap flex h-[var(--nav-h)] items-center justify-between gap-6">
          <a href="#inicio" className="shrink-0 whitespace-nowrap text-[0.95rem] font-medium tracking-tight">
            {profile.name}
            <span className="text-signal">.</span>
          </a>

          <ul className="hidden items-center gap-6 md:flex lg:gap-8">
            {navLinks.map((link) => (
              <li key={link.id}>
                <a
                  href={`#${link.id}`}
                  className="link-draw py-2 text-sm text-muted hover:text-paper"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-1">
            {/* No celular não cabe no header: fica no menu. */}
            <SoundToggle className="hidden md:inline-flex" />
            <a
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              data-magnetic
              className={iconLink}
            >
              <FontAwesomeIcon icon={faGithub} className="h-[18px] w-[18px]" />
            </a>
            <a
              href={profile.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              data-magnetic
              className={iconLink}
            >
              <FontAwesomeIcon icon={faLinkedinIn} className="h-[18px] w-[18px]" />
            </a>
            <VersionToggle current="3d" className="md:ml-2" />
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="menu-mobile"
              className="ml-1 inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm max-[359px]:px-3 md:hidden"
            >
              <span className="relative block h-2.5 w-4" aria-hidden="true">
                <span
                  className={`absolute left-0 top-0 h-px w-4 bg-paper transition-transform duration-300 ease-brand ${
                    open ? "translate-y-[5px] rotate-45" : ""
                  }`}
                />
                <span
                  className={`absolute bottom-0 left-0 h-px w-4 bg-paper transition-transform duration-300 ease-brand ${
                    open ? "-translate-y-[4px] -rotate-45" : ""
                  }`}
                />
              </span>
              <span className="max-[379px]:sr-only">{open ? "Fechar" : "Menu"}</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Fora do header: o GSAP move o header com transform, e um `fixed` dentro dele
          ficaria preso à altura da barra em vez de cobrir a tela. */}
      <div
        id="menu-mobile"
        className={`fixed inset-0 z-40 bg-ink pt-[var(--nav-h)] transition-opacity duration-300 md:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="wrap flex h-full flex-col justify-center pb-16">
          <ul className="flex flex-col gap-2">
            {navLinks.map((link, index) => (
              <li
                key={link.id}
                className={`transition-[transform,opacity] duration-500 ease-brand ${
                  open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
                }`}
                style={{ transitionDelay: open ? `${80 + index * 50}ms` : "0ms" }}
              >
                <a
                  ref={index === 0 ? firstMenuLinkRef : undefined}
                  href={`#${link.id}`}
                  onClick={() => setOpen(false)}
                  className="flex min-h-14 items-baseline gap-4 text-5xl font-medium tracking-tight"
                >
                  <span className="font-mono text-xs text-muted">{String(index + 1).padStart(2, "0")}</span>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div
            className={`mt-10 flex flex-col items-start gap-1 transition-[transform,opacity] duration-500 ease-brand ${
              open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
            }`}
            style={{ transitionDelay: open ? `${80 + navLinks.length * 50}ms` : "0ms" }}
          >
            <SoundToggle labeled />
            <a href={profile.github} target="_blank" rel="noopener noreferrer" className={menuExtra}>
              <FontAwesomeIcon icon={faGithub} className="h-[17px] w-[17px]" />
              GitHub
            </a>
            <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className={menuExtra}>
              <FontAwesomeIcon icon={faLinkedinIn} className="h-[17px] w-[17px]" />
              LinkedIn
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
