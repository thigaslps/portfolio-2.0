import * as THREE from "three";
import { capsuleFragment, palette } from "./glsl";
import type { Placement } from "./placement";
import { createRng } from "./random";
import { sampleShape } from "./shapes";
import { additive } from "./sky";
import type { Station } from "./stations/common";
import { STATION_TINTS } from "./stations";
import type { StationId } from "./types";

/** Quanto do caminho cada grão leva para atravessar (o resto é a espera para sair). */
const FLIGHT = 0.5;
/** Rastro: quanto da viagem cabe num instante de rolagem (motion blur), em segundos. */
const BLUR_SECONDS = 0.035;
/** Rastro máximo, em fração da viagem de um grão: mais que isso vira fumaça. */
const MAX_TAIL = 0.01;

/**
 * Cada grão sai de um ponto da forma de cima (`aFrom`) e pousa num ponto da de baixo
 * (`aTo`), por uma curva com uma hélice em volta. Tudo é função da travessia (0 a 1),
 * calculada da rolagem: parar de rolar deixa a matéria girando no lugar.
 */
const vertex = /* glsl */ `
  ${palette}
  attribute vec3 aFrom;
  attribute vec3 aTo;
  /** x: quando sai (0 a 1 - voo), y: fase da hélice, z: raio da hélice, w: brilho. */
  attribute vec4 aSeed;
  uniform mat4 uFromMatrix;
  uniform mat4 uToMatrix;
  uniform float uTransit;
  uniform float uFlight;
  uniform vec2 uFade;
  uniform float uTime;
  uniform float uTail;
  uniform vec3 uBulge;
  uniform vec3 uSide;
  uniform float uRadius;
  uniform vec2 uViewport;
  uniform vec3 uTintFrom;
  uniform vec3 uTintTo;
  uniform float uIntensity;
  varying vec2 vLocal;
  varying float vLen;
  varying float vRadius;
  varying float vAlpha;
  varying vec3 vColor;

  const float PI = 3.14159265;

  vec3 travel(float f, vec3 a, vec3 b) {
    float e = f * f * (3.0 - 2.0 * f);
    vec3 c = (a + b) * 0.5 + uBulge;
    vec3 p = mix(mix(a, c, e), mix(c, b, e), e);
    float arc = sin(PI * e);
    float phi = aSeed.y + e * 7.5 + uTime * 0.45;
    return p + (uSide * cos(phi) + vec3(0.0, 0.0, 1.0) * sin(phi)) * uRadius * aSeed.z * arc;
  }

  vec2 toScreen(vec4 clip) {
    return clip.xy / clip.w * uViewport * 0.5;
  }

  void main() {
    vec3 a = (uFromMatrix * vec4(aFrom, 1.0)).xyz;
    vec3 b = (uToMatrix * vec4(aTo, 1.0)).xyz;
    float f = clamp((uTransit - aSeed.x) / uFlight, 0.0, 1.0);
    vec4 headClip = projectionMatrix * viewMatrix * vec4(travel(f, a, b), 1.0);
    vec4 tailClip = projectionMatrix * viewMatrix * vec4(travel(clamp(f - uTail, 0.0, 1.0), a, b), 1.0);
    vec2 head = toScreen(headClip);
    vec2 tail = toScreen(tailClip);

    vec2 along = head - tail;
    float len = length(along);
    vec2 dir = len > 0.001 ? along / len : vec2(1.0, 0.0);
    vec2 across = vec2(-dir.y, dir.x);
    // Mais perto da câmera, maior (1 px por unidade no plano z = 0).
    float near = clamp(projectionMatrix[1][1] * uViewport.y * 0.5 / headClip.w, 0.6, 2.2);
    float radius = (1.1 + aSeed.w * 1.1) * near;

    vec2 corner = position.xy;
    vec2 pixel = mix(tail, head, corner.x) + dir * (corner.x * 2.0 - 1.0) * radius + across * corner.y * radius;
    gl_Position = vec4(pixel / (uViewport * 0.5) * headClip.w, headClip.z, headClip.w);

    vLocal = vec2(corner.x * len + (corner.x * 2.0 - 1.0) * radius, corner.y * radius);
    vLen = len;
    vRadius = radius;

    float e = f * f * (3.0 - 2.0 * f);
    // Na forma de cima, só aparece conforme ela some; na de baixo, some conforme ela se monta.
    float leave = mix(uFade.x, 1.0, smoothstep(0.0, 0.2, e));
    float land = mix(uFade.y, 1.0, 1.0 - smoothstep(0.8, 1.0, e));
    // Nas pontas todos os grãos se juntam numa forma pequena: cada um brilha menos,
    // senão a soma estoura no bloom e vira borrão.
    float crowd = mix(0.35, 0.85, sin(PI * e));
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + aSeed.w * 3.0) + aSeed.y * 5.0);
    vAlpha = leave * land * crowd * twinkle * (0.3 + aSeed.w * 0.55) * uIntensity;
    vColor = mix(mix(uTintFrom, uTintTo, e), PAPER, aSeed.w * 0.45);
  }
`;

