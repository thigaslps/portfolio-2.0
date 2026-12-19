import type { ReactNode } from "react";

/** Moldura de janela, como a da versão 3D, nas cores da leve. */
export default function LiteFrame({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-lite-seam bg-lite-night-2 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] ${className}`}
    >
      <div className="flex h-8 shrink-0 items-center gap-3 border-b border-lite-seam px-3.5">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
          <span className="h-2 w-2 rounded-full bg-lite-sand/20" />
        </span>
        <span className="truncate font-mono text-[0.68rem] text-lite-dust">{title}</span>
      </div>
      {children}
    </div>
  );
}
