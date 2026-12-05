import * as THREE from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { palette } from "../glsl";
import { createRng, gaussian } from "../random";
import { additive } from "../sky";
import {
  COLORS,
  circle,
  damp,
  disposeTree,
  glowPoints,
  lines,
  polyline,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const COUNTS = [28000, 15000, 8000];
const ARMS = 2;
const PITCH = Math.tan(THREE.MathUtils.degToRad(15));
const R0 = 0.035;
/** Velocidade angular: rotação diferencial (o centro gira mais rápido). */
const spin = (radius: number) => 0.16 / (0.12 + radius);
/** Os três empregos, do mais recente (perto do centro) ao primeiro (na borda). */
const MARKERS = [0.15, 0.29, 0.42];

/** Ângulo do braço espiral num raio. */
const armAngle = (radius: number, arm: number) => (arm * Math.PI * 2) / ARMS + Math.log(radius / R0) / PITCH;

function buildGalaxy(count: number) {
  const rng = createRng(2024);
  const orbit = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const roll = rng();
    let radius: number;
    let angle: number;
    let height: number;
    let kind: number;
    if (roll < 0.16) {
      // Bojo: denso, quente e um pouco mais alto que o disco.
      radius = Math.abs(gaussian(rng)) * 0.055;
      angle = rng() * Math.PI * 2;
      height = gaussian(rng) * 0.028 * (1 - Math.min(radius / 0.12, 0.8));
      kind = 0;
    } else if (roll < 0.9) {
      // Braços: estrelas espalhadas em volta da espiral, mais soltas longe do centro.
      radius = R0 + Math.pow(rng(), 0.85) * 0.47;
      const arm = Math.floor(rng() * ARMS);
      angle = armAngle(radius, arm) + gaussian(rng) * (0.16 + radius * 0.55);
      radius += gaussian(rng) * 0.01;
      height = gaussian(rng) * 0.007;
      kind = 1;
    } else if (roll < 0.94) {
      // Berçários de estrelas: nós vivos, presos ao braço.
      radius = 0.08 + rng() * 0.38;
      const arm = Math.floor(rng() * ARMS);
      angle = armAngle(radius, arm) + gaussian(rng) * 0.06;
      height = gaussian(rng) * 0.004;
      kind = 2;
    } else {
      // Halo: poucas estrelas soltas em volta.
      radius = Math.sqrt(rng()) * 0.56;
      angle = rng() * Math.PI * 2;
      height = gaussian(rng) * 0.05;
      kind = 3;
    }
    orbit.set([Math.max(radius, 0.002), angle, height, rng()], i * 4);
    look.set([kind, rng()], i * 2);
  }
  return { orbit, look };
}

const vertex = /* glsl */ `
  ${palette}
  attribute vec4 aOrbit;
  attribute vec2 aLook;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uReveal;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float radius = aOrbit.x;
    float angle = aOrbit.y + uTime * 0.16 / (0.12 + radius);
    // A galáxia se desenrola do centro para fora ao entrar na tela.
    float shown = smoothstep(radius - 0.05, radius, uReveal * 0.62);
    vec3 position = vec3(cos(angle) * radius, aOrbit.z, sin(angle) * radius);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;

    float kind = aLook.x;
    float size = kind == 2.0 ? 2.3 : (kind == 0.0 ? 1.15 : 1.0);
    gl_PointSize = uSize * size * (0.55 + aOrbit.w * 0.9) * uPixelRatio * clamp(uScale / 520.0, 0.7, 1.3);

    vec3 color = kind == 0.0 ? mix(AMBER, PAPER, aLook.y * 0.6) : mix(PAPER, COOL, 0.35 + aLook.y * 0.5);
    if (kind == 2.0) color = mix(SIGNAL, AMBER, aLook.y * 0.5);
    float fall = kind == 0.0 ? 1.0 : mix(1.0, 0.35, smoothstep(0.05, 0.5, radius));
    float bright = kind == 3.0 ? 0.25 : (kind == 2.0 ? 1.1 : 0.55 + aOrbit.w * 0.45);
    vColor = color;
    vAlpha = fall * bright * shown;
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.25, 1.0, d)) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

/** Brilho do núcleo, sempre de frente para a câmera. */
const coreFragment = /* glsl */ `
  ${palette}
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = dot(p, p);
    float glow = exp(-d * 9.0) * 0.9 + exp(-d * 40.0) * 1.2;
    vec3 color = mix(AMBER, vec3(1.0, 0.97, 0.92), exp(-d * 30.0)) * glow * uOpacity;
    gl_FragColor = vec4(color, 0.0);
  }
