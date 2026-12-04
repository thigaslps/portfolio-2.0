"use client";

import { useEffect, useRef, useState } from "react";

const INPUT_ID = "spellchecker-demo";
const SAMPLE = "voce nao precisa de acentuacao aqui, a correcao funciona sozinha ";

type CheckResult = {
  zeroDistance: string[] | null;
  suggestionsDistance: string[] | null;
};

type Correction = { id: number; typed: string; result: string };

/** A mesma regra da lib: só há troca automática quando sobra uma única opção. */
function pickReplacement(result: CheckResult): string | null {
  const exact = result.zeroDistance ?? [];
  const near = result.suggestionsDistance ?? [];
  if (exact.length === 1) return exact[0];
  if (exact.length === 0 && near.length === 1) return near[0];
  return null;
}

export default function SpellDemo() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastWord = useRef("");
  const nextId = useRef(0);
  const typing = useRef(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [corrections, setCorrections] = useState<Correction[]>([]);

  // O dicionário (~4,7 MB) só baixa quando a demo aparece na tela.
  useEffect(() => {
    const root = rootRef.current;
    const input = inputRef.current;
    if (!root || !input) return;

    const captureWord = (event: KeyboardEvent) => {
      if (event.key !== " ") return;
      const before = input.value.slice(0, input.selectionStart ?? input.value.length);
      lastWord.current = before.trim().split(/\s+/).pop()?.replace(/[.,!?;:]+$/, "") ?? "";
    };

    const onResult = (result: CheckResult) => {
      const typed = lastWord.current;
      const replacement = pickReplacement(result);
      if (!typed || !replacement || replacement.toLowerCase() === typed.toLowerCase()) return;

      const id = nextId.current++;
      setCorrections((list) => [{ id, typed, result: replacement }, ...list].slice(0, 5));
    };

    input.addEventListener("keydown", captureWord);

    // A lib prende ouvintes no campo; ligar duas vezes no mesmo campo duplicaria as correções.
    if (input.dataset.spellchecker === "on") {
      setStatus("ready");
      return () => input.removeEventListener("keydown", captureWord);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        input.dataset.spellchecker = "on";
        setStatus("loading");
        import("spellchecker-real-time")
          .then(({ SpellChecker }) => {
            SpellChecker(INPUT_ID, onResult);
            setStatus("ready");
          })
          .catch(() => {
            delete input.dataset.spellchecker;
            setStatus("error");
          });
      },
      { rootMargin: "200px" },
    );

    observer.observe(root);
    return () => {
      observer.disconnect();
      input.removeEventListener("keydown", captureWord);
    };
  }, []);

  // Digita a frase de exemplo como uma pessoa: espaço dispara a correção da lib.
  const playSample = async () => {
    const input = inputRef.current;
    if (!input || typing.current || status !== "ready") return;
    typing.current = true;
    input.value = "";
    input.focus();

    for (const char of SAMPLE) {
      if (char === " ") {
        input.setSelectionRange(input.value.length, input.value.length);
        input.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      }
      input.value += char;
      input.setSelectionRange(input.value.length, input.value.length);
      await new Promise((resolve) => setTimeout(resolve, char === " " ? 140 : 45));
    }
    typing.current = false;
  };

  const statusText = {
    idle: "A demo carrega quando aparece na tela.",
    loading: "Baixando o dicionário (261 mil palavras)…",
    ready: "Pronto. Digite sem acento e aperte espaço.",
    error: "Não foi possível carregar o dicionário agora.",
  }[status];

  return (
    <div ref={rootRef} className="overflow-hidden rounded-xl border border-line bg-ink-2">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <p className="font-mono text-xs text-muted" aria-live="polite">
          {statusText}
        </p>
        <button
          type="button"
          onClick={playSample}
          disabled={status !== "ready"}
          className="btn btn-ghost min-h-11 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          Ver exemplo
        </button>
      </div>

      <label htmlFor={INPUT_ID} className="sr-only">
        Texto para testar a correção ortográfica
      </label>
      <textarea
        ref={inputRef}
        id={INPUT_ID}
        rows={3}
        spellCheck={false}
        autoComplete="off"
        placeholder="voce nao precisa de acento aqui"
        className="block w-full resize-none bg-transparent px-4 py-4 text-lg leading-relaxed text-paper placeholder:text-muted/60 focus:outline-none"
      />

      <ol className="min-h-[7.5rem] border-t border-line px-4 py-3 font-mono text-sm" aria-label="Correções feitas">
        {corrections.length === 0 ? (
          <li className="text-muted">As correções aparecem aqui.</li>
        ) : (
          corrections.map((item) => (
            <li key={item.id} className="flex gap-3 py-0.5">
              <span className="text-muted line-through decoration-signal/70">{item.typed}</span>
              <span aria-hidden="true" className="text-signal">
                →
              </span>
              <span className="sr-only">virou</span>
              <span>{item.result}</span>
            </li>
          ))
        )}
      </ol>
    </div>
  );
}
