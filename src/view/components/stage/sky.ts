import * as THREE from "three";
import { capsuleFragment, palette } from "./glsl";
import { createRng } from "./random";
import { STAR_Z_FAR, STAR_Z_NEAR, buildStarField, createNoiseTexture } from "./space";

const f = (value: number) => value.toFixed(1);

/** Quad de quatro cantos: x vai do rabo (0) à cabeça (1), y é o lado. */
function capsuleQuad(instances: number): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), 2));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  geometry.instanceCount = instances;
  return geometry;
}

/** Monta o quad em volta do segmento p0-p1 (px da tela, y para cima). */
const capsuleVertex = /* glsl */ `
  attribute vec2 aCorner;
  uniform vec2 uViewport;
  varying vec2 vLocal;
  varying float vLen;
  varying float vRadius;

  void emitCapsule(vec2 p0, vec2 p1, float radius) {
    vec2 axis = p1 - p0;
    float len = length(axis);
    vec2 dir = len > 0.001 ? axis / len : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);
    float pad = radius + 1.0;
    float along = aCorner.x * len + (aCorner.x * 2.0 - 1.0) * pad;
    vec2 screen = p0 + dir * along + normal * aCorner.y * pad;
    vLocal = vec2(along, aCorner.y * pad);
    vLen = len;
    vRadius = radius;
    gl_Position = vec4(screen / uViewport * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const starVertex = /* glsl */ `
  ${palette}
  ${capsuleVertex}
  attribute vec3 aStar;
  attribute vec4 aRand;
  uniform float uTime;
  uniform float uTravel;
  uniform float uLift;
  uniform float uStreak;
  uniform float uLiftStreak;
  uniform float uHalfHeight;
  uniform float uSize;
  uniform vec2 uParallax;
  /** Buraco negro: centro (px, y para cima), raio de Einstein (px) e força. */
  uniform vec4 uLens;
  /** Salto pelo menu: as estrelas viram riscos e acendem. */
  uniform float uWarp;
  varying float vAlpha;
  varying vec3 vColor;

  const float Z_FAR = ${f(STAR_Z_FAR)};
  const float Z_NEAR = ${f(STAR_Z_NEAR)};

  vec3 starAt(float travel, float lift) {
    float span = Z_NEAR - Z_FAR;
    float z = Z_FAR + mod(aStar.z - Z_FAR + travel, span);
    float height = uHalfHeight * 2.0;
    float y = mod(aStar.y + lift + uHalfHeight, height) - uHalfHeight;
    float depth = (z - Z_FAR) / span;
    vec2 shift = uParallax * mix(6.0, 70.0, depth * depth);
    return vec3(aStar.x + shift.x, y + shift.y, z);
  }

  vec2 toScreen(vec3 p) {
    vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
    return (clip.xy / clip.w * 0.5 + 0.5) * uViewport;
  }

  /** Lente gravitacional de ponto: a imagem de fora fica sempre além do anel de Einstein. */
  vec2 lens(vec2 p, out float gain) {
    vec2 d = p - uLens.xy;
    float r = max(length(d), 0.001);
    float re = uLens.z;
    float outer = 0.5 * (r + sqrt(r * r + 4.0 * re * re));
    gain = 1.0 + uLens.w * clamp(re * re / (r * outer), 0.0, 2.5) * 0.8;
    return uLens.xy + d / r * mix(r, outer, uLens.w);
  }

  void main() {
    vec3 head = starAt(uTravel, uLift);
    vec3 tail = head - vec3(0.0, uLiftStreak, uStreak);
    float gain;
    float ignored;
    vec2 p1 = lens(toScreen(head), gain);
    vec2 p0 = lens(toScreen(tail), ignored);

    // Perto do anel de Einstein a estrela vira um arco.
    vec2 fromLens = p1 - uLens.xy;
    float rl = max(length(fromLens), 0.001);
    vec2 tangent = vec2(-fromLens.y, fromLens.x) / rl;
    float arc = uLens.w * clamp(uLens.z * uLens.z / (rl * rl), 0.0, 1.0) * 9.0;
    p0 -= tangent * arc;
    p1 += tangent * arc;

    float depth = (head.z - Z_FAR) / (Z_NEAR - Z_FAR);
    float radius = uSize * (0.55 + aRand.w * 0.75) * mix(0.75, 1.55, depth * depth);
    emitCapsule(p0, p1, radius);

    float fade = smoothstep(0.0, 0.15, depth) * smoothstep(1.0, 0.85, depth);
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.5 + aRand.y * 2.4) + aRand.x * 6.2831);
    float bright = mix(0.22, 1.15, aRand.z * aRand.z * aRand.z);
    // No salto o rastro fica longo e espalharia a luz até sumir: devolve o brilho.
    float spread = min((vRadius + vLen * 0.22) / vRadius * 0.3, 14.0);
    vAlpha = fade * twinkle * bright * gain * mix(1.0, max(spread, 1.0) * 1.6, uWarp);
    vec3 tint = aRand.y > 0.8 ? COOL : (aRand.y < 0.08 ? AMBER : PAPER);
    vColor = mix(PAPER, tint, 0.75);
  }
