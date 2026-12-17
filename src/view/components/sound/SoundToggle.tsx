"use client";

import { useSyncExternalStore } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faVolumeHigh, faVolumeXmark } from "@fortawesome/free-solid-svg-icons";
import { soundStore } from "./soundStore";

const ignore = () => () => {};

/**
 * Liga e desliga o som do universo. `labeled` mostra o estado por extenso (menu do
 * celular); sem ele, só o ícone (header).
 */
export default function SoundToggle({ labeled = false, className = "" }: { labeled?: boolean; className?: string }) {
  const on = useSyncExternalStore(soundStore.subscribe, soundStore.enabled, () => false);
  const supported = useSyncExternalStore(ignore, soundStore.supported, () => true);
  if (!supported) return null;

  return (
    <button
      type="button"
      onClick={soundStore.toggle}
      aria-pressed={on}
      aria-label="Som"
      title={on ? "Desligar o som" : "Ligar o som"}
      data-magnetic={labeled ? undefined : true}
      className={`inline-flex items-center justify-center rounded-full transition-colors hover:text-paper ${
        on ? "text-paper" : "text-muted"
      } ${labeled ? "h-11 gap-3 font-mono text-xs uppercase tracking-wider" : "h-11 w-11"} ${className}`}
    >
      <FontAwesomeIcon icon={on ? faVolumeHigh : faVolumeXmark} className="h-[17px] w-[17px]" />
      {labeled && <span aria-hidden="true">Som {on ? "ligado" : "desligado"}</span>}
    </button>
  );
}
