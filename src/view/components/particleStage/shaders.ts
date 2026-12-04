// Constantes compartilhadas com o cálculo em CPU de `createStage.ts`
// (posição exibida no meio de uma transição).
export const MORPH_SPREAD = 0.45;
export const MORPH_WINDOW = 0.55;
export const SWIRL = [220, 220, 260] as const;

/** Profundidade do campo de estrelas (z do mundo; a câmera fica em z positivo). */
export const STAR_Z_FAR = -3200;
export const STAR_Z_NEAR = 700;

const f = (value: number) => value.toFixed(3);

// Cores em sRGB, gravadas direto na tela (sem conversão de espaço de cor).
const palette = /* glsl */ `
  const vec3 PAPER = vec3(0.929, 0.918, 0.890);
  const vec3 SIGNAL = vec3(1.0, 0.353, 0.122);
  const vec3 AMBER = vec3(1.0, 0.725, 0.56);
  const vec3 COOL = vec3(0.80, 0.85, 0.95);
  const vec3 EMBER = vec3(0.42, 0.11, 0.035);
  const vec3 DEEP = vec3(0.10, 0.15, 0.26);
`;

/**
 * Brincadeiras que valem para tudo que está no plano das formas (poeira,
 * linhas e estrelas das constelações): cursor, clique, buraco negro e festa.
 */
const interaction = /* glsl */ `
  uniform float uTime;
  uniform float uParty;
  uniform vec2 uMouse;
  uniform float uMouseForce;
  uniform float uMouseRadius;
  uniform vec4 uShock;
  uniform vec3 uWell;
  uniform float uPixelRatio;
  uniform float uCamDist;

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

  vec4 hash4(float n) {
    return fract(sin(vec4(n, n + 1.31, n + 2.77, n + 4.13)) * vec4(43758.545, 22578.146, 19642.349, 47453.545));
  }

  /** Aplica as interações em p; devolve quanto o buraco negro está puxando. */
  float interact(inout vec3 p, vec4 rand, vec3 center) {
    // Modo festa: a forma pulsa em ondas, cada ponto no seu tempo.
    p += (p - center) * uParty * 0.07 * sin(uTime * 7.0 + rand.x * 6.2831853);

    // Buraco negro: segurar o clique puxa tudo em espiral para o cursor.
    vec2 fromWell = p.xy - uWell.xy;
    float pull = uWell.z * smoothstep(1100.0, 0.0, length(fromWell));
    float turn = pull * (2.2 + rand.x * 2.4) + uTime * 2.4 * pull;
    float c = cos(turn);
    float s = sin(turn);
    fromWell = vec2(c * fromWell.x - s * fromWell.y, s * fromWell.x + c * fromWell.y);
    fromWell *= 1.0 - pull * (0.8 + rand.w * 0.17);
    p.xy = uWell.xy + fromWell;
    p.z *= 1.0 - pull * 0.7;

    // O cursor abre espaço em volta dele.
    vec2 toMouse = p.xy - uMouse;
    float dist = length(toMouse);
    float push = smoothstep(uMouseRadius, 0.0, dist) * uMouseForce * (1.0 - uWell.z);
    p.xy += (dist > 0.001 ? toMouse / dist : vec2(0.0)) * push * (36.0 + rand.w * 54.0);
    p.z += push * 70.0 * (rand.z - 0.3);

    // Onda de choque do clique.
    float age = uTime - uShock.z;
    if (age > 0.0 && age < 1.8) {
      vec2 fromShock = p.xy - uShock.xy;
      float shockDist = length(fromShock);
      float ring = exp(-pow((shockDist - age * 950.0) / 80.0, 2.0)) * (1.0 - age / 1.8) * uShock.w;
      p.xy += (shockDist > 0.001 ? fromShock / shockDist : vec2(0.0)) * ring * 80.0;
      p.z += ring * 120.0;
    }
    return pull;
  }
`;

/** Perfil de uma estrela: núcleo firme e halo suave. `core`: raio do núcleo (0 a 1). */
const glow = /* glsl */ `
  float starGlow(vec2 coord, float core) {
    float d = length(coord - 0.5) * 2.0;
    float body = smoothstep(core, 0.0, d);
    float halo = exp(-d * d * 5.5) * 0.42;
    return (body + halo) * smoothstep(1.0, 0.7, d);
  }
`;

