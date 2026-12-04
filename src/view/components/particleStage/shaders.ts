// Constantes compartilhadas com o cálculo em CPU de `createStage.ts`
// (posição exibida no meio de uma transição).
export const MORPH_SPREAD = 0.45;
export const MORPH_WINDOW = 0.55;
export const SWIRL = [220, 220, 260] as const;

export const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uMix;
  uniform float uSwirl;
  uniform float uScatter;
  uniform float uAngle;
  uniform float uTilt;
  uniform float uParty;
  uniform float uScrollY;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uCamDist;
  uniform float uOpacity;
  uniform vec3 uCenter;
  uniform vec2 uMouse;
  uniform float uMouseForce;
  uniform float uMouseRadius;
  uniform vec4 uShock;
  uniform vec3 uWell;

  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec4 aRand;

  varying float vAlpha;
  varying float vAccent;

  vec3 rotateY(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  }

  vec3 rotateX(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  }

  void main() {
    // Cada partícula sai com um atraso próprio: a forma se desfaz e se refaz em ondas.
    float delay = aRand.x * ${MORPH_SPREAD.toFixed(2)};
    float t = clamp((uMix - delay) / ${MORPH_WINDOW.toFixed(2)}, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);

    vec3 p = mix(aFrom, aTo, t);
    float flight = sin(t * 3.14159265);
    p += (aRand.yzw - 0.5) * vec3(${SWIRL.map((v) => v.toFixed(1)).join(", ")}) * flight * uSwirl;

    vec3 local = rotateY(p - uCenter, uAngle + uParty * (aRand.x - 0.5) * 0.8);
    p = uCenter + rotateX(local, uTilt);

    float phase = aRand.y * 6.2831853;
    vec3 drift = vec3(
      sin(uTime * 0.7 + phase),
      cos(uTime * 0.6 + phase * 1.3),
      sin(uTime * 0.5 + phase * 0.7)
    );
    p += drift * (1.4 + uScatter * 140.0 * aRand.z);
    p.y += uScrollY;

    // Modo festa: a forma pulsa em ondas, cada partícula no seu tempo.
    p += (p - uCenter) * uParty * 0.07 * sin(uTime * 7.0 + aRand.x * 6.2831853);

    // Buraco negro: segurar o clique puxa as partículas em espiral para o cursor.
    vec2 fromWell = p.xy - uWell.xy;
    float wellDist = length(fromWell);
    float pull = uWell.z * smoothstep(1100.0, 0.0, wellDist);
    float turn = pull * (2.2 + aRand.x * 2.4) + uTime * 2.4 * pull;
    fromWell = vec2(cos(turn) * fromWell.x - sin(turn) * fromWell.y, sin(turn) * fromWell.x + cos(turn) * fromWell.y);
    fromWell *= 1.0 - pull * (0.8 + aRand.w * 0.17);
    p.xy = uWell.xy + fromWell;
    p.z *= 1.0 - pull * 0.7;

    // O cursor empurra as partículas para fora de um raio.
    vec2 toMouse = p.xy - uMouse;
    float dist = length(toMouse);
    float push = smoothstep(uMouseRadius, 0.0, dist) * uMouseForce * (1.0 - uWell.z);
    p.xy += (dist > 0.001 ? toMouse / dist : vec2(0.0)) * push * (36.0 + aRand.w * 54.0);
    p.z += push * 70.0 * (aRand.z - 0.3);

    // Onda de choque do clique.
    float age = uTime - uShock.z;
    if (age > 0.0 && age < 1.8) {
      vec2 fromShock = p.xy - uShock.xy;
      float shockDist = length(fromShock);
      float ring = exp(-pow((shockDist - age * 950.0) / 80.0, 2.0)) * (1.0 - age / 1.8) * uShock.w;
      p.xy += (shockDist > 0.001 ? fromShock / shockDist : vec2(0.0)) * ring * 80.0;
      p.z += ring * 120.0;
    }

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float size = uSize * (0.55 + aRand.w * 0.9) * (1.0 + uParty * 0.5);
    gl_PointSize = size * uPixelRatio * (uCamDist / -mvPosition.z);

    vAccent = clamp(step(0.955, aRand.y) + uParty * step(0.45, aRand.x) + pull * pull * 1.4, 0.0, 1.0);
    vAlpha = uOpacity * (0.5 + 0.5 * aRand.z);
  }
`;

export const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;

  varying float vAlpha;
  varying float vAccent;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.15, d) * vAlpha;
    gl_FragColor = vec4(mix(uColor, uAccent, vAccent), alpha);
  }
`;
