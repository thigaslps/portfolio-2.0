"use client";

import { useSpellChecker } from "./useSpellChecker";

const INPUT_ID = "spellchecker-demo";

export default function SpellDemo() {
  const { rootRef, inputRef, status, corrections, playSample } = useSpellChecker(INPUT_ID, {
    loadWhenVisible: true,
  });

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
