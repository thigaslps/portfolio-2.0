import * as THREE from "three";
import { palette, pointLens } from "./glsl";
import {
  equatorial,
  placeFromTimeZone,
  siderealTime,
  skyBasis,
  toView,
  zenithInView,
  type Basis,
  type Vec3,
} from "./celestialMath";
import { additive, capsuleQuad, capsuleVertex } from "./sky";
import { glyphTexture } from "./stations/common";

/** `public/sky/sky.json`, gerado por `scripts/build-sky.mjs`. */
type SkyData = {
  /** Por estrela: ascensão reta, declinação (rad), magnitude e índice de cor B-V. */
  stars: number[];
  figures: { name: string; lines: number[] }[];
};

const DEGREE = Math.PI / 180;
/** Graus do centro da vista até o canto da tela. */
const VIEW_RADIUS = 58;
/** A vista desce para o sul com a rolagem (graus por tela), até o limite. */
const PAN_PER_SCREEN = 1.4;
const MAX_PAN = 45;
/** Altura dos nomes das constelações (px) e o respiro entre a figura e o nome. */
const LABEL_HEIGHT = 28;
const LABEL_GAP = 14;
/** Na qualidade mais baixa, só as estrelas até esta magnitude (os dados vêm em ordem de brilho). */
const LOW_TIER_MAGNITUDE = 4;

/** Ponto da vista na tela (px, y para cima): estereográfica a partir do centro. */
const place = /* glsl */ `
  uniform mat3 uBasis;
  uniform vec3 uZenith;
  uniform float uScale;
  uniform vec2 uParallax;

  // Na tela, com a lente; seen some abaixo do horizonte e atrás da vista.
  vec2 skyPoint(vec3 direction, out float seen, out float gain) {
    vec3 v = uBasis * direction;
    seen = smoothstep(-0.01, 0.06, dot(v, uZenith)) * step(-0.3, v.z);
    vec2 p = uViewport * 0.5 + v.xy * (2.0 * uScale / max(1.0 + v.z, 0.05)) + uParallax * 4.0;
    return lens(p, gain);
  }
`;

const starVertex = /* glsl */ `
  ${palette}
  ${pointLens}
  uniform vec2 uViewport;
  ${place}
  attribute vec3 aStar;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uShow;
  varying vec3 vColor;
  varying float vAlpha;

  /** Cor pela temperatura (índice B-V), puxada para o papel da paleta. */
  vec3 starColor(float bv) {
    vec3 hot = vec3(0.72, 0.82, 1.0);
    vec3 sun = vec3(1.0, 0.95, 0.86);
    vec3 cool = vec3(1.0, 0.72, 0.5);
    vec3 color = bv < 0.6 ? mix(hot, sun, smoothstep(-0.3, 0.6, bv)) : mix(sun, cool, smoothstep(0.6, 1.6, bv));
    return mix(PAPER, color, 0.7);
  }

  void main() {
    float seen;
    float gain;
    vec2 p = skyPoint(position, seen, gain);
    gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
    float magnitude = aStar.x;
    // As mais brilhantes bem maiores (e acima de 1, para o bloom pegar).
    float bright = clamp((magnitude + 1.5) / 6.5, 0.0, 1.0);
    gl_PointSize = mix(7.0, 1.5, sqrt(bright)) * uPixelRatio * sqrt(gain);
    float twinkle = 0.85 + 0.15 * sin(uTime * (0.6 + aStar.z * 1.8) + aStar.z * 6.2831);
    float flux = clamp(pow(10.0, -0.2 * (magnitude - 1.0)) * 0.9, 0.14, 1.8);
    vAlpha = flux * twinkle * seen * uShow * gain;
    vColor = starColor(aStar.y);
  }
`;

const starFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.35, 1.0, d)) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const lineVertex = /* glsl */ `
  ${palette}
  ${capsuleVertex}
  ${pointLens}
  ${place}
  attribute vec3 aFrom;
  attribute vec3 aTo;
  uniform float uShow;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float seenFrom;
    float seenTo;
    float gain;
    vec2 p0 = skyPoint(aFrom, seenFrom, gain);
    vec2 p1 = skyPoint(aTo, seenTo, gain);
    vec2 axis = p1 - p0;
    float len = length(axis);
    vec2 dir = len > 0.001 ? axis / len : vec2(1.0, 0.0);
    // Um respiro em volta das estrelas: o traço não encosta nelas.
    float gap = min(5.0, len * 0.25);
    emitCapsule(p0 + dir * gap, p1 - dir * gap, 0.6);
    vAlpha = uShow * min(seenFrom, seenTo) * 0.45;
    vColor = mix(PAPER, COOL, 0.35);
  }
`;

