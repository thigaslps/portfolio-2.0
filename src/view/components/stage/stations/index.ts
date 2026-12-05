import type { StationId } from "../types";
import { createApiGraph } from "./apiGraph";
import { createBlackHole } from "./blackHole";
import { createChatBubble } from "./chatBubble";
import type { Station, StationContext } from "./common";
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

/** Cria o objeto 3D de uma cena. */
export function createStation(id: StationId, context: StationContext): Station {
  return factories[id](context);
}
