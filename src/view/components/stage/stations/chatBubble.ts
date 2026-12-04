import * as THREE from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  COLORS,
  damp,
  disposeTree,
  glassMaterial,
  glowPoints,
  lines,
  polyline,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const DEPTH = 0.12;
const BEVEL = 0.024;
const FRONT = DEPTH / 2 + BEVEL;

/** Balão com cantos arredondados e a ponta embaixo à esquerda. */
function bubbleShape(): THREE.Shape {
  const w = 0.8;
  const h = 0.5;
  const r = 0.15;
  const left = -w / 2;
  const right = w / 2;
  const top = h / 2 + 0.05;
  const bottom = -h / 2 + 0.05;
  const shape = new THREE.Shape();
  shape.moveTo(left + r, bottom);
  shape.lineTo(-0.2, bottom);
  shape.lineTo(-0.3, bottom - 0.13);
  shape.lineTo(-0.1, bottom);
  shape.lineTo(right - r, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + r);
  shape.lineTo(right, top - r);
  shape.quadraticCurveTo(right, top, right - r, top);
  shape.lineTo(left + r, top);
  shape.quadraticCurveTo(left, top, left, top - r);
  shape.lineTo(left, bottom + r);
  shape.quadraticCurveTo(left, bottom, left + r, bottom);
  return shape;
}

/** Elipse inclinada (órbita das mensagens). */
function orbitPoints(rx: number, rz: number, steps = 90) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * rx, 0, Math.sin(a) * rz);
  });
}

/** ChegowIA: um balão de conversa de vidro digitando, com mensagens em órbita. */
export function createChatBubble(context: StationContext): Station {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const shape = bubbleShape();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: 0.02,
    bevelSegments: 5,
    curveSegments: 20,
  });
  geometry.translate(0, 0, -DEPTH / 2);
  const glass = glassMaterial({ rim: COLORS.signal, glow: 0.75, body: 0.62, rimPower: 2.4 });
  const bubble = new THREE.Mesh(geometry, glass);
  bubble.renderOrder = 50;
  body.add(bubble);

  const outlinePoints = shape.getPoints(16).map((p) => new THREE.Vector3(p.x, p.y, FRONT));
  const front = lines(context, polyline(outlinePoints), { width: 1.5, color: COLORS.signal });
  front.renderOrder = 51;
  const back = lines(
    context,
    polyline(outlinePoints.map((p) => new THREE.Vector3(p.x, p.y, -FRONT))),
    { width: 1, color: COLORS.signal, opacity: 0.35 },
  );
  back.renderOrder = 49;
  body.add(front, back);

  // Os três pontinhos de "digitando", na frente do vidro.
  const dots = glowPoints(context, 3, COLORS.paper, 19);
  dots.points.renderOrder = 52;
  body.add(dots.points);

  // Duas órbitas com mensagens passando.
  const orbits = [
    { rx: 0.54, rz: 0.32, tilt: 1.25, roll: 0.35, speed: 0.45, count: 3 },
    { rx: 0.46, rz: 0.46, tilt: 1.42, roll: -0.5, speed: -0.32, count: 2 },
  ].map((spec) => {
    const holder = new THREE.Group();
    holder.rotation.set(spec.tilt - Math.PI / 2, 0, spec.roll);
    const ring = lines(context, polyline(orbitPoints(spec.rx, spec.rz)), { width: 1, color: COLORS.muted, opacity: 0 });
    ring.renderOrder = 47;
    const satellites = glowPoints(context, spec.count, COLORS.amber, 10);
    satellites.points.renderOrder = 53;
    holder.add(ring, satellites.points);
    group.add(holder);
    return { spec, ring, satellites };
  });

  const state = { yaw: 0, pitch: 0, enter: 0 };

  return {
    object: group,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      const t = frame.time;
      glass.uniforms.uOpacity.value = smoothstep(0, 0.6, enter);
      (front.material as LineMaterial).opacity = smoothstep(0.1, 0.7, enter);
      (back.material as LineMaterial).opacity = smoothstep(0.2, 0.8, enter) * 0.35;
      body.scale.setScalar(0.7 + smoothstep(0, 1, enter) * 0.3);

      // Digitando: cada ponto sobe e acende na sua vez.
      for (let i = 0; i < 3; i++) {
        const wave = context.reduced ? 0.5 : Math.max(0, Math.sin(t * 5 - i * 0.9));
        dots.positions.set([(i - 1) * 0.15, 0.05 + wave * 0.035, FRONT + 0.01], i * 3);
        dots.strength[i] = (0.45 + wave * 0.55) * smoothstep(0.4, 1, enter);
      }
      dots.points.geometry.attributes.position.needsUpdate = true;
      dots.points.geometry.attributes.aStrength.needsUpdate = true;

      for (const { spec, ring, satellites } of orbits) {
        (ring.material as LineMaterial).opacity = smoothstep(0.3, 1, enter) * 0.4;
        for (let i = 0; i < spec.count; i++) {
          const a = t * spec.speed + (i / spec.count) * Math.PI * 2 + (1 - enter) * 2;
          satellites.positions.set([Math.cos(a) * spec.rx, 0, Math.sin(a) * spec.rz], i * 3);
          satellites.strength[i] = smoothstep(0.5, 1, enter);
        }
        satellites.points.geometry.attributes.position.needsUpdate = true;
        satellites.points.geometry.attributes.aStrength.needsUpdate = true;
      }

      const yaw = Math.sin(t * 0.5) * 0.16 + frame.pointer.x * 0.22 + frame.progress * 0.3 + (1 - enter) * 0.9;
      const pitch = 0.08 + frame.pointer.y * 0.12 - frame.progress * 0.12;
      state.yaw = context.reduced ? yaw : damp(state.yaw, yaw, 4, frame.delta);
      state.pitch = context.reduced ? pitch : damp(state.pitch, pitch, 4, frame.delta);
      body.rotation.set(state.pitch, state.yaw, 0);
    },
    dispose() {
      disposeTree(group);
    },
  };
}
