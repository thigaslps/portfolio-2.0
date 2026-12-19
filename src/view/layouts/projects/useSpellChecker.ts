"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SAMPLE = "voce nao precisa de acentuacao aqui, a correcao funciona sozinha ";

type CheckResult = {
  zeroDistance: string[] | null;
  suggestionsDistance: string[] | null;
};

export type SpellStatus = "idle" | "loading" | "ready" | "error";
export type Correction = { id: number; typed: string; result: string };

/** A mesma regra da lib: só há troca automática quando sobra uma única opção. */
function pickReplacement(result: CheckResult): string | null {
  const exact = result.zeroDistance ?? [];
  const near = result.suggestionsDistance ?? [];
  if (exact.length === 1) return exact[0];
  if (exact.length === 0 && near.length === 1) return near[0];
  return null;
}

/**
 * A demo do `spellchecker-real-time` num campo (`inputId`), para as duas versões. O dicionário
 * (~4,7 MB, uns 700 KB comprimido) baixa quando a demo aparece na tela (`loadWhenVisible`) ou
 * quando a pessoa pede (`load`), como na versão leve, feita para celular fraco.
 */
export function useSpellChecker(inputId: string, { loadWhenVisible }: { loadWhenVisible: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const loadRef = useRef<() => void>(() => {});
  const lastWord = useRef("");
  const nextId = useRef(0);
  const typing = useRef(false);
  const [status, setStatus] = useState<SpellStatus>("idle");
  const [corrections, setCorrections] = useState<Correction[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    const input = inputRef.current;
    if (!root || !input) return;

    let spaceKeyed = false;
    const captureWord = (event: KeyboardEvent) => {
      spaceKeyed = event.key === " ";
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

    // Teclado virtual do Android (Gboard) manda `keydown` com `key: "Unidentified"`, e a lib só
    // corrige no `keydown` do espaço. Espaço que chegou só pelo `input`: tira, repassa o
    // `keydown` (como no exemplo) e põe de volta depois da palavra, já trocada ou não.
    const onInput = (event: Event) => {
      const keyed = spaceKeyed;
      spaceKeyed = false;
      const { inputType, isComposing } = event as InputEvent;
      if (keyed || isComposing || !inputType?.startsWith("insert") || input.dataset.spellchecker !== "on") return;
      const caret = input.selectionStart ?? 0;
      const wordEnded = input.value[caret - 1] === " " && /\S/.test(input.value[caret - 2] ?? "");
      if (caret !== input.selectionEnd || !wordEnded) return;

      input.value = input.value.slice(0, caret - 1) + input.value.slice(caret);
      input.setSelectionRange(caret - 1, caret - 1);
      const before = input.value.length;
      input.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      const end = caret - 1 + (input.value.length - before);
      input.value = input.value.slice(0, end) + " " + input.value.slice(end);
      input.setSelectionRange(end + 1, end + 1);
    };

    input.addEventListener("keydown", captureWord);
    input.addEventListener("input", onInput);

    // A lib prende ouvintes no campo; ligar duas vezes no mesmo campo duplicaria as correções.
    if (input.dataset.spellchecker === "on") {
      setStatus("ready");
      return () => {
        input.removeEventListener("keydown", captureWord);
        input.removeEventListener("input", onInput);
      };
    }

    const load = () => {
      if (input.dataset.spellchecker === "on") return;
      input.dataset.spellchecker = "on";
      setStatus("loading");
      import("spellchecker-real-time")
        .then(({ SpellChecker }) => {
          SpellChecker(inputId, onResult);
          setStatus("ready");
        })
        .catch(() => {
          delete input.dataset.spellchecker;
          setStatus("error");
        });
    };
    loadRef.current = load;

    const observer = loadWhenVisible
      ? new IntersectionObserver(
          (entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            observer?.disconnect();
            load();
          },
          { rootMargin: "200px" },
        )
      : null;
    observer?.observe(root);

    return () => {
      observer?.disconnect();
      loadRef.current = () => {};
      input.removeEventListener("keydown", captureWord);
      input.removeEventListener("input", onInput);
    };
  }, [inputId, loadWhenVisible]);

  const load = useCallback(() => loadRef.current(), []);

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

  return { rootRef, inputRef, status, corrections, load, playSample };
}
