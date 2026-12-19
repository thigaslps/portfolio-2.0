"use client";

import { useSpellChecker } from "@/view/layouts/projects/useSpellChecker";
import LiteFrame from "./LiteFrame";

const INPUT_ID = "spellchecker-leve";

/** O que a biblioteca faz com a frase de exemplo, para o cartão não ficar vazio antes do teste. */
const PREVIEW = [
  { typed: "voce", result: "você" },
  { typed: "nao", result: "não" },
  { typed: "acentuacao", result: "acentuação" },
];

/**
 * O corretor de verdade na versão leve. O dicionário só baixa quando a pessoa pede (botão ou
 * toque no campo): a leve é para celular fraco, e ele pesa uns 700 KB. Até lá, o cartão mostra
 * o que a biblioteca corrige na frase de exemplo.
 */
export default function LiteSpellDemo() {
  const { rootRef, inputRef, status, corrections, load, playSample } = useSpellChecker(INPUT_ID, {
    loadWhenVisible: false,
  });

  const text = {
    idle: "Corrige enquanto você digita, no navegador e sem API.",
    loading: "Baixando o dicionário (261 mil palavras)…",
    ready: "Pronto. Digite sem acento e aperte espaço.",
    error: "Não foi possível baixar o dicionário agora.",
  }[status];
  const action = { idle: "Testar ao vivo", loading: "Carregando…", ready: "Ver exemplo", error: "Tentar de novo" }[status];
  const showPreview = corrections.length === 0 && status !== "ready";
  const list = showPreview ? PREVIEW.map((item, index) => ({ ...item, id: -1 - index })) : corrections;

  return (
    <LiteFrame title="spellchecker-real-time" className="flex flex-col lg:h-full">
      <div ref={rootRef} className="flex flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lite-seam px-4 py-3 sm:px-5">
          <p className="max-w-[22rem] text-sm leading-snug text-lite-dust" aria-live="polite">
            {text}
          </p>
          <button
            type="button"
            onClick={status === "ready" ? playSample : load}
            disabled={status === "loading"}
            className="btn btn-line min-h-11 px-4 text-sm disabled:cursor-wait disabled:opacity-50"
          >
            {action}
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
          onFocus={load}
          data-lenis-prevent
          placeholder="voce nao precisa de acento aqui"
          className="block min-h-[7rem] w-full flex-1 resize-none bg-transparent px-4 py-4 text-xl leading-relaxed text-lite-sand placeholder:text-lite-dust/60 focus:outline-none sm:px-5"
        />

        <div className="border-t border-lite-seam px-4 py-4 sm:px-5">
          <p className="text-sm text-lite-dust">
            {showPreview ? "O que ela corrige na frase de exemplo" : "Corrigido a cada espaço"}
          </p>
          <ol className="mt-2 min-h-[6.5rem] font-mono text-sm" aria-label={showPreview ? "Exemplo de correções" : "Correções feitas"}>
            {list.length === 0 ? (
              <li className="text-lite-dust">As correções aparecem aqui.</li>
            ) : (
              list.map((item) => (
                <li key={item.id} className="flex gap-3 py-0.5">
                  <span className="text-lite-dust line-through decoration-lite-amber/70">{item.typed}</span>
                  <span aria-hidden="true" className="text-lite-amber">
                    →
                  </span>
                  <span className="sr-only">virou</span>
                  <span className="text-lite-sand">{item.result}</span>
                </li>
              ))
            )}
          </ol>
        </div>
      </div>
    </LiteFrame>
  );
}
