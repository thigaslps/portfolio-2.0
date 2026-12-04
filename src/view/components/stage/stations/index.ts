import type { StationId } from "../types";
import { createBlackHole } from "./blackHole";
import type { Station, StationContext } from "./common";

type Factory = (context: StationContext) => Station;

const factories: Partial<Record<StationId, Factory>> = {
  blackHole: createBlackHole,
};

/** Cria o objeto 3D de uma cena (ou nada, se ainda não existir). */
export function createStation(id: StationId, context: StationContext): Station | null {
  return factories[id]?.(context) ?? null;
}