// Cor pré-multiplicada: a luz se soma ao fundo, sem bordas sujas.
const pointFragment = /* glsl */ `
  ${glow}
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSpike;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float light = starGlow(gl_PointCoord, mix(0.42, 0.16, vSpike));
    float spikes = vSpike * (exp(-abs(uv.x) * 46.0) + exp(-abs(uv.y) * 46.0)) * max(0.0, 1.0 - length(uv) * 2.0);
    float a = (light + spikes * 0.7) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, min(a, 1.0));
  }
`;

// ---------------------------------------------------------------------------
// Poeira das formas

export const dustVertex = /* glsl */ `
  ${palette}
  ${interaction}
  uniform float uMix;
  uniform float uSwirl;
  uniform float uScatter;
  uniform float uAngle;
  uniform float uTilt;
  uniform float uScale;
  uniform float uSize;
  uniform float uOpacity;
  uniform vec3 uCenter;

  /** Onde a partícula estava quando a troca começou (mundo) + brilho. */
  attribute vec4 aFrom;
  /** Lugar na forma nova (espaço local) + brilho. */
  attribute vec4 aTo;
  attribute vec4 aRand;

  varying float vAlpha;
  varying vec3 vColor;
  varying float vSpike;

  void main() {
    #ifdef GLOW
      // Passada de brilho: só uma parte das partículas, grandes e quase transparentes.
      if (aRand.x > 0.22) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
    #endif

    // Cada partícula sai com um atraso próprio: a forma se desfaz e se refaz em ondas.
    float delay = aRand.x * ${f(MORPH_SPREAD)};
    float t = clamp((uMix - delay) / ${f(MORPH_WINDOW)}, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);

    vec3 local = rotateY(aTo.xyz * uScale, uAngle + uParty * (aRand.x - 0.5) * 0.8);
    vec3 target = uCenter + rotateX(local, uTilt);
    vec3 p = mix(aFrom.xyz, target, t);
    p += (aRand.yzw - 0.5) * vec3(${SWIRL.map(f).join(", ")}) * sin(t * 3.14159265) * uSwirl;

    float phase = aRand.y * 6.2831853;
    vec3 drift = vec3(
      sin(uTime * 0.7 + phase),
      cos(uTime * 0.6 + phase * 1.3),
      sin(uTime * 0.5 + phase * 0.7)
    );
    p += drift * (1.4 + uScatter * 140.0 * aRand.z);

    float pull = interact(p, aRand, uCenter);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float brightness = mix(aFrom.w, aTo.w, t);
    float twinkle = 0.74 + 0.26 * sin(uTime * (0.8 + aRand.z * 2.4) + aRand.w * 40.0);
    // As mais brilhantes são maiores: poucas estrelas fortes no meio de muitas fracas.
    float size = uSize * (0.75 + aRand.w * 0.5) * (0.55 + brightness * brightness * 1.1) * (1.0 + uParty * 0.4);
    gl_PointSize = max(size * uPixelRatio * (uCamDist / -mv.z), 1.0);

    vAlpha = uOpacity * brightness * twinkle * (0.7 + 0.3 * aRand.z);
    vec3 color = mix(PAPER, AMBER, step(0.86, aRand.y) * 0.55);
    color = mix(color, COOL, step(aRand.y, 0.12) * 0.6);
    float accent = clamp(step(0.985, aRand.y) * step(0.8, brightness) + uParty * step(0.45, aRand.x) + pull * pull * 1.4, 0.0, 1.0);
    vColor = mix(color, SIGNAL, accent);
    vSpike = 0.0;

    #ifdef GLOW
      gl_PointSize *= 7.0;
      vAlpha *= 0.05 * brightness;
      vColor = mix(vColor, AMBER, 0.35);
    #endif
  }
`;

export const dustFragment = pointFragment;

/** Halo largo e liso da passada de brilho. */
export const glowFragment = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSpike;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 4.0) * smoothstep(1.0, 0.55, d) * vAlpha;
    if (a < 0.001) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

