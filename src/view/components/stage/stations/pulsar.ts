import * as THREE from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { gsap } from "@/lib/gsap";
import { palette } from "../glsl";
import { createRng, type Rng } from "../random";
import { onRing, onSphere, shapeOf } from "../shapes";
import { additive } from "../sky";
import {
  COLORS,
  circle,
  damp,
  disposeTree,
  lines,
  polyline,
  smoothstep,
  type Station,
  type StationContext,
} from "./common";

const MAGNETIC_TILT = 0.5;
const BEAM_LENGTH = 0.46;
const RINGS = 3;
const SHELL = 900;

const meshVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-view.xyz);
    vUv = uv;
    gl_Position = projectionMatrix * view;
  }
`;

/** Estrela de nêutrons: miolo branco quase azul e borda mais forte. */
const starFragment = /* glsl */ `
  ${palette}
  uniform float uPower;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float facing = min(abs(dot(normalize(vNormal), normalize(vView))), 1.0);
    float edge = 1.0 - facing;
    vec3 color = mix(COOL * 1.6, vec3(1.0), facing) * (1.4 + edge * edge * 1.5) * uPower;
    gl_FragColor = vec4(color, 0.0);
  }
`;

/** Feixe: forte no eixo, some na ponta e nas bordas do cone. */
const beamFragment = /* glsl */ `
  ${palette}
  uniform float uPower;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    // Com antisserrilhado o pixel da borda pode ler a UV um pouco fora do cone:
    // pow de número negativo vira NaN e o bloom espalhava a mancha pela tela.
    float along = max(vUv.y, 0.0);
    float flicker = 0.85 + 0.15 * sin(uTime * 23.0 + along * 30.0);
    float a = pow(facing, 2.5) * pow(along, 1.6) * flicker * uPower;
    gl_FragColor = vec4(mix(COOL, vec3(1.0), along * 0.6) * a * 1.3, 0.0);
  }
`;

const glowFragment = /* glsl */ `
  ${palette}
  uniform float uPower;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = dot(p, p);
    float glow = exp(-d * 7.0) * 0.7 + exp(-d * 45.0) * 1.4;
    gl_FragColor = vec4(uColor * glow * uPower, 0.0);
  }
`;

/** Casca da supernova: cada ponto sai numa direção e apaga. */
const shellVertex = /* glsl */ `
  attribute vec4 aDirection;
  uniform float uAge;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float t = clamp(uAge, 0.0, 1.0);
    float reach = (1.0 - pow(1.0 - t, 3.0)) * (0.35 + aDirection.w * 0.35);
    vec4 view = modelViewMatrix * vec4(aDirection.xyz * reach, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = (1.4 + aDirection.w * 2.2) * uPixelRatio;
    vAlpha = step(0.001, uAge) * (1.0 - t) * (1.0 - t);
  }
`;
const shellFragment = /* glsl */ `
  ${palette}
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.2, 1.0, d)) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(SIGNAL, AMBER, 0.5) * a * 1.6, a);
  }