export type StreamEnd = {
  /** Cena (id da seção): troca de par = troca de forma. */
  key: string;
  stationId: StationId;
  station: Station;
  placement: Placement;
  presence: number;
};

export type StreamFrame = {
  from: StreamEnd;
  to: StreamEnd;
  /** 0 a 1 (de `slotTransit`). */
  transit: number;
  /** Rolagem (px) da travessia inteira: converte a velocidade em rastro. */
  span: number;
  time: number;
  velocity: number;
  viewport: { width: number; height: number };
};

export type Stream = {
  object: THREE.Object3D;
  /** `null`: nada atravessando. */
  update(frame: StreamFrame | null): void;
  dispose(): void;
};

/** Ordem pelo ângulo em volta do centro: contorno vira contorno na travessia. */
function byAngle(points: Float32Array, count: number): Float32Array {
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < count; i++) {
    cx += points[i * 3];
    cy += points[i * 3 + 1];
  }
  cx /= count;
  cy /= count;
  const order = Array.from({ length: count }, (_, i) => i);
  const angles = order.map((i) => Math.atan2(points[i * 3 + 1] - cy, points[i * 3] - cx));
  order.sort((a, b) => angles[a] - angles[b]);
  const sorted = new Float32Array(count * 3);
  order.forEach((from, to) => sorted.set(points.subarray(from * 3, from * 3 + 3), to * 3));
  return sorted;
}

/**
 * Matéria que viaja: quando um objeto some ao rolar, ele se desfaz em grãos de luz
 * que escorrem até o objeto da seção seguinte e pousam na forma dele.
 */