// ---------------------------------------------------------------------------
// Campo de estrelas: um volume que a câmera atravessa conforme a página rola

export const starVertex = /* glsl */ `
  ${palette}
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uCamDist;
  uniform float uTravel;
  uniform float uLift;
  uniform float uHalfHeight;
  uniform vec2 uParallax;
  uniform float uStarSize;

  attribute vec4 aRand;

  varying float vAlpha;
  varying vec3 vColor;
  varying float vSpike;

  void main() {
    float span = ${f(STAR_Z_NEAR - STAR_Z_FAR)};
    float z = ${f(STAR_Z_FAR)} + mod(position.z - ${f(STAR_Z_FAR)} + uTravel, span);
    float depth = (z - ${f(STAR_Z_FAR)}) / span;

    // As de perto sobem mais rápido com a rolagem e reagem mais ao mouse.
    float y = position.y + uLift * (0.04 + depth * 0.16);
    y = mod(y + uHalfHeight, uHalfHeight * 2.0) - uHalfHeight;
    vec3 p = vec3(position.x, y, z);
    p.xy += uParallax * (8.0 + depth * 70.0);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float big = step(0.986, aRand.z);
    float size = uStarSize * (0.55 + aRand.z * 1.25 + big * 4.5);
    float projected = size * uPixelRatio * (uCamDist / -mv.z);
    gl_PointSize = max(projected, 1.0);

    float twinkle = mix(1.0, 0.4 + 0.6 * sin(uTime * (0.5 + aRand.y * 2.6) + aRand.x * 6.2831853), step(0.35, aRand.y));
    float fade = smoothstep(0.0, 0.16, depth) * smoothstep(1.0, 0.86, depth);
    // Estrela menor que um pixel: menos luz, não um ponto inteiro aceso.
    float coverage = clamp(projected, 0.4, 1.0);
    vAlpha = (0.32 + 0.68 * aRand.z) * twinkle * fade * coverage;

    vec3 color = PAPER;
    color = mix(color, COOL, step(0.55, aRand.w));
    color = mix(color, AMBER, step(0.82, aRand.w));
    color = mix(color, SIGNAL, step(0.975, aRand.w));
    vColor = color;
    vSpike = big;
  }
`;

export const starFragment = pointFragment;

// ---------------------------------------------------------------------------
// Nebulosa: um quadro na tela inteira lendo uma textura de ruído que se repete

export const nebulaVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const nebulaFragment = /* glsl */ `
  ${palette}
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uResolution;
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
    float aspect = uResolution.x / uResolution.y;
    vec2 p = vUv * vec2(aspect, 1.0) + uParallax * 0.012;
    float screens = uScroll / uResolution.y;

    // As luzes sobem com a rolagem, cada uma no seu ritmo, e voltam por baixo.
    vec2 warm = vec2(aspect * 1.02, -0.45 + fract(0.62 + screens * 0.1) * 1.9);
    vec2 cool = vec2(aspect * -0.04, -0.45 + fract(0.18 + screens * 0.075) * 1.9);
    vec2 ember = vec2(aspect * 0.7, -0.45 + fract(0.95 + screens * 0.055) * 1.9);

    vec3 color =
      mix(EMBER, SIGNAL, 0.45) * light(p, warm, 0.62, 0.1) * 0.5 +
      DEEP * 1.5 * light(p, cool, 0.7, 0.5) * 0.55 +
      mix(EMBER, AMBER, 0.3) * light(p, ember, 0.45, 0.8) * 0.22;
    color *= uIntensity;
    gl_FragColor = vec4(color, max(color.r, max(color.g, color.b)));
  }
`;

// ---------------------------------------------------------------------------
// Constelações: estrelas brilhantes e linhas finas que se desenham

const constellationUniforms = /* glsl */ `
  uniform vec3 uLineCenter;
  uniform float uLineScale;
  uniform float uAngle;
  uniform float uTilt;
  uniform float uDraw;
  uniform float uLineAlpha;

  vec3 placeLocal(vec3 local) {
    return uLineCenter + rotateX(rotateY(local * uLineScale, uAngle), uTilt);
  }
`;