`;

function glowQuad(size: number, color: THREE.Color) {
  const uniforms = { uPower: { value: 0 }, uColor: { value: color.clone() } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    additive(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: meshVertex,
        fragmentShader: glowFragment,
      }),
    ),
  );
  return { mesh, uniforms };
}

/** Linhas de campo de um dipolo: r = L·sen²θ em planos em volta do eixo magnético. */
function fieldLines(): number[] {
  const out: number[] = [];
  for (const shell of [0.2, 0.3]) {
    for (let k = 0; k < 6; k++) {
      const phi = (k / 6) * Math.PI * 2;
      const points: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const theta = 0.22 + (i / 40) * (Math.PI - 0.44);
        const r = shell * Math.sin(theta) ** 2;
        points.push(
          new THREE.Vector3(r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi)),
        );
      }
      out.push(...polyline(points, false));
    }
  }
  return out;
}

/** Contato: um pulsar emitindo sinal. Copiar o e-mail vira supernova. */
export function createPulsar(context: StationContext): Station {
  const group = new THREE.Group();
  const spinner = new THREE.Group();
  const magnetic = new THREE.Group();
  magnetic.rotation.z = MAGNETIC_TILT;
  spinner.add(magnetic);
  spinner.rotation.x = 0.35;
  group.add(spinner);

  const starUniforms = { uPower: { value: 0 } };
  const star = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.04, 4),
    additive(new THREE.ShaderMaterial({ uniforms: starUniforms, vertexShader: meshVertex, fragmentShader: starFragment })),
  );
  star.renderOrder = 42;
  magnetic.add(star);

  const beamUniforms = { uPower: { value: 0 }, uTime: { value: 0 } };
  const beamMaterial = additive(
    new THREE.ShaderMaterial({ uniforms: beamUniforms, vertexShader: meshVertex, fragmentShader: beamFragment, side: THREE.DoubleSide }),
  );
  const beamGeometry = new THREE.ConeGeometry(0.075, BEAM_LENGTH, 40, 1, true);
  // Ponta do cone na estrela, abrindo para fora.
  beamGeometry.translate(0, -BEAM_LENGTH / 2, 0);
  beamGeometry.rotateX(Math.PI);
  for (const direction of [1, -1]) {
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.rotation.z = direction === 1 ? 0 : Math.PI;
    beam.renderOrder = 41;
    magnetic.add(beam);
  }

  const field = lines(context, fieldLines(), { width: 1, color: COLORS.cool, opacity: 0 });
  field.renderOrder = 40;
  magnetic.add(field);

  const corona = glowQuad(0.5, COLORS.cool);
  corona.mesh.renderOrder = 39;
  group.add(corona.mesh);

  // Anéis de sinal: saem do pulsar a cada pulso, sempre de frente para a câmera.
  const rings = Array.from({ length: RINGS }, () => {
    const ring = lines(context, polyline(circle(0, 0, 1, 0, 80).map((p) => new THREE.Vector3(p.x, p.z, 0))), {
      width: 1.2,
      color: COLORS.cool,
      opacity: 0,
    });
    ring.renderOrder = 38;
    group.add(ring);
    return ring;
  });

  // Supernova: clarão, casca de estrelas e anel largo.
  const flash = glowQuad(1.6, COLORS.amber);
  flash.mesh.renderOrder = 45;
  group.add(flash.mesh);
  const rng = createRng(7);
  const directions = new Float32Array(SHELL * 4);
  for (let i = 0; i < SHELL; i++) {
    const z = rng() * 2 - 1;
    const angle = rng() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    directions.set([r * Math.cos(angle), r * Math.sin(angle), z, rng()], i * 4);
  }
  const shellGeometry = new THREE.BufferGeometry();
  shellGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SHELL * 3), 3));
  shellGeometry.setAttribute("aDirection", new THREE.BufferAttribute(directions, 4));
  const shellUniforms = { uAge: { value: 0 }, uPixelRatio: context.pixelRatio };
  const shell = new THREE.Points(
    shellGeometry,
    additive(new THREE.ShaderMaterial({ uniforms: shellUniforms, vertexShader: shellVertex, fragmentShader: shellFragment })),
  );
  shell.frustumCulled = false;
  shell.renderOrder = 44;
  group.add(shell);

  const nova = { value: 0 };
  const state = { angle: 0, speed: 2.4, charge: 0, phase: 0 };
  // Cada pulso acende as bordas por perto quando a frente passa por elas (a luz anda na
  // frente dos anéis, que somem cedo).
  const light = { x: 0, y: 0, span: 0, power: 0, reach: 1, wave: -1 };

  return {
    object: group,
    light,
    update(frame) {
      const enter = context.reduced ? 1 : frame.presence;
      state.charge = damp(state.charge, frame.hold, 4, frame.delta);
      const boost = state.charge + frame.party;
      state.speed = damp(state.speed, 2.4 + boost * 7, 3, frame.delta);
      if (!context.reduced) state.angle += state.speed * frame.delta;
      spinner.rotation.y = context.reduced ? 0.9 : state.angle;
      spinner.rotation.x = 0.35 + frame.pointer.y * 0.1;
      group.rotation.y = frame.pointer.x * 0.2;

      // A supernova apaga o pulsar e ele se refaz.
      const reform = 1 - Math.sin(Math.min(nova.value, 1) * Math.PI) * 0.95;
      const power = smoothstep(0, 0.6, enter) * reform;
      starUniforms.uPower.value = power * (1 + boost * 0.6);
      beamUniforms.uPower.value = smoothstep(0.3, 1, enter) * reform * (1 + boost * 0.8);
      beamUniforms.uTime.value = frame.time;
      corona.uniforms.uPower.value = power * (0.55 + boost * 0.4);
      (field.material as LineMaterial).opacity = smoothstep(0.4, 1, enter) * 0.4 * reform;
      star.scale.setScalar(0.3 + smoothstep(0, 0.7, enter) * 0.7);

      // Um pulso a cada 1,1 s (mais rápido segurando). A fase anda somando: tirada do
      // tempo dividido pelo período, ela pulava quando o período muda.
      if (!context.reduced) state.phase = (state.phase + frame.delta / (1.1 / (1 + boost * 1.5))) % 1;
      rings.forEach((ring, index) => {
        const age = context.reduced ? 0.35 + index * 0.25 : (state.phase + index / RINGS) % 1;
        const radius = 0.06 + age * 0.4;
        ring.scale.setScalar(radius);
        (ring.material as LineMaterial).opacity = (1 - age) ** 2 * 0.65 * smoothstep(0.5, 1, enter) * reform;
      });

      light.power = power * (0.9 + boost * 0.5) + Math.max(0, 1 - nova.value * 2.2) * Math.sign(nova.value) * 1.5;
      light.wave = context.reduced ? -1 : state.phase * 1.8;

      const age = nova.value;
      shellUniforms.uAge.value = age;
      flash.uniforms.uPower.value = age > 0 ? Math.max(0, 1 - age * 2.2) * 2.2 : 0;
      flash.mesh.scale.setScalar(0.25 + Math.min(age * 3, 1) * 0.75);
    },
    shape(count, rng) {
      // Feixes e linhas de campo no eixo magnético (na posição de agora), a estrela e os anéis.
      group.updateMatrixWorld(true);
      const toGroup = group.matrixWorld.clone().invert().multiply(magnetic.matrixWorld);
      const segments = fieldLines();
      const point = new THREE.Vector3();
      const onAxis = (x: number, y: number, z: number): [number, number, number] => {
        point.set(x, y, z).applyMatrix4(toGroup);
        return [point.x, point.y, point.z];
      };
      const beam = (r: Rng) => {
        const along = 0.03 + r() * BEAM_LENGTH;
        const spread = 0.075 * (along / BEAM_LENGTH) * Math.sqrt(r());
        const angle = r() * Math.PI * 2;
        return onAxis(Math.cos(angle) * spread, along * (r() < 0.5 ? 1 : -1), Math.sin(angle) * spread);
      };
      const field = (r: Rng) => {
        const i = Math.floor(r() * (segments.length / 6)) * 6;
        const t = r();
        return onAxis(
          segments[i] + (segments[i + 3] - segments[i]) * t,
          segments[i + 1] + (segments[i + 4] - segments[i + 1]) * t,
          segments[i + 2] + (segments[i + 5] - segments[i + 2]) * t,
        );
      };
      return shapeOf(count, rng, [
        { weight: 0.35, at: beam },
        { weight: 0.45, at: field },
        { weight: 0.08, at: (r) => onSphere(r, 0.03) },
        { weight: 0.12, at: (r) => onRing(r, 0.06 + r() * 0.4) },
      ]);
    },
    burst(strength) {
      gsap.killTweensOf(nova);
      nova.value = 0.001;
      gsap.to(nova, {
        value: 1,
        duration: 1.6 + strength * 0.8,
        ease: "power1.out",
        onComplete: () => {
          nova.value = 0;
        },
      });
    },
    dispose() {
      gsap.killTweensOf(nova);
      beamGeometry.dispose();
      disposeTree(group);
    },
  };
}
