import { ReactNode } from "react";
import Glint from "@/view/components/stage/Glint";

type AppFrameProps = {
  title: string;
  children: ReactNode;
  className?: string;
};

/** Moldura de janela para prints e demos: barra com três pontos e título. */
export default function AppFrame({ title, children, className = "" }: AppFrameProps) {
  return (
    <div
      data-frame
      className={`relative overflow-hidden rounded-xl border border-line bg-ink-2 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] ${className}`}
    >
      <div className="flex h-9 items-center gap-3 border-b border-line bg-ink-2 px-4">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-paper/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-paper/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-paper/15" />
        </span>
        <span className="truncate font-mono text-[0.7rem] text-muted">{title}</span>
      </div>
      {children}
      <Glint inside />
    </div>
  );
}
