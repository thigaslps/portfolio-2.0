import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  COLORS,
  damp,
  disposeTree,
  glassMaterial,
  glyphPlane,
  glyphTexture,
  lines,
  polyline,
  roundedRect,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const COLUMNS = [-0.3, 0, 0.3];
const HEADERS = ["A FAZER", "EM PROGRESSO", "CONCLUÍDO"];
const COLUMN_WIDTH = 0.27;
const COLUMN_DEPTH = 0.62;
const CARD = { w: 0.22, h: 0.022, d: 0.1 };
/** Lugares por onde cada cartão passa: [coluna, linha]. O primeiro e o último são invisíveis. */
const STATIONS: [number, number][] = [
  [0, 2],
  [0, 2],
  [0, 1],
  [0, 0],
  [1, 0],
  [2, 0],
  [2, 1],
  [2, 2],
];
const CARDS = STATIONS.length - 2;
const TICK = 1.7;
const MOVE = 0.75;

const slotPosition = ([column, row]: [number, number]) => new THREE.Vector3(COLUMNS[column], 0.02, -0.17 + row * 0.13);

/** Task Manager: quadro Kanban em que os cartões andam de coluna em coluna. */
export function createKanban(context: StationContext): Station {
  const group = new THREE.Group();
  const board = new THREE.Group();
  group.add(board);

  const frames: number[] = [];
  for (const x of COLUMNS) {
    frames.push(...polyline(roundedRect(x, 0.02, COLUMN_WIDTH, COLUMN_DEPTH, 0.02, 0)));
    frames.push(x - COLUMN_WIDTH / 2 + 0.02, 0, -0.24, x + COLUMN_WIDTH / 2 - 0.02, 0, -0.24);
  }
  const columns = lines(context, frames, { width: 1.1, color: COLORS.muted });
  columns.renderOrder = 45;
  board.add(columns);

  const headers = HEADERS.map((text, index) => {
    const { texture, aspect } = glyphTexture(text, context.fonts.mono, { size: 96, weight: 500, scale: 0.42 });
    const height = 0.035;
    const plane = glyphPlane(texture, height * aspect, height, COLORS.muted) as THREE.Mesh<
      THREE.PlaneGeometry,
      THREE.MeshBasicMaterial
    >;
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(COLUMNS[index], 0.001, -0.27);
    plane.renderOrder = 46;
    board.add(plane);
    return plane;
  });

  const cardGeometry = new RoundedBoxGeometry(CARD.w, CARD.h, CARD.d, 2, 0.01);
  const cards = Array.from({ length: CARDS }, (_, index) => {
    const card = new THREE.Group();
    const material = glassMaterial({ rim: COLORS.paper, glow: 0.7, body: 0.85 });
    const box = new THREE.Mesh(cardGeometry, material);
    box.renderOrder = 50;
    const y = CARD.h / 2 + 0.002;
    const title = lines(
      context,
      [-0.085, y, -0.02, 0.03 + (index % 3) * 0.02, y, -0.02, -0.085, y, 0.015, -0.02, y, 0.015],
      { width: 1.1, color: COLORS.paper, opacity: 0.8 },
    );
    title.renderOrder = 51;
    card.add(box, title);
    board.add(card);
    return { card, material, title };
  });

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const tempColor = new THREE.Color();
  const state = { yaw: 0, pitch: 0.85 };

  return {
    object: group,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      const clock = context.reduced ? 0 : frame.time / TICK;
      const tick = Math.floor(clock);
      const within = (clock - tick) * TICK;
      (columns.material as LineMaterial).opacity = smoothstep(0, 0.6, enter);
      headers.forEach((header) => (header.material.opacity = smoothstep(0.2, 0.8, enter)));

      cards.forEach((entry, index) => {
        const station = (tick + index) % STATIONS.length;
        const next = (station + 1) % STATIONS.length;
        // O fim da fila anda primeiro: o movimento corre como uma onda pelo quadro.
        const delay = (STATIONS.length - 1 - station) * 0.08;
        const t = smoothstep(delay, delay + MOVE, within);
        from.copy(slotPosition(STATIONS[station]));
        to.copy(slotPosition(STATIONS[next]));
        const crossing = STATIONS[station][0] !== STATIONS[next][0];
        const wraps = next === 0;
        entry.card.position.lerpVectors(from, wraps ? from : to, t);
        // Trocar de coluna é "pegar e soltar": o cartão sobe e desce em arco.
        entry.card.position.y += crossing ? Math.sin(t * Math.PI) * 0.12 : 0;
        entry.card.rotation.z = crossing ? Math.sin(t * Math.PI) * -0.12 : 0;

        let opacity = 1;
        if (station === 0) opacity = t;
        if (next === STATIONS.length - 1) opacity = 1 - t;
        if (station === STATIONS.length - 1) opacity = 0;
        if (context.reduced) opacity = station === 0 || station === STATIONS.length - 1 ? 0 : 1;
        const arrive = smoothstep(index * 0.08, index * 0.08 + 0.5, enter);
        entry.card.position.y += (1 - arrive) * 0.3;
        entry.material.uniforms.uOpacity.value = opacity * arrive;
        (entry.title.material as LineMaterial).opacity = opacity * arrive * 0.85;
        // Em movimento entre colunas, o cartão acende; concluído, fica mais apagado.
        const moving = crossing ? Math.sin(t * Math.PI) : 0;
        const done = STATIONS[station][0] === 2 ? 1 : 0;
        entry.material.uniforms.uRim.value.copy(tempColor.copy(COLORS.paper).lerp(COLORS.signal, moving));
        entry.material.uniforms.uGlow.value = 0.6 + moving * 1.2 - done * 0.25;
      });

      const yaw = Math.sin(frame.time * 0.35) * 0.1 + frame.pointer.x * 0.25 + frame.progress * 0.3;
      const pitch = 0.85 + frame.pointer.y * 0.08 - frame.progress * 0.1;
      state.yaw = context.reduced ? yaw : damp(state.yaw, yaw, 4, frame.delta);
      state.pitch = context.reduced ? pitch : damp(state.pitch, pitch, 4, frame.delta);
      board.rotation.set(state.pitch, state.yaw, 0, "XYZ");
      board.position.y = 0.04;
    },
    dispose() {
      cardGeometry.dispose();
      disposeTree(group);
    },
  };
}
