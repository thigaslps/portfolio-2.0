import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  COLORS,
  circle,
  damp,
  disposeTree,
  glassMaterial,
  glyphPlane,
  glyphTexture,
  lines,
  polyline,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const KEY = 0.19;
const KEY_HEIGHT = 0.085;
const TOP = KEY_HEIGHT / 2 + 0.002;
const LETTERS = ["v", "o", "c", "e"];
const XS = [-0.33, -0.11, 0.11, 0.33];
const LOOP = 5.6;
/** Quando cada tecla desce no ciclo (a última é o espaço). */
const PRESSES = [0.2, 0.55, 0.9, 1.25, 1.85];
const ACCENT_DROP = [2.05, 2.55];
const RESET = 4.9;

const press = (time: number, at: number) => {
  const t = (time - at) / 0.28;
  return t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
};

/**
 * spellchecker: as teclas digitam "voce", o espaço desce e o acento cai na
 * tecla do e. É o que a biblioteca faz: ao apertar espaço, a palavra é corrigida.
 */
export function createKeycaps(context: StationContext): Station {
  const group = new THREE.Group();
  const board = new THREE.Group();
  group.add(board);

  const keyGeometry = new RoundedBoxGeometry(KEY, KEY_HEIGHT, KEY, 3, 0.03);
  const spaceGeometry = new RoundedBoxGeometry(0.62, KEY_HEIGHT, 0.15, 3, 0.03);

  const textures = LETTERS.map((letter) => glyphTexture(letter, context.fonts.sans, { size: 192, weight: 500, scale: 0.7 }));
  const accented = glyphTexture("ê", context.fonts.sans, { size: 192, weight: 500, scale: 0.7 });

  const keys = LETTERS.map((_, index) => {
    const key = new THREE.Group();
    const material = glassMaterial({ rim: COLORS.paper, glow: 0.7, body: 0.85 });
    const cap = new THREE.Mesh(keyGeometry, material);
    cap.renderOrder = 50;
    const glyph = glyphPlane(textures[index].texture, 0.13, 0.13);
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.y = TOP;
    glyph.renderOrder = 52;
    key.add(cap, glyph);
    key.position.x = XS[index];
    board.add(key);
    return { key, material, glyph: glyph as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, lit: 0 };
  });

  const eKey = keys[3];
  const accentedGlyph = glyphPlane(accented.texture, 0.13, 0.13, COLORS.signal) as THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >;
  accentedGlyph.rotation.x = -Math.PI / 2;
  accentedGlyph.position.y = TOP + 0.001;
  accentedGlyph.renderOrder = 53;
  eKey.key.add(accentedGlyph);

  const spaceMaterial = glassMaterial({ rim: COLORS.paper, glow: 0.6, body: 0.85 });
  const space = new THREE.Mesh(spaceGeometry, spaceMaterial);
  space.position.set(0, 0, 0.24);
  space.renderOrder = 50;
  board.add(space);

  // O circunflexo que cai: duas linhas em "^", em pé, de frente para a câmera.
  const accent = lines(context, [-0.04, 0, 0, 0, 0.035, 0, 0, 0.035, 0, 0.04, 0, 0], { width: 2.2, color: COLORS.signal });
  accent.renderOrder = 54;
  board.add(accent);

  // Faísca da correção: um anel que abre na tecla do e.
  const spark = lines(context, polyline(circle(0, 0, 1, 0, 48)), { width: 1.4, color: COLORS.signal, opacity: 0 });
  spark.renderOrder = 51;
  // Só aparece quando o acento cai: fica fora da forma da travessia.
  spark.userData.shape = false;
  board.add(spark);

  const tempColor = new THREE.Color();
  const state = { yaw: 0, pitch: 0.72 };

  return {
    object: group,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      // Movimento reduzido: o quadro final, já corrigido.
      const time = context.reduced ? 3.2 : frame.time % LOOP;
      const typed = time < RESET;

      keys.forEach((entry, index) => {
        const down = press(time, PRESSES[index]);
        const target = typed && time > PRESSES[index] ? 1 : 0;
        entry.lit = context.reduced ? target : damp(entry.lit, target, 10, frame.delta);
        // As teclas caem do alto, uma depois da outra, ao entrar na tela.
        const arrive = smoothstep(index * 0.1, index * 0.1 + 0.5, enter);
        entry.key.position.y = -down * 0.04 + (1 - arrive) * 0.4;
        entry.key.position.z = 0;
        entry.material.uniforms.uOpacity.value = arrive;
        entry.material.uniforms.uGlow.value = 0.55 + down * 1.2;
        entry.glyph.material.opacity = arrive;
        entry.glyph.material.color.copy(tempColor.copy(COLORS.muted).lerp(COLORS.paper, entry.lit)).multiplyScalar(0.8 + entry.lit * 0.5);
      });
      const spaceDown = press(time, PRESSES[4]);
      const spaceArrive = smoothstep(0.4, 0.95, enter);
      space.position.y = -spaceDown * 0.04 + (1 - spaceArrive) * 0.4;
      spaceMaterial.uniforms.uOpacity.value = spaceArrive;
      spaceMaterial.uniforms.uGlow.value = 0.5 + spaceDown * 1.4;

      // O acento cai depois do espaço e encaixa no e; aí o e vira ê.
      const drop = smoothstep(ACCENT_DROP[0], ACCENT_DROP[1], time);
      const landed = typed && time >= ACCENT_DROP[1];
      const bounce = drop < 1 ? (1 - drop) ** 2 : 0;
      accent.position.set(XS[3], TOP + 0.09 + bounce * 0.32, -0.02);
      (accent.material as LineMaterial).opacity = typed && drop > 0 && !landed ? enter * smoothstep(0, 0.25, drop) : 0;
      eKey.glyph.material.opacity = landed ? 0 : eKey.glyph.material.opacity;
      accentedGlyph.material.opacity = landed ? enter : 0;

      const sparkAge = (time - ACCENT_DROP[1]) / 0.8;
      const sparkOn = sparkAge > 0 && sparkAge < 1 && !context.reduced;
      spark.position.set(XS[3], TOP + 0.01, 0);
      spark.rotation.x = 0;
      spark.scale.set(0.08 + sparkAge * 0.22, 1, 0.08 + sparkAge * 0.22);
      (spark.material as LineMaterial).opacity = sparkOn ? (1 - sparkAge) * enter : 0;
      eKey.material.uniforms.uRim.value.copy(landed ? COLORS.signal : COLORS.paper);

      const yaw = Math.sin(frame.time * 0.4) * 0.12 + frame.pointer.x * 0.25 + frame.progress * 0.35;
      const pitch = 0.72 + frame.pointer.y * 0.1 - frame.progress * 0.12;
      state.yaw = context.reduced ? yaw : damp(state.yaw, yaw, 4, frame.delta);
      state.pitch = context.reduced ? pitch : damp(state.pitch, pitch, 4, frame.delta);
      board.rotation.set(state.pitch, state.yaw, 0, "XYZ");
    },
    dispose() {
      keyGeometry.dispose();
      spaceGeometry.dispose();
      disposeTree(group);
    },
  };
}
