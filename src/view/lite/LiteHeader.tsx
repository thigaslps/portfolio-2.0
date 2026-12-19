"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCube } from "@fortawesome/free-solid-svg-icons";
import { navLinks } from "@/data/profile";
import VersionSwitch from "@/view/components/version/VersionSwitch";
import { liteLenis, useLiteScroll } from "./liteScroll";

/** Cabeçalho da versão leve: marca do portfólio antigo, links, a troca para a 3D e o menu. */
export default function LiteHeader() {
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMenuLinkRef = useRef<HTMLAnchorElement>(null);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const openRef = useRef(false);

  // No toque o Lenis nasce depois da medida de quadros (até 0,7 s): com o menu já aberto, para.
  useLiteScroll(({ lenis }) => {
    if (openRef.current) lenis?.stop();
  });

  // Fundo depois do topo. Um quadro por vez e sem esconder ao descer: nada roda na rolagem.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setScrolled(window.scrollY > 24);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Seção atual no menu: a que cruza a faixa logo acima do meio da tela.
  useEffect(() => {
    const sections = navLinks
      .map((link) => document.getElementById(link.id))
      .filter((section): section is HTMLElement => section !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
          else setActive((current) => (current === entry.target.id ? null : current));
        }
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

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
    openRef.current = open;
    if (open) liteLenis()?.stop();
    else liteLenis()?.start();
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

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${
          scrolled && !open ? "border-lite-seam bg-lite-night/95" : "border-transparent"
        }`}
      >
        <nav aria-label="Principal" className="wrap flex h-[var(--nav-h)] items-center justify-between gap-4">
          <a href="#inicio" className="font-display text-[1.65rem] uppercase leading-none tracking-wide text-lite-sand">
            Thiago<span className="text-lite-amber">.dev</span>
          </a>

          <ul className="hidden items-center gap-8 md:flex">
            {navLinks.map((link) => (
              <li key={link.id}>
                <a
                  href={`#${link.id}`}
                  aria-current={active === link.id ? "location" : undefined}
                  className="link-draw py-2 text-sm text-lite-dust hover:text-lite-sand aria-[current=location]:text-lite-amber aria-[current=location]:[background-size:100%_1px]"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2">
            <VersionSwitch to="3d" className="btn btn-line h-11 min-h-11 gap-2 px-4 text-sm">
              <FontAwesomeIcon icon={faCube} className="h-3.5 w-3.5" />
              <span className="sm:hidden">3D</span>
              <span className="hidden sm:inline">Versão 3D</span>
            </VersionSwitch>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="menu-leve"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-lite-night-3 px-4 text-sm text-lite-sand md:hidden"
            >
              <span className="relative block h-2.5 w-4" aria-hidden="true">
                <span
                  className={`absolute left-0 top-0 h-px w-4 bg-lite-sand transition-transform duration-300 ease-brand ${
                    open ? "translate-y-[5px] rotate-45" : ""
                  }`}
                />
                <span
                  className={`absolute bottom-0 left-0 h-px w-4 bg-lite-sand transition-transform duration-300 ease-brand ${
                    open ? "-translate-y-[4px] -rotate-45" : ""
                  }`}
                />
              </span>
              {open ? "Fechar" : "Menu"}
            </button>
          </div>
        </nav>
      </header>

      {/* Irmão do header, como na 3D: cobre a tela inteira. */}
      <div
        id="menu-leve"
        className={`fixed inset-0 z-40 bg-lite-night pt-[var(--nav-h)] transition-opacity duration-300 md:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="wrap flex h-full flex-col justify-center pb-16">
          <ul className="flex flex-col gap-1">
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
                  className="flex min-h-16 items-center font-display text-6xl uppercase leading-none text-lite-sand"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div
            className={`mt-10 transition-[transform,opacity] duration-500 ease-brand ${
              open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
            }`}
            style={{ transitionDelay: open ? `${80 + navLinks.length * 50}ms` : "0ms" }}
          >
            <VersionSwitch to="3d" className="btn btn-line gap-2">
              <FontAwesomeIcon icon={faCube} className="h-3.5 w-3.5" />
              Ver a versão 3D
            </VersionSwitch>
          </div>
        </div>
      </div>
    </>
  );
}