`;

/** Estrelas cadentes: começo e direção em px, nascimento e duração em segundos. */
const meteorVertex = /* glsl */ `
  ${palette}
  ${capsuleVertex}
  attribute vec4 aPath;
  attribute vec2 aClock;
  uniform float uTime;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float t = (uTime - aClock.x) / aClock.y;
    float live = step(0.0, t) * step(t, 1.0);
    vec2 head = aPath.xy + aPath.zw * t;
    float len = length(aPath.zw) * 0.16 * smoothstep(0.0, 0.25, t);
    vec2 dir = normalize(aPath.zw + vec2(0.0001));
    emitCapsule(head - dir * len, head, 1.1);
    vAlpha = live * sin(clamp(t, 0.0, 1.0) * 3.14159) * 1.4;
    vColor = mix(PAPER, AMBER, 0.25);
  }
`;

const nebulaVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const nebulaFragment = /* glsl */ `
  ${palette}
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uViewport;
  uniform vec2 uParallax;
  uniform float uIntensity;
  varying vec2 vUv;

  /** Luz difusa: um brilho largo, deformado de leve pelo ruído para não virar um círculo. */
  float light(vec2 p, vec2 center, float radius, float seed) {
    vec2 d = p - center;
    float wobble = texture2D(uNoise, p * 0.22 + vec2(seed, uTime * 0.004)).r;
    return exp(-dot(d, d) / (radius * radius)) * (0.45 + wobble * 0.9);
  }

  void main() {
    float aspect = uViewport.x / uViewport.y;
    vec2 p = vUv * vec2(aspect, 1.0) + uParallax * 0.012;
    float screens = uScroll / uViewport.y;

    // As luzes sobem com a rolagem, cada uma no seu ritmo, e voltam por baixo.
    vec2 warm = vec2(aspect * 1.02, -0.45 + fract(0.62 + screens * 0.1) * 1.9);
    vec2 cool = vec2(aspect * -0.04, -0.45 + fract(0.18 + screens * 0.075) * 1.9);
    vec2 ember = vec2(aspect * 0.7, -0.45 + fract(0.95 + screens * 0.055) * 1.9);

    vec3 color =
      mix(EMBER, SIGNAL, 0.45) * light(p, warm, 0.62, 0.1) * 0.5 +
      DEEP * 1.5 * light(p, cool, 0.7, 0.5) * 0.55 +
      mix(EMBER, AMBER, 0.3) * light(p, ember, 0.45, 0.8) * 0.22;
    gl_FragColor = vec4(color * uIntensity, 1.0);
  }