export const lineVertex = /* glsl */ `
  ${palette}
  ${interaction}
  ${constellationUniforms}
  uniform vec2 uResolution;
  uniform float uLineWidth;

  attribute vec3 aA;
  attribute vec3 aB;
  /** Id das duas estrelas (para seguirem as mesmas interações delas). */
  attribute vec2 aIds;
  /** Quando a linha começa a ser desenhada e quanto tempo leva. */
  attribute vec2 aWindow;
  /** x: 0 na ponta A, 1 na ponta B; y: lado da faixa (-1 ou 1). */
  attribute vec2 aCorner;

  varying float vSide;
  varying float vAlong;
  varying float vLength;
  varying float vAlpha;

  void main() {
    float grow = clamp((uDraw - aWindow.x) / aWindow.y, 0.0, 1.0);
    vec3 a = placeLocal(aA);
    vec3 b = placeLocal(aB);
    interact(a, hash4(aIds.x), uLineCenter);
    interact(b, hash4(aIds.y), uLineCenter);
    vec3 tip = mix(a, b, grow);

    vec4 clipA = projectionMatrix * modelViewMatrix * vec4(a, 1.0);
    vec4 clipB = projectionMatrix * modelViewMatrix * vec4(tip, 1.0);
    vec2 screenA = clipA.xy / clipA.w * uResolution * 0.5;
    vec2 screenB = clipB.xy / clipB.w * uResolution * 0.5;
    vec2 dir = screenB - screenA;
    float len = length(dir);
    dir = len > 0.0001 ? dir / len : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);

    vec4 clip = aCorner.x < 0.5 ? clipA : clipB;
    clip.xy += normal * aCorner.y * uLineWidth / (uResolution * 0.5) * clip.w;
    gl_Position = clip;

    vSide = aCorner.y;
    vAlong = aCorner.x;
    vLength = len;
    vAlpha = uLineAlpha * step(0.0001, grow);
  }
`;

export const lineFragment = /* glsl */ `
  ${palette}
  uniform float uPixelRatio;
  varying float vSide;
  varying float vAlong;
  varying float vLength;
  varying float vAlpha;

  void main() {
    // Folga perto das estrelas, como num mapa do céu.
    float gap = 7.0 * uPixelRatio;
    float along = vAlong * vLength;
    float ends = smoothstep(gap, gap + 3.0 * uPixelRatio, along) * smoothstep(gap, gap + 3.0 * uPixelRatio, vLength - along);
    float edge = 1.0 - abs(vSide);
    float a = vAlpha * ends * smoothstep(0.0, 0.9, edge) * 0.42;
    if (a < 0.003) discard;
    gl_FragColor = vec4(mix(PAPER, AMBER, 0.25) * a, a);
  }
`;

export const nodeVertex = /* glsl */ `
  ${palette}
  ${interaction}
  ${constellationUniforms}
  uniform float uNodeSize;

  attribute float aId;
  attribute float aOrder;

  varying float vAlpha;
  varying vec3 vColor;
  varying float vSpike;

  void main() {
    vec4 rand = hash4(aId);
    vec3 p = placeLocal(position);
    float pull = interact(p, rand, uLineCenter);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    // Acende quando a linha chega e dá um brilho a mais nesse instante.
    float lit = smoothstep(aOrder, aOrder + 0.06, uDraw);
    float flash = smoothstep(aOrder, aOrder + 0.05, uDraw) * (1.0 - smoothstep(aOrder + 0.05, aOrder + 0.22, uDraw));
    float twinkle = 0.78 + 0.22 * sin(uTime * (1.1 + rand.y * 2.0) + rand.x * 6.2831853);
    float size = uNodeSize * (0.75 + rand.z * 0.6) * (1.0 + flash * 0.8);
    gl_PointSize = size * uPixelRatio * (uCamDist / -mv.z);

    vAlpha = uLineAlpha * lit * twinkle;
    vColor = mix(mix(PAPER, AMBER, rand.y * 0.4), SIGNAL, clamp(step(0.85, rand.w) * 0.8 + pull, 0.0, 1.0));
    vSpike = step(0.55, rand.w);
  }
`;

export const nodeFragment = pointFragment;
