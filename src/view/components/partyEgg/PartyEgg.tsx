"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/gsap";
import { stageController } from "@/view/components/particleStage/stageController";

const SECRET = "thiago";
const PARTY_MS = 8000;

/** Digitar "thiago" fora de um campo de texto liga o modo festa das partículas. */
export default function PartyEgg() {
  const [on, setOn] = useState(false);
  const typed = useRef("");
  const timer = useRef(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, [contenteditable]")) return;
      if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;

      typed.current = (typed.current + event.key.toLowerCase()).slice(-SECRET.length);
      if (typed.current !== SECRET || prefersReducedMotion()) return;

      typed.current = "";
      setOn(true);
      stageController.celebrate(PARTY_MS);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOn(false), PARTY_MS);
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      role="status"
      className={`pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-ink-2/90 px-4 py-2 font-mono text-xs text-paper backdrop-blur transition-[opacity,transform] duration-500 ease-brand ${
        on ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {on ? "Modo festa ligado por 8 segundos" : ""}
    </div>
  );
}
