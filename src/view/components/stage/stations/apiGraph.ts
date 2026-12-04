import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  COLORS,
  damp,
  disposeTree,
  glassMaterial,
  glowPoints,
  glyphPlane,
  glyphTexture,
  lines,
  setSegments,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const METHODS = ["GET", "POST", "PUT", "DELETE"];
const RADIUS = 0.5;
const TILT = 0.42;

/**
 * API Kanban: o servidor no meio e os quatro métodos da API em órbita. Cada
 * linha leva uma requisição até o servidor e traz a resposta de volta.
 */
export function createApiGraph(context: StationContext): Station {
  const group = new THREE.Group();
  const scene = new THREE.Group();
  group.add(scene);

  const serverGeometry = new RoundedBoxGeometry(0.22, 0.27, 0.22, 3, 0.03);
  const serverMaterial = glassMaterial({ rim: COLORS.signal, glow: 0.9, body: 0.85 });
  const server = new THREE.Mesh(serverGeometry, serverMaterial);
  server.renderOrder = 50;
  const slots: number[] = [];
  for (const y of [0.07, 0, -0.07]) slots.push(-0.075, y, 0.112, 0.04, y, 0.112);
  const rack = lines(context, slots, { width: 1.2, color: COLORS.paper, opacity: 0.8 });
  rack.renderOrder = 51;
  const leds = glowPoints(context, 3, COLORS.signal, 7);
  leds.points.renderOrder = 52;
  [0.07, 0, -0.07].forEach((y, i) => leds.positions.set([0.07, y, 0.113], i * 3));
  server.add(rack, leds.points);
  scene.add(server);

  const nodeGeometry = new THREE.IcosahedronGeometry(0.055, 0);
  const nodes = METHODS.map(() => {
    const material = glassMaterial({ rim: COLORS.cool, glow: 1, body: 0.7, rimPower: 1.6 });
    const mesh = new THREE.Mesh(nodeGeometry, material);
    mesh.renderOrder = 48;
    scene.add(mesh);
    return { mesh, material };
  });

  // Rótulos sempre de frente para a câmera: ficam fora do grupo que inclina.
  const labels = METHODS.map((method) => {
    const { texture, aspect } = glyphTexture(method, context.fonts.mono, { size: 96, weight: 500, scale: 0.5 });
    const height = 0.08;
    const plane = glyphPlane(texture, height * aspect, height) as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    plane.renderOrder = 55;
    group.add(plane);
    return plane;
  });

  const edges = lines(context, new Array(METHODS.length * 6).fill(0), { width: 1.1, color: COLORS.muted });
  edges.renderOrder = 47;
  group.add(edges);
  const requests = glowPoints(context, METHODS.length, COLORS.paper, 8);
  const responses = glowPoints(context, METHODS.length, COLORS.signal, 9);
  requests.points.renderOrder = 56;
  responses.points.renderOrder = 56;
  group.add(requests.points, responses.points);

  const tilt = new THREE.Matrix4();
  const node = new THREE.Vector3();
  const positions: number[] = [];
  const tempColor = new THREE.Color();
  const state = { spin: 0, yaw: 0 };

  return {
    object: group,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      const t = frame.time;
      const open = smoothstep(0.1, 0.9, enter);
      serverMaterial.uniforms.uOpacity.value = smoothstep(0, 0.5, enter);
      (rack.material as LineMaterial).opacity = smoothstep(0.2, 0.7, enter) * 0.8;
      for (let i = 0; i < 3; i++) leds.strength[i] = (0.4 + 0.6 * Math.max(0, Math.sin(t * 4 + i * 2))) * open;
      leds.points.geometry.attributes.aStrength.needsUpdate = true;

      state.spin = context.reduced ? 0.4 : state.spin + frame.delta * 0.22;
      const yaw = frame.pointer.x * 0.25 + frame.progress * 0.4;
      state.yaw = context.reduced ? yaw : damp(state.yaw, yaw, 4, frame.delta);
      server.rotation.y = state.yaw - 0.5 + Math.sin(t * 0.4) * 0.1;
      tilt.makeRotationX(TILT + frame.pointer.y * 0.1);

      positions.length = 0;
      METHODS.forEach((_, index) => {
        const angle = state.spin + state.yaw + (index / METHODS.length) * Math.PI * 2;
        node.set(Math.cos(angle) * RADIUS * open, 0, Math.sin(angle) * RADIUS * 0.85 * open).applyMatrix4(tilt);
        const { mesh, material } = nodes[index];
        mesh.position.copy(node);
        mesh.rotation.set(t * 0.6, t * 0.4 + index, 0);
        material.uniforms.uOpacity.value = open;
        // Quem está na frente fica mais claro (profundidade sem neblina).
        const near = 0.55 + 0.45 * smoothstep(-RADIUS, RADIUS, node.z);
        const label = labels[index];
        label.position.set(node.x, node.y + 0.11, node.z);
        label.material.opacity = open * near;
        positions.push(0, 0, 0, node.x, node.y, node.z);

        // Requisição vai até o servidor, resposta volta.
        const cycle = (t * 0.55 + index * 0.27) % 1;
        const goTo = smoothstep(0, 0.45, cycle);
        const back = smoothstep(0.5, 0.95, cycle);
        requests.positions.set([node.x * (1 - goTo), node.y * (1 - goTo), node.z * (1 - goTo)], index * 3);
        requests.strength[index] = cycle < 0.47 ? open * near : 0;
        responses.positions.set([node.x * back, node.y * back, node.z * back], index * 3);
        responses.strength[index] = cycle > 0.5 ? open * near : 0;
        material.uniforms.uRim.value.copy(tempColor.copy(COLORS.cool).lerp(COLORS.signal, cycle > 0.9 ? 1 : 0));
      });
      setSegments(edges, positions);
      (edges.material as LineMaterial).opacity = open * 0.7;
      for (const points of [requests, responses]) {
        points.points.geometry.attributes.position.needsUpdate = true;
        points.points.geometry.attributes.aStrength.needsUpdate = true;
      }
      server.scale.setScalar(0.75 + open * 0.25);
    },
    dispose() {
      serverGeometry.dispose();
      nodeGeometry.dispose();
      disposeTree(group);
    },
  };
}