export function createStream(count: number): Stream {
  const geometry = new THREE.InstancedBufferGeometry();
  // Quad de quatro cantos: x vai do rabo (0) à cabeça (1), y é o lado.
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const from = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const to = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const seeds = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute("aFrom", from);
  geometry.setAttribute("aTo", to);
  geometry.setAttribute("aSeed", seeds);
  geometry.instanceCount = count;

  const uniforms = {
    uFromMatrix: { value: new THREE.Matrix4() },
    uToMatrix: { value: new THREE.Matrix4() },
    uTransit: { value: 0 },
    uFlight: { value: FLIGHT },
    uFade: { value: new THREE.Vector2(0, 0) },
    uTime: { value: 0 },
    uTail: { value: 0 },
    uBulge: { value: new THREE.Vector3() },
    uSide: { value: new THREE.Vector3(1, 0, 0) },
    uRadius: { value: 100 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uTintFrom: { value: new THREE.Color() },
    uTintTo: { value: new THREE.Color() },
    uIntensity: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    geometry,
    additive(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: capsuleFragment })),
  );
  mesh.frustumCulled = false;
  // Na frente dos objetos: os grãos entram neles ao pousar.
  mesh.renderOrder = 60;
  mesh.visible = false;

  const rng = createRng(31);
  const sampled = new WeakMap<Station, Float32Array>();
  let pair = "";

  /**
   * Pontos da forma, ordenados por ângulo. `shape()` é amostrado de novo a cada travessia
   * (o pulsar e a galáxia mudam com o tempo); a amostra das malhas, que não mudam, fica
   * guardada.
   */
  function shapeOf(station: Station): Float32Array {
    if (station.shape) return byAngle(station.shape(count, rng), count);
    let shape = sampled.get(station);
    if (!shape) {
      shape = byAngle(sampleShape(station.object, count, rng), count);
      sampled.set(station, shape);
    }
    return shape;
  }

  /** Novo par: grãos saem primeiro do lado da forma que dá para a seção seguinte. */
  function build(fromEnd: StreamEnd, toEnd: StreamEnd) {
    const a = shapeOf(fromEnd.station);
    const b = shapeOf(toEnd.station);
    from.array.set(a);
    to.array.set(b);
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < count; i++) {
      low = Math.min(low, a[i * 3 + 1]);
      high = Math.max(high, a[i * 3 + 1]);
    }
    const range = Math.max(high - low, 1e-4);
    const seedRng = createRng(97);
    for (let i = 0; i < count; i++) {
      const fromBottom = (a[i * 3 + 1] - low) / range;
      const start = (1 - FLIGHT) * Math.min(Math.max(fromBottom * 0.65 + seedRng() * 0.35, 0), 1);
      const brightness = seedRng() ** 2.2;
      seeds.setXYZW(i, start, seedRng() * Math.PI * 2, Math.sqrt(seedRng()), brightness);
    }
    from.needsUpdate = true;
    to.needsUpdate = true;
    seeds.needsUpdate = true;
    uniforms.uTintFrom.value.copy(STATION_TINTS[fromEnd.stationId]);
    uniforms.uTintTo.value.copy(STATION_TINTS[toEnd.stationId]);
  }

  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();

  function placeMatrix(matrix: THREE.Matrix4, end: StreamEnd, viewport: { width: number; height: number }) {
    const { cx, cy, size } = end.placement;
    position.set(cx - viewport.width / 2, viewport.height / 2 - cy, 0);
    scale.setScalar(size);
    matrix.compose(position, end.station.object.quaternion, scale);
  }

  return {
    object: mesh,
    update(frame) {
      const settled =
        !frame ||
        (frame.transit <= 0 && frame.from.presence > 0.99) ||
        (frame.transit >= 1 && frame.to.presence > 0.99);
      mesh.visible = !settled;
      if (!frame || settled) {
        // A próxima travessia, mesmo que do mesmo par, sai da forma de agora.
        pair = "";
        return;
      }

      const key = `${frame.from.key}>${frame.to.key}`;
      if (key !== pair) {
        pair = key;
        build(frame.from, frame.to);
      }

      const { viewport } = frame;
      placeMatrix(uniforms.uFromMatrix.value, frame.from, viewport);
      placeMatrix(uniforms.uToMatrix.value, frame.to, viewport);
      uniforms.uTransit.value = frame.transit;
      uniforms.uFade.value.set(1 - frame.from.presence, 1 - frame.to.presence);
      uniforms.uTime.value = frame.time;
      uniforms.uViewport.value.set(viewport.width, viewport.height);
      const tail = (frame.velocity * BLUR_SECONDS) / Math.max(frame.span * FLIGHT, 1);
      uniforms.uTail.value = Math.max(-MAX_TAIL, Math.min(MAX_TAIL, tail));

      // A curva abre para o lado da tela onde estão os dois objetos (longe do texto do meio)
      // e vem um pouco para a frente; a hélice gira em volta dela.
      const ax = frame.from.placement.cx;
      const bx = frame.to.placement.cx;
      const ay = frame.from.placement.cy;
      const by = frame.to.placement.cy;
      const lean = ((ax + bx) / 2 - viewport.width / 2) * 0.9;
      const reach = viewport.width * 0.32;
      uniforms.uBulge.value.set(Math.max(-reach, Math.min(reach, lean)), 0, Math.min(viewport.width, viewport.height) * 0.25);
      const dx = bx - ax;
      const dy = ay - by;
      const length = Math.hypot(dx, dy) || 1;
      uniforms.uSide.value.set(-dy / length, dx / length, 0);
      uniforms.uRadius.value = Math.min(viewport.width, viewport.height) * 0.13;
    },
    dispose() {
      geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  };
}
