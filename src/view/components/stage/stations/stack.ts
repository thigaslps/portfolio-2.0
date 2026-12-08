import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import {
  COLORS,
  circle,
  damp,
  disposeTree,
  glassMaterial,
  glowPoints,
  glyphPlane,
  glyphTexture,
  lines,
  polyline,
  roundedRect,
  setSegments,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";
import { layerWeights } from "./stackFocus";
import { arrivals, routeAt, type RoutePoint } from "./stackRoute";

const WIDTH = 0.86;
const DEPTH = 0.58;
const THICK = 0.03;
const TOP = THICK / 2 + 0.002;
const LABELS = ["01  INTERFACE", "02  API", "03  DADOS", "04  DEPLOY"];
/** Altura do globo acima da placa do deploy (a requisição termina nele). */
const GLOBE_HEIGHT = 0.1;
/** Pontos do rastro da requisição e a distância entre eles (em camadas da rolagem). */
const TRAIL = 10;
const TRAIL_STEP = 0.03;
/** A cabeça da requisição acima de 1: maior e com o miolo branco, sobre a placa acesa. */
const HEAD = 2.4;

const v = (x: number, z: number, y = TOP) => new THREE.Vector3(x, y, z);
const segment = (ax: number, az: number, bx: number, bz: number, y = TOP) => [ax, y, az, bx, y, bz];

/** Tela: janela do navegador com barra, menu lateral, cartões e um gráfico. */
function interfaceArt(): number[] {
  const out: number[] = [];
  out.push(...polyline(roundedRect(0, 0.02, 0.7, 0.44, 0.02, TOP)));
  out.push(...segment(-0.35, -0.14, 0.35, -0.14));
  for (const x of [-0.31, -0.285, -0.26]) out.push(...polyline(circle(x, -0.17, 0.007, TOP, 10)));
  out.push(...segment(-0.2, -0.14, -0.2, 0.24));
  for (const z of [-0.08, -0.03, 0.02, 0.07]) out.push(...segment(-0.31, z, -0.24 + (z > 0 ? -0.02 : 0), z));
  out.push(...polyline(roundedRect(-0.04, -0.06, 0.25, 0.1, 0.012)));
  out.push(...polyline(roundedRect(0.2, -0.06, 0.2, 0.1, 0.012)));
  out.push(...polyline(roundedRect(0.08, 0.13, 0.49, 0.17, 0.012)));
  const chart = [-0.14, -0.08, -0.02, 0.04, 0.1, 0.16, 0.22, 0.29].map((x, i) =>
    v(x, 0.17 - [0.02, 0.05, 0.03, 0.08, 0.06, 0.1, 0.08, 0.12][i]),
  );
  out.push(...polyline(chart, false));
  return out;
}

/** API: um gateway no meio e serviços em volta. */
const API_NODES: [number, number][] = [
  [-0.3, -0.12],
  [-0.27, 0.15],
  [0.02, 0.2],
  [0.29, 0.12],
  [0.3, -0.13],
];
function apiArt(): number[] {
  const out: number[] = [];
  out.push(...polyline(roundedRect(0, 0, 0.16, 0.1, 0.018)));
  for (const [x, z] of API_NODES) {
    out.push(...polyline(circle(x, z, 0.03, TOP, 18)));
    const length = Math.hypot(x, z);
    const ux = x / length;
    const uz = z / length;
    out.push(...segment(ux * 0.09, uz * 0.065, x - ux * 0.03, z - uz * 0.03));
  }
  out.push(...segment(-0.3, -0.09, -0.27, 0.12));
  out.push(...segment(0.29, 0.09, 0.3, -0.1));
  return out;
}

/** Dados: três tabelas relacionadas. */
function dataArt(): number[] {
  const out: number[] = [];
  const tables: [number, number][] = [
    [-0.24, -0.08],
    [0.03, 0.1],
    [0.26, -0.1],
  ];
  for (const [x, z] of tables) {
    out.push(...polyline(roundedRect(x, z, 0.19, 0.17, 0.012)));
    out.push(...segment(x - 0.095, z - 0.045, x + 0.095, z - 0.045));
    for (const row of [-0.005, 0.03, 0.06]) out.push(...segment(x - 0.07, z + row, x + 0.04 - (row > 0.05 ? 0.03 : 0), z + row));
  }
  // Relações em ângulo reto, com o "pé de galinha" do lado N.
  out.push(...polyline([v(-0.145, -0.06), v(-0.07, -0.06), v(-0.07, 0.12), v(-0.065, 0.12)], false));
  out.push(...segment(-0.065, 0.12, -0.08, 0.105), ...segment(-0.065, 0.12, -0.08, 0.135));
  out.push(...polyline([v(0.125, 0.12), v(0.19, 0.12), v(0.19, -0.03), v(0.165, -0.03)], false));
  out.push(...segment(0.165, -0.03, 0.18, -0.045), ...segment(0.165, -0.03, 0.18, -0.015));
  return out;
}

/** Deploy: contêineres em pé e a seta até o ar. O globo gira à parte. */
function deployArt(): number[] {
  const out: number[] = [];
  const size = 0.075;
  for (const x of [-0.3, -0.2, -0.1]) {
    const y0 = TOP;
    const y1 = TOP + size;
    const half = size / 2;
    const corners = [
      [x - half, -half],
      [x + half, -half],
      [x + half, half],
      [x - half, half],
    ];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      out.push(...segment(ax, az, bx, bz, y0), ...segment(ax, az, bx, bz, y1));
      out.push(ax, y0, az, ax, y1, az);
    }
  }
  out.push(...segment(-0.04, 0, 0.07, 0), ...segment(0.07, 0, 0.05, -0.015), ...segment(0.07, 0, 0.05, 0.015));
  out.push(...polyline(roundedRect(0.22, 0, 0.3, 0.3, 0.02)));
  return out;
}