`;

/** Luz somada (cor pré-multiplicada). */
export function additive<T extends THREE.Material>(material: T): T {
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneFactor;
  return material;
}

/** Cobre o que está atrás (cor pré-multiplicada, alfa como opacidade). */
export function over<T extends THREE.Material>(material: T): T {
  additive(material);
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  return material;
}

export type SkyFrame = {
  time: number;
  scrollY: number;
  /** Velocidade da rolagem em px/s, suavizada. */
  velocity: number;
  parallax: THREE.Vector2;
  /** Buraco negro na tela: centro em px (y para baixo), raio de Einstein em px e força. */
  lens: { x: number; y: number; radius: number; strength: number };
  /** Salto pelo menu: força (0 a 1) e sentido (1 = descendo). */
  warp: { value: number; direction: number };
};

export type Sky = {
  objects: THREE.Object3D[];
  noise: THREE.Texture;
  resize(width: number, height: number, camDist: number, fov: number, starCount: number): void;
  update(frame: SkyFrame): void;
  dispose(): void;
};

/** Céu de fundo: luzes nas bordas, estrelas em profundidade e estrelas cadentes. */
export function createSky(reduced: boolean): Sky {
  const viewport = new THREE.Vector2(1, 1);
  const noise = createNoiseTexture();
  const time = { value: 0 };

  const nebula = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        uNoise: { value: noise },
        uTime: time,
        uScroll: { value: 0 },
        uViewport: { value: viewport },
        uParallax: { value: new THREE.Vector2() },
        uIntensity: { value: 0.3 },
      },
      vertexShader: nebulaVertex,
      fragmentShader: nebulaFragment,
      depthTest: false,
      depthWrite: false,
    }),
  );
  nebula.frustumCulled = false;
  nebula.renderOrder = 0;

  const starGeometry = capsuleQuad(0);
  const starUniforms = {
    uViewport: { value: viewport },
    uTime: time,
    uTravel: { value: 0 },
    uLift: { value: 0 },
    uStreak: { value: 0 },
    uLiftStreak: { value: 0 },
    uHalfHeight: { value: 1000 },
    uSize: { value: 1.1 },
    uParallax: { value: new THREE.Vector2() },
    uLens: { value: new THREE.Vector4(0, 0, 0, 0) },
    uWarp: { value: 0 },
  };
  const stars = new THREE.Mesh(
    starGeometry,
    additive(new THREE.ShaderMaterial({ uniforms: starUniforms, vertexShader: starVertex, fragmentShader: capsuleFragment })),
  );
  stars.frustumCulled = false;
  stars.renderOrder = 1;

  const METEORS = 3;
  const meteorGeometry = capsuleQuad(METEORS);
  const paths = new THREE.InstancedBufferAttribute(new Float32Array(METEORS * 4), 4);
  const clocks = new THREE.InstancedBufferAttribute(new Float32Array(METEORS * 2).fill(-10), 2);
  meteorGeometry.setAttribute("aPath", paths);
  meteorGeometry.setAttribute("aClock", clocks);
  const meteors = new THREE.Mesh(
    meteorGeometry,
    additive(
      new THREE.ShaderMaterial({
        uniforms: { uViewport: { value: viewport }, uTime: time },
        vertexShader: meteorVertex,
        fragmentShader: capsuleFragment,
      }),
    ),
  );
  meteors.frustumCulled = false;
  meteors.renderOrder = 2;

  const rng = createRng(77);
  let nextMeteor = 4;
  let meteorSlot = 0;

  function launchMeteor(now: number) {
    const fromLeft = rng() < 0.5;
    const x = viewport.x * (fromLeft ? 0.1 + rng() * 0.5 : 0.4 + rng() * 0.5);
    const y = viewport.y * (0.55 + rng() * 0.45);
    const speed = 500 + rng() * 500;
    const angle = (fromLeft ? -0.35 : -Math.PI + 0.35) - rng() * 0.35;
    paths.setXYZW(meteorSlot, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
    clocks.setXY(meteorSlot, now, 0.7 + rng() * 0.5);
    paths.needsUpdate = true;
    clocks.needsUpdate = true;
    meteorSlot = (meteorSlot + 1) % METEORS;
  }

  return {
    objects: [nebula, stars, meteors],
    noise,
    resize(width, height, camDist, fov, starCount) {
      viewport.set(width, height);
      const field = buildStarField(starCount, width / height, camDist, fov);
      starGeometry.setAttribute("aStar", new THREE.InstancedBufferAttribute(field.positions, 3));
      starGeometry.setAttribute("aRand", new THREE.InstancedBufferAttribute(field.rand, 4));
      starGeometry.instanceCount = starCount;
      starUniforms.uHalfHeight.value = field.halfHeight;
      starUniforms.uSize.value = width < 768 ? 1.05 : 1.15;
    },
    update(frame) {
      time.value = frame.time;
      const nebulaUniforms = (nebula.material as THREE.ShaderMaterial).uniforms;
      nebulaUniforms.uScroll.value = frame.scrollY;
      nebulaUniforms.uParallax.value.copy(frame.parallax);
      starUniforms.uParallax.value.copy(frame.parallax);
      starUniforms.uTravel.value = frame.scrollY * 0.32;
      starUniforms.uLift.value = frame.scrollY * 0.12;
      // Rastro: onde a estrela estava um instante atrás (warp na rolagem rápida).
      const scrollStreak = Math.max(-1200, Math.min(1200, frame.velocity * 0.32 * 0.06));
      // No salto o rastro vai bem além do da rolagem: viagem na velocidade da luz.
      const streak = scrollStreak + frame.warp.value * frame.warp.direction * 2600;
      starUniforms.uStreak.value = Math.abs(streak) < 6 ? 0 : streak;
      starUniforms.uWarp.value = frame.warp.value;
      starUniforms.uLiftStreak.value = starUniforms.uStreak.value * 0.375;
      const { lens } = frame;
      starUniforms.uLens.value.set(lens.x, viewport.y - lens.y, lens.radius, lens.strength);

      if (!reduced && frame.time > nextMeteor) {
        launchMeteor(frame.time);
        nextMeteor = frame.time + 5 + rng() * 9;
      }
    },
    dispose() {
      for (const object of [nebula, stars, meteors]) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
      noise.dispose();
    },
  };
}
