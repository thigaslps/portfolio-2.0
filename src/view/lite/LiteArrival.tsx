"use client";

import { useEffect, useState } from "react";
import { arrivalOf, formatArrival, type Arrival, type NavigationEntry } from "@/lib/arrival";

/** Quanto esta página levou para chegar (a mesma medida da 3D, nas cores da leve). */
export default function LiteArrival() {
  const [arrival, setArrival] = useState<Arrival | null>(null);

  useEffect(() => {
    const [entry] = performance.getEntriesByType("navigation") as (PerformanceEntry & NavigationEntry)[];
    setArrival(arrivalOf(entry));
  }, []);

  if (!arrival) return null;
  return (
    <p className="mt-6 flex items-center gap-2.5 text-sm text-lite-dust">
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lite-amber" />
      <span>
        {arrival.cached ? "Esta página veio do cache do seu navegador em " : "Esta página chegou até você em "}
        <span className="font-mono text-lite-sand">{formatArrival(arrival.ms)}</span>
      </span>
    </p>
  );
}
