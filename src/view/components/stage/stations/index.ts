import type * as THREE from "three";
import type { StationId } from "../types";
import { createApiGraph } from "./apiGraph";
import { createBlackHole } from "./blackHole";
import { createChatBubble } from "./chatBubble";
import { COLORS, type Station, type StationContext } from "./common";
import { createGalaxy } from "./galaxy";
import { createKanban } from "./kanban";
import { createKeycaps } from "./keycaps";
import { createPlanet } from "./planet";
import { createPulsar } from "./pulsar";
import { createStack } from "./stack";

const factories: Record<StationId, (context: StationContext) => Station> = {
  blackHole: createBlackHole,
  stack: createStack,
  galaxy: createGalaxy,
  planet: createPlanet,
  pulsar: createPulsar,
  chegowia: createChatBubble,
  spellchecker: createKeycaps,
  apiTask: createApiGraph,
  taskManager: createKanban,
};

/** Cor do brilho de cada objeto: a da matéria que sai dele e a da luz que ele joga na página. */
export const STATION_TINTS: Record<StationId, THREE.Color> = {
  blackHole: COLORS.amber,
  chegowia: COLORS.signal,
  spellchecker: COLORS.paper,
  apiTask: COLORS.cool,
  taskManager: COLORS.paper,
  stack: COLORS.signal,
  galaxy: COLORS.amber,
  planet: COLORS.amber,
  pulsar: COLORS.cool,
};

/** Cria o objeto 3D de uma cena. */
export function createStation(id: StationId, context: StationContext): Station {
  return factories[id](context);
}
