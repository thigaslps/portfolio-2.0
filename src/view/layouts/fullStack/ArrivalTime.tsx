"use client";

import { useEffect, useState } from "react";
import { arrivalOf, formatArrival, type Arrival, type NavigationEntry } from "@/lib/arrival";

/**
 * Quanto esta página levou para chegar até quem lê, medido pelo próprio navegador
 * (Navigation Timing). Nada é enviado a lugar nenhum; sem medida, não aparece.
 */
export default function ArrivalTime() {
  const [arrival, setArrival] = useState<Arrival | null>(null);

  useEffect(() => {
    const [entry] = performance.getEntriesByType("navigation") as (PerformanceEntry & NavigationEntry)[];
    setArrival(arrivalOf(entry));
  }, []);

  if (!arrival) return null;
  return (
    <p className="label mt-6 flex items-center gap-2 normal-case tracking-normal">
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
      <span>
        {arrival.cached ? "Esta página veio do cache do seu navegador em " : "Esta página chegou até você em "}
        <span className="text-paper">{formatArrival(arrival.ms)}</span>
      </span>
    </p>
  );
}
