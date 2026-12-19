"use client";

import { useEffect, useState } from "react";
import { takeSwitchReason } from "@/lib/siteVersion";
import VersionSwitch from "@/view/components/version/VersionSwitch";

/** Quanto tempo o aviso fica sozinho na tela (ms). */
const VISIBLE_MS = 12000;

/**
 * Quando a leve abriu sozinha (o aparelho não rodaria a 3D a 60 quadros), diz por que e
 * oferece a 3D mesmo assim. Aparece uma vez por troca.
 */
export default function LiteNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (takeSwitchReason() !== "fps") return;
    setShow(true);
    const timer = window.setTimeout(() => setShow(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!show) return null;
  return (
    <div
      role="status"
      className="lite-rise fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-2xl border border-lite-seam bg-lite-night-2 p-4 text-lite-sand shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] sm:bottom-6 sm:p-5"
    >
      <p className="text-[0.95rem] leading-relaxed">
        Esta é a versão leve: neste aparelho, agora, o 3D ficaria abaixo de 60 quadros por segundo.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <VersionSwitch to="3d" className="btn btn-line min-h-11 px-4 text-sm">
          Ver em 3D mesmo assim
        </VersionSwitch>
        <button type="button" onClick={() => setShow(false)} className="btn min-h-11 px-4 text-sm text-lite-dust">
          Fechar
        </button>
      </div>
    </div>
  );
}