/** Traço fino de luz constante (sem o espalhamento do rastro das estrelas). */
const lineFragment = /* glsl */ `
  varying vec2 vLocal;
  varying float vLen;
  varying float vRadius;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float along = clamp(vLocal.x, 0.0, vLen);
    float d = length(vec2(vLocal.x - along, vLocal.y));
    float a = (1.0 - smoothstep(vRadius * 0.2, vRadius + 0.5, d)) * vAlpha;
    if (a < 0.002) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const labelVertex = /* glsl */ `
  ${pointLens}
  uniform vec2 uViewport;
  ${place}
  uniform vec3 uAnchor;
  /** Centro do nome na tela (px, y para cima), calculado a cada quadro. */
  uniform vec2 uPoint;
  uniform vec2 uSize;
  uniform float uShow;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    float seen;
    float gain;
    skyPoint(uAnchor, seen, gain);
    gl_Position = vec4((uPoint + position.xy * uSize) / uViewport * 2.0 - 1.0, 0.0, 1.0);
    vUv = uv;
    vAlpha = seen * uShow;
  }
`;

const labelFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    float a = texture2D(uMap, vUv).a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

export type CelestialFrame = {
  time: number;
  delta: number;
  /** Agora (ms desde 1970): o céu gira com a hora de verdade. */
  now: number;
  scrollY: number;
  parallax: THREE.Vector2;
  /** Buraco negro na tela: centro em px (y para baixo), raio de Einstein em px e força. */
  lens: { x: number; y: number; radius: number; strength: number };
  /** 0 a 1: as constelações (com a pessoa parada). */
  figures: number;
};

export type Celestial = {
  object: THREE.Object3D;
  setTier(tier: number): void;
  resize(width: number, height: number): void;
  update(frame: CelestialFrame): void;
  dispose(): void;
};

/**
 * Céu real ao fundo: as estrelas do catálogo sobre o visitante, agora, olhando para o
 * alto; a rolagem desce a vista para o sul. As constelações aparecem com a pessoa parada.
 */
export function createCelestial({
  reduced,
  tier,
  pixelRatio,
  font,
  onLoad,
}: {
  reduced: boolean;
  /** Qualidade do palco (2 = a mais baixa). */
  tier: number;
  pixelRatio: { value: number };
  font: string;
  /** Os dados chegaram (o palco parado redesenha). */
  onLoad: () => void;
}): Celestial {
  const group = new THREE.Group();
  const viewport = new THREE.Vector2(1, 1);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // O deslocamento padrão, sem o horário de verão (o maior dos dois do ano).
  const year = new Date().getFullYear();
  const standard = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  const where = placeFromTimeZone(zone, standard);
  // `?sky-time=2026-06-15T22:00-03:00` mostra o céu de outra hora (teste e curiosidade).
  const forced = Date.parse(new URLSearchParams(window.location.search).get("sky-time") ?? "");
  const shift = Number.isNaN(forced) ? 0 : forced - Date.now();
  const shared = {
    uViewport: { value: viewport },
    uBasis: { value: new THREE.Matrix3() },
    uZenith: { value: new THREE.Vector3(0, 0, 1) },
    uScale: { value: 1 },
    uParallax: { value: new THREE.Vector2() },
    uLens: { value: new THREE.Vector4() },
  };
  const show = { value: 0 };
  const figures = { value: 0 };
  const time = { value: 0 };
  const disposables: { dispose(): void }[] = [];
  let loaded = false;
  let disposed = false;
  let stars: THREE.Points | null = null;
  let faint = 0;
  let currentTier = tier;
  const labels: { members: Vec3[]; point: THREE.Vector2 }[] = [];

  /** O nome logo abaixo da estrela mais baixa da figura na tela (o céu gira com a hora). */
  function placeLabels(basis: Basis, pan: number, parallax: THREE.Vector2) {
    const zenith = zenithInView(pan);
    for (const label of labels) {
      let low = Infinity;
      let sumX = 0;
      let seen = 0;
      for (const member of label.members) {
        const view = toView(member, basis);
        if (view[0] * zenith[0] + view[1] * zenith[1] + view[2] * zenith[2] <= 0 || view[2] < -0.3) continue;
        const k = (2 * shared.uScale.value) / Math.max(1 + view[2], 0.05);
        sumX += viewport.x / 2 + view[0] * k + parallax.x * 4;
        low = Math.min(low, viewport.y / 2 + view[1] * k + parallax.y * 4);
        seen++;
      }
      if (seen) label.point.set(sumX / seen, low - LABEL_GAP - LABEL_HEIGHT / 2);
    }
  }

  /** Quantas estrelas desenhar na qualidade atual. */
  function applyTier() {
    if (stars) stars.geometry.setDrawRange(0, currentTier >= 2 ? faint : Infinity);
  }

  function build(data: SkyData) {
    const count = data.stars.length / 4;
    const directions = new Float32Array(count * 3);
    const details = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      directions.set(equatorial(data.stars[i * 4], data.stars[i * 4 + 1]), i * 3);
      // Magnitude, cor e uma semente para a cintilação.
      details.set([data.stars[i * 4 + 2], data.stars[i * 4 + 3], (i * 0.6180339) % 1], i * 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(directions, 3));
    starGeometry.setAttribute("aStar", new THREE.BufferAttribute(details, 3));
    const starMaterial = additive(
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uPixelRatio: pixelRatio, uTime: time, uShow: show },
        vertexShader: starVertex,
        fragmentShader: starFragment,
      }),
    );
    stars = new THREE.Points(starGeometry, starMaterial);
    stars.frustumCulled = false;
    stars.renderOrder = 1;
    group.add(stars);
    faint = 0;
    while (faint < count && data.stars[faint * 4 + 2] <= LOW_TIER_MAGNITUDE) faint++;
    applyTier();
    disposables.push(starGeometry, starMaterial);

    const direction = (index: number) => directions.subarray(index * 3, index * 3 + 3);
    const segments = data.figures.flatMap((figure) => figure.lines);
    const lineGeometry = capsuleQuad(segments.length / 2);
    const from = new Float32Array((segments.length / 2) * 3);
    const to = new Float32Array((segments.length / 2) * 3);
    for (let i = 0; i < segments.length / 2; i++) {
      from.set(direction(segments[i * 2]), i * 3);
      to.set(direction(segments[i * 2 + 1]), i * 3);
    }
    lineGeometry.setAttribute("aFrom", new THREE.InstancedBufferAttribute(from, 3));
    lineGeometry.setAttribute("aTo", new THREE.InstancedBufferAttribute(to, 3));
    const lineMaterial = additive(
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uShow: figures },
        vertexShader: lineVertex,
        fragmentShader: lineFragment,
      }),
    );
    const lines = new THREE.Mesh(lineGeometry, lineMaterial);
    lines.frustumCulled = false;
    lines.renderOrder = 2;
    group.add(lines);
    disposables.push(lineGeometry, lineMaterial);

    // O nome some com o horizonte pelo meio da figura (a média das direções das estrelas).
    const labelGeometry = new THREE.PlaneGeometry(1, 1);
    disposables.push(labelGeometry);
    for (const figure of data.figures) {
      const members = [...new Set(figure.lines)].map((index) => new THREE.Vector3().fromArray(direction(index)));
      const anchor = members.reduce((sum, member) => sum.add(member), new THREE.Vector3()).normalize();
      const point = new THREE.Vector2();
      labels.push({ members: members.map((member) => member.toArray() as Vec3), point });
      const { texture, aspect } = glyphTexture(figure.name.toUpperCase(), font, { size: 96, weight: 500, scale: 0.42 });
      const material = additive(
        new THREE.ShaderMaterial({
          uniforms: {
            ...shared,
            uAnchor: { value: anchor },
            uPoint: { value: point },
            uSize: { value: new THREE.Vector2(LABEL_HEIGHT * aspect, LABEL_HEIGHT) },
            uShow: figures,
            uMap: { value: texture },
            uColor: { value: new THREE.Color(0.6, 0.59, 0.55) },
          },
          vertexShader: labelVertex,
          fragmentShader: labelFragment,
        }),
      );
      const label = new THREE.Mesh(labelGeometry, material);
      label.frustumCulled = false;
      label.renderOrder = 2;
      group.add(label);
      disposables.push(material, texture);
    }
    loaded = true;
    onLoad();
  }

  fetch("/sky/sky.json")
    .then((response) => (response.ok ? (response.json() as Promise<SkyData>) : null))
    .then((data) => {
      if (data && !disposed) build(data);
    })
    .catch((error: unknown) => console.warn("[stage] céu real indisponível", error));

  return {
    object: group,
    setTier(next) {
      currentTier = next;
      applyTier();
    },
    resize(width, height) {
      viewport.set(width, height);
      shared.uScale.value = Math.hypot(width, height) / 2 / (2 * Math.tan((VIEW_RADIUS * DEGREE) / 2));
    },
    update(frame) {
      time.value = frame.time;
      const pan = Math.min(MAX_PAN, (frame.scrollY / viewport.y) * PAN_PER_SCREEN) * DEGREE;
      const basis = skyBasis(where.lat, siderealTime(frame.now + shift, where.lon), pan);
      shared.uBasis.value.set(...basis[0], ...basis[1], ...basis[2]);
      if (frame.figures > 0.001) placeLabels(basis, pan, frame.parallax);
      shared.uZenith.value.set(...zenithInView(pan));
      shared.uParallax.value.copy(frame.parallax);
      shared.uLens.value.set(frame.lens.x, viewport.y - frame.lens.y, frame.lens.radius, frame.lens.strength);
      // As estrelas chegam devagar quando os dados chegam (paradas, de uma vez).
      show.value = !loaded ? 0 : reduced ? 1 : Math.min(1, show.value + frame.delta / 1.5);
      figures.value = frame.figures;
    },
    dispose() {
      disposed = true;
      for (const item of disposables) item.dispose();
      group.clear();
    },
  };
}