`;

export function createGalaxy(context: StationContext): Station {
  const group = new THREE.Group();
  const disk = new THREE.Group();
  group.add(disk);

  const count = COUNTS[context.tier] ?? COUNTS[2];
  const { orbit, look } = buildGalaxy(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("aOrbit", new THREE.BufferAttribute(orbit, 4));
  geometry.setAttribute("aLook", new THREE.BufferAttribute(look, 2));
  const uniforms = {
    uTime: { value: 0 },
    uSize: { value: 2.2 },
    uPixelRatio: context.pixelRatio,
    uScale: { value: 500 },
    uReveal: { value: 0 },
  };
  const stars = new THREE.Points(geometry, additive(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment })));
  stars.frustumCulled = false;
  stars.renderOrder = 30;
  disk.add(stars);

  const coreUniforms = { uOpacity: { value: 0 } };
  const core = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.34),
    additive(
      new THREE.ShaderMaterial({
        uniforms: coreUniforms,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: coreFragment,
      }),
    ),
  );
  core.renderOrder = 31;
  group.add(core);

  // Marcos da carreira: uma órbita fina e uma estrela que acende na vez dela.
  const rings = MARKERS.map((radius) => {
    const ring = lines(context, polyline(circle(0, 0, radius, 0, 96)), { width: 1, color: COLORS.muted, opacity: 0 });
    ring.renderOrder = 29;
    disk.add(ring);
    return ring;
  });
  const markers = glowPoints(context, MARKERS.length, COLORS.signal, 14);
  markers.points.renderOrder = 32;
  disk.add(markers.points);
  const markerAngles = MARKERS.map((radius, index) => armAngle(radius, index % ARMS) + 0.25);

  const tempColor = new THREE.Color();
  const state = { tilt: 0.3, turn: 0, lit: [0, 0, 0], time: 0 };

  return {
    object: group,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      state.time = frame.time;
      uniforms.uTime.value = frame.time;
      uniforms.uScale.value = frame.size;
      uniforms.uReveal.value = smoothstep(0, 0.9, enter);
      coreUniforms.uOpacity.value = smoothstep(0.1, 0.7, enter);

      // De quase perfil a inclinada; a linha do tempo gira a galáxia.
      const tilt = 0.32 + smoothstep(0, 1, enter) * 0.72 + frame.param * 0.16 + frame.pointer.y * 0.06;
      const turn = frame.param * 1.4 + frame.pointer.x * 0.15;
      state.tilt = context.reduced ? tilt : damp(state.tilt, tilt, 3, frame.delta);
      state.turn = context.reduced ? turn : damp(state.turn, turn, 3, frame.delta);
      disk.rotation.set(state.tilt, state.turn, -0.35, "XYZ");

      MARKERS.forEach((radius, index) => {
        // Emprego em foco: um terço da linha do tempo para cada.
        const focus = 1 - smoothstep(0.12, 0.24, Math.abs(frame.param * 3 - (index + 0.5)) / 3);
        state.lit[index] = context.reduced ? focus : damp(state.lit[index], focus, 5, frame.delta);
        const lit = state.lit[index] * smoothstep(0.5, 1, enter);
        const angle = markerAngles[index] + frame.time * spin(radius);
        markers.positions.set([Math.cos(angle) * radius, 0, Math.sin(angle) * radius], index * 3);
        markers.strength[index] = (0.25 + lit * 0.75) * smoothstep(0.5, 1, enter);
        const ring = rings[index].material as LineMaterial;
        ring.opacity = (0.18 + lit * 0.6) * smoothstep(0.4, 1, enter);
        ring.color.copy(tempColor.copy(COLORS.muted).lerp(COLORS.signal, lit));
      });
      markers.points.geometry.attributes.position.needsUpdate = true;
      markers.points.geometry.attributes.aStrength.needsUpdate = true;
    },
    shape(count, rng) {
      // As estrelas onde estão agora, na pose de galáxia inteira (antes de entrar ela está de perfil).
      const pose = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.04, 0, -0.35, "XYZ"));
      const point = new THREE.Vector3();
      const out = new Float32Array(count * 3);
      const total = orbit.length / 4;
      for (let i = 0; i < count; i++) {
        const j = Math.floor(rng() * total) * 4;
        const radius = orbit[j];
        const angle = orbit[j + 1] + state.time * spin(radius);
        point.set(Math.cos(angle) * radius, orbit[j + 2], Math.sin(angle) * radius).applyMatrix4(pose);
        out.set([point.x, point.y, point.z], i * 3);
      }
      return out;
    },
    dispose() {
      disposeTree(group);
    },
  };
}
