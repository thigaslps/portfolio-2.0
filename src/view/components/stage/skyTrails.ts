import * as THREE from "three";
import { place, starColor } from "./celestialGlsl";
import { palette, pointLens } from "./glsl";
import { additive, capsuleQuad, capsuleVertex } from "./sky";

/** Pedaços de cada rastro (o arco é feito de retas curtas, com as pontas redondas). */
const SEGMENTS = 14;
/** Quantas estrelas deixam rastro, pela qualidade (as mais brilhantes; os dados vêm em ordem). */
const STARS_BY_TIER = [1600, 800, 300];

const trailVertex = /* glsl */ `
  ${palette}
  ${capsuleVertex}
  ${pointLens}
  ${place}
  ${starColor}
  attribute vec3 aDir;
  attribute vec3 aStar;
  attribute float aSegment;
  /** Quanto o céu girou durante a exposição (rad), do agora para trás. */
  uniform float uSweep;
  uniform float uShow;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSegment;

  // O ponto na tela sem a lente (a mesma projeção do skyPoint).
  vec2 straightPoint(vec3 direction) {
    vec3 v = uBasis * direction;
    return uViewport * 0.5 + v.xy * (2.0 * uScale / max(1.0 + v.z, 0.05)) + uParallax * 4.0;
  }

  // Onde a estrela estava há pouco: o céu gira em volta do polo (o eixo z do catálogo), então
  // antes ela tinha a ascensão reta maior na mesma vista de agora.
  vec3 earlier(vec3 d, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(c * d.x - s * d.y, s * d.x + c * d.y, d.z);
  }

  void main() {
    float seen0;
    float seen1;
    float gain0;
    float gain1;
    vec3 d0 = earlier(aDir, uSweep * aSegment / ${SEGMENTS}.0);
    vec3 d1 = earlier(aDir, uSweep * (aSegment + 1.0) / ${SEGMENTS}.0);
    vec2 p0 = skyPoint(d0, seen0, gain0);
    vec2 p1 = skyPoint(d1, seen1, gain1);
    float magnitude = aStar.x;
    float bright = clamp((magnitude + 1.5) / 6.5, 0.0, 1.0);
    float radius = mix(1.15, 0.4, sqrt(bright));
    emitCapsule(p0, p1, radius);
    float straight = length(straightPoint(d1) - straightPoint(d0));
    // Perto da lente as duas pontas desviam diferente e o pedaço vira uma reta longa
    // cruzando o buraco negro: some.
    float warped = 1.0 - smoothstep(1.4, 2.4, length(p1 - p0) / max(straight, 0.5));
    // Pedaço curto (o arco nascendo ou encolhendo) se empilharia sobre a estrela: some junto.
    float grown = smoothstep(radius, radius * 4.0, straight);
    float flux = clamp(pow(10.0, -0.2 * (magnitude - 1.0)) * 0.9, 0.12, 1.5);
    // A ponta de agora mais forte: dá o sentido do giro.
    float age = (aSegment + 0.5) / ${SEGMENTS}.0;
    vAlpha = flux * min(seen0, seen1) * uShow * (1.0 - age * 0.6) * 0.55 * warped * grown;
    vColor = starColor(aStar.y);
    vSegment = aSegment;
  }
`;

const trailFragment = /* glsl */ `
  varying vec2 vLocal;
  varying float vLen;
  varying float vRadius;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSegment;

  void main() {
    // Nas emendas, sem as pontas redondas (cada emenda somaria duas vezes): só a ponta de
    // agora e a mais antiga ficam redondas.
    if ((vLocal.x < 0.0 && vSegment > 0.5) || (vLocal.x > vLen && vSegment < ${SEGMENTS}.0 - 1.5)) discard;
    float along = clamp(vLocal.x, 0.0, vLen);
    float d = length(vec2(vLocal.x - along, vLocal.y));
    float a = (1.0 - smoothstep(vRadius * 0.2, vRadius + 0.5, d)) * vAlpha;
    if (a < 0.002) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

export type SkyTrails = {
  mesh: THREE.Mesh;
  /** `sweep`: quanto o céu girou na exposição (rad); `show`: 0 a 1. */
  update(sweep: number, show: number): void;
  setTier(tier: number): void;
  dispose(): void;
};

/**
 * Céu em longa exposição: cada estrela com o arco que ela fez em volta do polo celeste até
 * agora. A ponta de agora fica onde a estrela está: quando a exposição some, o arco só
 * encolhe, sem pulo.
 */
export function createSkyTrails(
  directions: Float32Array,
  details: Float32Array,
  shared: Record<string, THREE.IUniform>,
  tier: number,
): SkyTrails {
  const count = Math.min(STARS_BY_TIER[0], directions.length / 3);
  const instances = count * SEGMENTS;
  const geometry = capsuleQuad(instances);
  const dir = new Float32Array(instances * 3);
  const star = new Float32Array(instances * 3);
  const segment = new Float32Array(instances);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < SEGMENTS; k++) {
      const at = i * SEGMENTS + k;
      dir.set(directions.subarray(i * 3, i * 3 + 3), at * 3);
      star.set(details.subarray(i * 3, i * 3 + 3), at * 3);
      segment[at] = k;
    }
  }
  geometry.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
  geometry.setAttribute("aStar", new THREE.InstancedBufferAttribute(star, 3));
  geometry.setAttribute("aSegment", new THREE.InstancedBufferAttribute(segment, 1));
  const uniforms = { uSweep: { value: 0 }, uShow: { value: 0 } };
  const material = additive(
    new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader: trailVertex, fragmentShader: trailFragment }),
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.visible = false;

  function setTier(next: number) {
    geometry.instanceCount = Math.min(count, STARS_BY_TIER[Math.min(next, 2)]) * SEGMENTS;
  }
  setTier(tier);

  return {
    mesh,
    update(sweep, show) {
      uniforms.uSweep.value = sweep;
      uniforms.uShow.value = show;
      mesh.visible = show > 0.002 && sweep > 1e-4;
    },
    setTier,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
