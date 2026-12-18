/**
 * Pedaços de shader do céu real, usados pelas estrelas, pelas constelações, pela Lua e pelos
 * planetas (`celestial.ts`, `skyBodies.ts`) e pelos rastros da longa exposição.
 */
import { pointLens } from "./glsl";

/** Altura dos nomes no céu (px) e o respiro entre o que eles nomeiam e o nome. */
export const LABEL_HEIGHT = 28;
export const LABEL_GAP = 14;

/**
 * Ponto da vista na tela (px, y para cima): estereográfica a partir do centro. Precisa de
 * `uViewport` e da lente (`pointLens`) antes.
 */
export const place = /* glsl */ `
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

/** Cor pela temperatura (índice B-V), puxada para o papel da paleta. Precisa da `palette` antes. */
export const starColor = /* glsl */ `
  vec3 starColor(float bv) {
    vec3 hot = vec3(0.72, 0.82, 1.0);
    vec3 sun = vec3(1.0, 0.95, 0.86);
    vec3 cool = vec3(1.0, 0.72, 0.5);
    vec3 color = bv < 0.6 ? mix(hot, sun, smoothstep(-0.3, 0.6, bv)) : mix(sun, cool, smoothstep(0.6, 1.6, bv));
    return mix(PAPER, color, 0.7);
  }
`;

/** Nome no céu: um retângulo em `uPoint` (px), que some com o horizonte pelo ponto `uAnchor`. */
export const labelVertex = /* glsl */ `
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

export const labelFragment = /* glsl */ `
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
