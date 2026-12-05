import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const RIPPLES = 4;

/** Quanto dura uma ondulação, em segundos. */
export const RIPPLE_LIFE = 2.4;

/**
 * Troca NaN por preto e limita o brilho. Um único pixel inválido que entra no
 * bloom é espalhado pelo desfoque até cobrir a tela (ela fica cinza).
 */
const SAFE_COLOR = /* glsl */ `
  vec3 safeColor(vec3 color) {
    return min(max(mix(color, vec3(0.0), isnan(color)), 0.0), 64.0);
  }
`;

/**
 * Último passe: ondulação do espaço-tempo (clique), aberração cromática que
 * cresce com a velocidade da rolagem, festa (giro de matiz), Big Crunch (tudo
 * encolhe para um ponto e renasce num clarão), compressão dos brilhos fortes,
 * vinheta e grão de filme.
 */
const finalShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uRipples: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -10, 0)) },
    uAberration: { value: 0 },
    uWarp: { value: 0 },
    uParty: { value: 0 },
    uGrain: { value: 0.028 },
    uCrunch: { value: 0 },
    uCrunchScale: { value: 1 },
    uBang: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uViewport;
    uniform float uTime;
    uniform vec4 uRipples[${RIPPLES}];
    uniform float uAberration;
    uniform float uWarp;
    uniform float uParty;
    uniform float uGrain;
    /** Big Crunch: 0 a 1, a escala da imagem (a mesma da página) e o clarão do renascimento. */
    uniform float uCrunch;
    uniform float uCrunchScale;
    uniform float uBang;
    varying vec2 vUv;

    ${SAFE_COLOR}

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 hueRotate(vec3 color, float angle) {
      const vec3 k = vec3(0.57735);
      float c = cos(angle);
      return color * c + cross(k, color) * sin(angle) + k * dot(k, color) * (1.0 - c);
    }

    /** Mantém os tons médios e comprime só os brilhos acima de 0.8. */
    vec3 softClip(vec3 color) {
      vec3 over = max(color - 0.8, 0.0);
      return min(color, 0.8) + 0.2 * (1.0 - exp(-over / 0.2));
    }

    void main() {
      float aspect = uViewport.x / uViewport.y;
      // Big Crunch: a imagem inteira encolhe para o centro, na mesma escala da página.
      vec2 uv = uCrunch > 0.0 ? 0.5 + (vUv - 0.5) / uCrunchScale : vUv;
      vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
      float r = length(q);

      for (int i = 0; i < ${RIPPLES}; i++) {
        vec4 ripple = uRipples[i];
        float age = uTime - ripple.z;
        if (age < 0.0 || age > ${RIPPLE_LIFE.toFixed(2)} || ripple.w <= 0.0) continue;
        vec2 d = (vUv - ripple.xy) * vec2(aspect, 1.0);
        float dist = length(d);
        float x = dist - age * 0.62;
        float wave = exp(-x * x * 180.0) * sin(x * 70.0);
        float fade = 1.0 - age / ${RIPPLE_LIFE.toFixed(2)};
        uv += d / max(dist, 0.0001) / vec2(aspect, 1.0) * wave * 0.011 * ripple.w * fade * fade;
      }

      vec2 centered = uv - 0.5;
      vec2 shift = centered * (0.0025 + uAberration) * dot(centered, centered) * 4.0;
      vec3 color = safeColor(vec3(
        texture2D(tDiffuse, uv + shift).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - shift).b
      ));

      // Salto pelo menu: desfoque radial, tudo puxado para o centro.
      if (uWarp > 0.001) {
        vec3 trail = vec3(0.0);
        for (int i = 1; i <= 8; i++) {
          vec2 tap = uv - centered * float(i) / 8.0 * 0.09 * uWarp;
          trail += safeColor(texture2D(tDiffuse, tap).rgb);
        }
        color = mix(color, trail / 8.0, min(uWarp * 1.2, 0.85));
      }

      if (uCrunch > 0.0) {
        // Fora da imagem encolhida, o vazio; a borda escurece num disco que aperta,
        // com um anel de luz no limite.
        vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        float limit = uCrunchScale * 0.5 * sqrt(aspect * aspect + 1.0) * mix(1.0, 0.78, uCrunch);
        color *= inside.x * inside.y * (1.0 - smoothstep(limit * 0.72, limit, r));
        float rim = (r - limit * 0.86) / (0.0015 + limit * 0.01);
        color += vec3(1.0, 0.725, 0.56) * exp(-rim * rim) * sin(3.14159 * min(uCrunch, 1.0)) * 0.9;
        // O ponto: tudo o que sobrou do universo.
        float point = smoothstep(0.55, 1.0, uCrunch);
        color += vec3(1.0, 0.95, 0.88) * (exp(-r * r / 0.00006) * 2.5 + exp(-r * 18.0) * 0.25) * point;
      }
      // Renascimento: clarão saindo do centro.
      color += vec3(1.0, 0.95, 0.88) * uBang * (exp(-r * 6.0) * 0.45 + 0.03);

      color = mix(color, hueRotate(color, uTime * 2.4), uParty);
      color = softClip(color);

      vec2 v = (vUv - 0.5) * vec2(aspect, 1.0);
      color *= mix(0.78 - uWarp * 0.3, 1.0, smoothstep(1.05, 0.35 - uWarp * 0.2, length(v)));
      color += (hash(vUv * uViewport + fract(uTime * 7.3) * 91.0) - 0.5) * uGrain;
      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

export type Post = {
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  setBloom(enabled: boolean): void;
  ripple(x: number, y: number, time: number, strength: number): void;
  uniforms: typeof finalShader.uniforms;
  dispose(): void;
};

/** Limpa a cor na entrada do bloom (o filtro de brilho é o primeiro passo dele). */
function guardBloomInput(bloom: UnrealBloomPass) {
  const material = bloom.materialHighPassFilter;
  const read = "vec4 texel = texture2D( tDiffuse, vUv );";
  if (!material.fragmentShader.includes(read)) {
    console.warn("[stage] filtro de brilho do bloom mudou; entrada sem proteção contra NaN");
    return;
  }
  material.fragmentShader = material.fragmentShader
    .replace("void main() {", `${SAFE_COLOR}\nvoid main() {`)
    .replace(read, `${read}\ntexel.rgb = safeColor( texel.rgb );`);
}

/** Bloom e acabamento de cinema por cima da cena. */
export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  samples: number,
): Post {
  // Multiamostragem no alvo: bordas de vidro e linhas finas sem serrilhado.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.55);
  guardBloomInput(bloom);
  composer.addPass(bloom);
  const finish = new ShaderPass(finalShader);
  composer.addPass(finish);
  const uniforms = finish.uniforms as unknown as typeof finalShader.uniforms;
  let nextRipple = 0;

  return {
    uniforms,
    render() {
      composer.render();
    },
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      uniforms.uViewport.value.set(width * pixelRatio, height * pixelRatio);
      // O bloom não precisa de resolução cheia: metade fica igual e custa um quarto.
      bloom.setSize(Math.round(width * pixelRatio * 0.5), Math.round(height * pixelRatio * 0.5));
    },
    setBloom(enabled) {
      bloom.enabled = enabled;
    },
    ripple(x, y, time, strength) {
      uniforms.uRipples.value[nextRipple].set(x, y, time, strength);
      nextRipple = (nextRipple + 1) % RIPPLES;
    },
    dispose() {
      bloom.dispose();
      finish.dispose();
      composer.dispose();
    },
  };
}