function globeArt(radius: number): number[] {
  const out: number[] = [];
  const ring = (rotate: (p: THREE.Vector3) => THREE.Vector3) =>
    polyline(circle(0, 0, radius, 0, 36).map(rotate));
  out.push(...ring((p) => p));
  out.push(...ring((p) => new THREE.Vector3(p.x, p.z, 0)));
  out.push(...ring((p) => new THREE.Vector3(0, p.z, p.x)));
  out.push(...ring((p) => new THREE.Vector3(p.x * 0.7, p.z, p.x * 0.7)));
  out.push(...polyline(circle(0, 0, radius * 0.75, radius * 0.66, 30)));
  out.push(...polyline(circle(0, 0, radius * 0.75, -radius * 0.66, 30)));
  return out;
}

type Layer = {
  group: THREE.Group;
  slab: THREE.Mesh<RoundedBoxGeometry, THREE.ShaderMaterial>;
  outline: LineSegments2;
  art: LineSegments2;
  label: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  weight: number;
};

/** "Do pixel ao banco": pilha explodida de quatro placas, a da vez em destaque. */
export function createStack(context: StationContext): Station {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  // Girada, a placa ocupa ~1,05 de largura; assim a pilha cabe no espaço dela.
  tilt.scale.setScalar(0.86);
  group.add(tilt);

  const arts = [interfaceArt(), apiArt(), dataArt(), deployArt()];
  const slabGeometry = new RoundedBoxGeometry(WIDTH, THICK, DEPTH, 3, 0.022);
  const layers: Layer[] = arts.map((art, index) => {
    const layer = new THREE.Group();
    const slab = new THREE.Mesh(slabGeometry, glassMaterial({ rim: COLORS.cool, glow: 0.6, body: 0.78 }));
    const outline = lines(context, polyline(roundedRect(0, 0, WIDTH, DEPTH, 0.024, TOP, 6)), { width: 1.2 });
    const drawing = lines(context, art, { width: 1.1 });
    const { texture, aspect } = glyphTexture(LABELS[index], context.fonts.mono, { size: 96, weight: 500, scale: 0.42 });
    const labelHeight = 0.05;
    const label = glyphPlane(texture, labelHeight * aspect, labelHeight);
    label.rotation.x = -Math.PI / 2;
    label.position.set(-WIDTH / 2 + 0.03 + (labelHeight * aspect) / 2 - labelHeight * aspect * 0.06, TOP + 0.001, DEPTH / 2 - 0.045);
    // Pintura de baixo para cima: a câmera olha de cima.
    const order = 20 + (arts.length - 1 - index) * 6;
    slab.renderOrder = order;
    outline.renderOrder = order + 1;
    drawing.renderOrder = order + 2;
    label.renderOrder = order + 3;
    layer.add(slab, outline, drawing, label);
    tilt.add(layer);
    return {
      group: layer,
      slab,
      outline,
      art: drawing,
      label: label as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>,
      weight: index === 0 ? 1 : 0,
    };
  });

  // O globo do deploy gira sozinho sobre a placa de baixo.
  const globe = lines(context, globeArt(0.085), { width: 1 });
  globe.position.set(0.22, TOP + GLOBE_HEIGHT, 0);
  globe.renderOrder = 20 + 4;
  layers[3].group.add(globe);

  // Barramento: liga as placas pelos cantos; os pacotes descem por ele e voltam.
  const bus = lines(context, new Array(2 * 3 * 6).fill(0), { width: 1, opacity: 0.5, color: COLORS.muted });
  bus.renderOrder = 19;
  tilt.add(bus);
  const BUS_POINTS: [number, number][] = [
    [-WIDTH / 2 + 0.05, -DEPTH / 2 + 0.05],
    [WIDTH / 2 - 0.05, DEPTH / 2 - 0.05],
  ];
  const PACKETS = 6;
  const packets = glowPoints(context, PACKETS, COLORS.signal, 9);
  packets.points.renderOrder = 60;
  tilt.add(packets.points);

  // A requisição que atravessa a pilha com a rolagem (`stackRoute.ts`), com rastro ao rolar.
  const request = glowPoints(context, 1 + TRAIL, COLORS.signal, 16);
  request.points.renderOrder = 61;
  // Aparece só na vez dela: fora da forma que a matéria entre as seções amostra.
  request.points.userData.shape = false;
  tilt.add(request.points);
  const globeColor = (globe.material as LineMaterial).color.clone();

  const busPositions: number[] = [];
  const temp = new THREE.Vector3();
  const landing = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tempColor = new THREE.Color();
  const state = { yaw: -0.62, pitch: 0.6, enter: 0, param: -1, speed: 0 };

  function onPlate(plate: number, x: number, z: number, out: THREE.Vector3) {
    const layer = layers[plate].group;
    return out.set(x, TOP, z).applyAxisAngle(up, layer.rotation.y).add(layer.position);
  }
  function placeOnStack(point: RoutePoint, out: THREE.Vector3) {
    onPlate(point.plate, point.x, point.z, out);
    if (point.drop > 0) out.lerp(onPlate(point.plate + 1, point.x, point.z, landing), smoothstep(0, 1, point.drop));
    out.y += point.lift * GLOBE_HEIGHT;
    return out;
  }

  return {
    object: group,
    update(frame) {
      const weights = layerWeights(frame.param, layers.length);
      const enter = context.reduced ? 1 : frame.presence;
      const explode = smoothstep(0.25, 1, enter);
      const gap = 0.05 + explode * 0.1;
      // A placa onde a requisição chega acende (só com movimento).
      const hits = context.reduced ? null : arrivals(frame.param);

      for (const [index, layer] of layers.entries()) {
        layer.weight = context.reduced ? weights[index] : damp(layer.weight, weights[index], 7, frame.delta);
      }
      layers.forEach((layer, index) => {
        const w = layer.weight;
        // A pilha se abre na camada da vez, como um livro: as de cima sobem, as de baixo descem.
        let above = 0;
        let below = 0;
        layers.forEach((other, j) => {
          if (j > index) above += other.weight;
          if (j < index) below += other.weight;
        });
        const open = (above * 0.13 - below * 0.05) * explode;
        // Cada placa chega de baixo, uma depois da outra.
        const arrive = smoothstep(index * 0.12, index * 0.12 + 0.55, enter);
        const hit = (hits?.[index] ?? 0) * arrive;
        layer.group.position.set(w * 0.05, (1.5 - index) * gap + open - 0.04 - (1 - arrive) * 0.5, w * 0.03);
        layer.group.rotation.y = (1 - arrive) * 0.6;

        const material = layer.slab.material;
        material.uniforms.uOpacity.value = arrive;
        material.uniforms.uRim.value.copy(tempColor.copy(COLORS.cool).lerp(COLORS.signal, w));
        material.uniforms.uGlow.value = 0.35 + w * 0.75 + hit * 0.6;
        material.uniforms.uBody.value = 0.42 + w * 0.4;

        const outlineMaterial = layer.outline.material as LineMaterial;
        outlineMaterial.color.copy(tempColor.copy(COLORS.muted).multiplyScalar(0.8).lerp(COLORS.signal, w)).multiplyScalar(1 + w * 0.5);
        outlineMaterial.opacity = arrive;
        const artMaterial = layer.art.material as LineMaterial;
        artMaterial.color.copy(tempColor.copy(COLORS.paper).multiplyScalar(0.75 + w * 0.6 + hit * 0.8));
        artMaterial.opacity = arrive * (0.22 + w * 0.78);
        layer.label.material.color.copy(tempColor.copy(COLORS.muted).lerp(COLORS.signal, w)).multiplyScalar(1 + w * 0.4);
        layer.label.material.opacity = arrive;
      });
      (globe.material as LineMaterial).opacity = (0.25 + layers[3].weight * 0.75) * smoothstep(0.36, 0.9, enter);
      globe.rotation.y = frame.time * 0.5;

      // Barramento entre as placas, recalculado porque elas se mexem.
      busPositions.length = 0;
      for (let i = 0; i < layers.length - 1; i++) {
        const upper = layers[i].group.position;
        const lower = layers[i + 1].group.position;
        for (const [x, z] of BUS_POINTS) {
          busPositions.push(x + upper.x, upper.y - THICK / 2, z + upper.z, x + lower.x, lower.y + THICK / 2, z + lower.z);
        }
      }
      setSegments(bus, busPositions);
      (bus.material as LineMaterial).opacity = 0.45 * explode;

      // Pacotes: descem da tela ao banco por um canto e sobem pelo outro.
      for (let p = 0; p < PACKETS; p++) {
        const cycle = (frame.time * 0.28 + p / PACKETS) % 1;
        const down = p % 2 === 0;
        const travel = down ? cycle : 1 - cycle;
        const span = travel * (layers.length - 1);
        const from = Math.min(Math.floor(span), layers.length - 2);
        const t = span - from;
        const [x, z] = BUS_POINTS[down ? 0 : 1];
        temp.lerpVectors(layers[from].group.position, layers[from + 1].group.position, t);
        packets.positions.set([x + temp.x, temp.y, z + temp.z], p * 3);
        packets.strength[p] = explode * Math.sin(cycle * Math.PI) * (context.reduced ? 0 : 1);
      }
      packets.points.geometry.attributes.position.needsUpdate = true;
      packets.points.geometry.attributes.aStrength.needsUpdate = true;

      // A requisição: a cabeça no ponto da rolagem e o rastro atrás dela, só enquanto rola.
      const route = routeAt(frame.param);
      // Pulo (a pilha voltando à tela, salto pelo menu) não é rolagem: sem rastro.
      const jumped = state.param < 0 || Math.abs(frame.param - state.param) > 0.5;
      if (jumped) state.speed = 0;
      else if (frame.delta > 0) state.speed = damp(state.speed, (frame.param - state.param) / frame.delta, 6, frame.delta);
      state.param = frame.param;
      const shown = context.reduced ? 0 : explode;
      const streak = smoothstep(0.04, 0.5, Math.abs(state.speed));
      const behind = Math.sign(state.speed) || 1;
      for (let k = 0; k <= TRAIL; k++) {
        const point = k === 0 ? route : routeAt(frame.param - behind * k * TRAIL_STEP);
        placeOnStack(point, temp);
        request.positions.set([temp.x, temp.y, temp.z], k * 3);
        const tail = k === 0 ? HEAD : (1 - k / (TRAIL + 1)) ** 2 * streak * 1.2;
        request.strength[k] = point.fade * shown * tail;
      }
      request.points.geometry.attributes.position.needsUpdate = true;
      request.points.geometry.attributes.aStrength.needsUpdate = true;
      // No ar: o globo acende quando a requisição chega nele.
      (globe.material as LineMaterial).color.copy(globeColor).multiplyScalar(1 + (context.reduced ? 0 : route.lift) * 0.9);

      // Vista isométrica que gira de leve com a rolagem e com o ponteiro.
      const yaw = -0.62 + (frame.param / layers.length) * 0.5 + frame.pointer.x * 0.16 + Math.sin(frame.time * 0.25) * 0.05;
      const pitch = 0.6 + frame.pointer.y * 0.06;
      state.yaw = context.reduced ? yaw : damp(state.yaw, yaw, 4, frame.delta);
      state.pitch = context.reduced ? pitch : damp(state.pitch, pitch, 4, frame.delta);
      tilt.rotation.set(state.pitch, state.yaw, 0, "XYZ");
    },
    dispose() {
      slabGeometry.dispose();
      disposeTree(group);
    },
  };
}
