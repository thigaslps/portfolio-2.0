import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { palette } from "../glsl";
import type { Rng } from "../random";
import { additive, over } from "../sky";

/** Cores da marca em sRGB (o palco desliga a conversão de cor). Acima de 1 = brilha no bloom. */
export const COLORS = {
  paper: new THREE.Color(0.929, 0.918, 0.89),
  signal: new THREE.Color(1, 0.353, 0.122),
  amber: new THREE.Color(1, 0.725, 0.56),
  cool: new THREE.Color(0.74, 0.82, 1),
  muted: new THREE.Color(0.6, 0.59, 0.55),
};

export type StationContext = {
  reduced: boolean;
  /** 0 = máquina boa, 1 = celular ou máquina fraca, 2 = quadro lento (mínimo). */
  tier: number;
  noise: THREE.Texture;
  /** Tamanho da tela em px CSS, para as linhas com espessura em px. */
  lineResolution: THREE.Vector2;
  pixelRatio: { value: number };
  fonts: { sans: string; mono: string; serif: string };
  /** Abertura da página (0 a 1), animada pelo hero. Só o buraco negro usa. */
  intro: { value: number };
};

export type StationFrame = {
  time: number;
  delta: number;
  /** 0 a 1: o objeto se monta conforme o espaço dele entra na tela. */
  presence: number;
  /** -1 entrando por baixo, 0 centrado, 1 saindo por cima. */
  progress: number;
  /** Valor próprio da seção (camada da stack, avanço da linha do tempo). */
  param: number;
  /** Lado do espaço do objeto, em px. */
  size: number;
  /** Ponteiro de -1 a 1, suavizado. */
  pointer: THREE.Vector2;
  /** 0 a 1: carga de quem está segurando o clique nesta seção. */
  hold: number;
  party: number;
};

/** Luz que o objeto joga na página (bordas de botões e molduras perto dele). */
export type StationLight = {
  /** Centro no espaço do objeto (-0,5 a 0,5, y para cima). */
  x: number;
  y: number;
  /** Meia largura de uma luz em faixa, em tamanhos do objeto; 0 = ponto. */
  span: number;
  /** Força, já com a presença: 1 = borda mais perto acesa por inteiro. */
  power: number;
  /** Distância em que a luz cai à metade, em tamanhos do objeto. */
  reach: number;
  /** Frente de onda (pulsar), em tamanhos do objeto; negativo = luz contínua. */
  wave: number;
};

export type Station = {
  object: THREE.Object3D;
  update(frame: StationFrame): void;
  /** Soltar depois de segurar, copiar o e-mail etc. */
  burst?(strength: number): void;
  /**
   * Lente gravitacional nas estrelas (e no nome que cai): raio de Einstein em fração do
   * tamanho, força de 0 a 1 e o raio da sombra, onde não chega luz.
   */
  lens?: { radius: number; strength: number; shadow?: number };
  /** Sem isto, a luz sai do centro com a cor do objeto e cresce com a presença. */
  light?: StationLight;
  /**
   * Pontos sobre a forma do objeto (no espaço dele), para a matéria que viaja entre as
   * seções. Sem isto, `sampleShape` tira os pontos das linhas e malhas do objeto.
   */
  shape?(count: number, rng: Rng): Float32Array;
  dispose(): void;
};

/** Aproxima `current` de `target` com a mesma rapidez em qualquer taxa de quadros. */
export function damp(current: number, target: number, lambda: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * delta));
}

export const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Vidro escuro com a borda acesa (fresnel). Corpo translúcido cobre o céu atrás;
 * a borda soma luz e passa do limiar do bloom.
 */
const glassVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  varying vec2 vCenter;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-view.xyz);
    vLocal = position;
    gl_Position = projectionMatrix * view;
    // O meio da peça na tela (0 a 1): o vidro amplia o céu em volta dele.
    vec4 center = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vCenter = center.xy / center.w * 0.5 + 0.5;
  }
`;

const glassFragment = /* glsl */ `
  ${palette}
  uniform sampler2D uBackdrop;
  uniform float uBackdropOn;
  uniform vec2 uBuffer;
  uniform vec3 uRim;
  uniform float uRimPower;
  uniform float uGlow;
  uniform float uBody;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  varying vec2 vCenter;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float facing = abs(dot(n, normalize(vView)));
    float rim = pow(max(1.0 - facing, 0.0), uRimPower);
    // Luz de cima: a face superior fica um pouco mais clara.
    float top = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 body = mix(INK, DEEP * 0.9, top * 0.6) * (0.6 + top * 0.5);
    float alpha = uBody * (0.55 + rim * 0.45) * uOpacity;
    vec3 color = body * alpha + uRim * rim * uGlow * uOpacity;
    if (uBackdropOn > 0.5 && gl_FrontFacing) {
      // Vidro de verdade: o céu atrás passa ampliado pela peça (um bloco grosso) e desviado
      // pela normal (mais na borda, onde a face inclina), cada cor um pouco diferente
      // (dispersão), e a borda reflete o céu da frente. Só na face da frente: as duas faces
      // somariam o céu duas vezes.
      vec2 uv = gl_FragCoord.xy / uBuffer;
      vec2 from = uv - vCenter;
      vec2 bend = n.xy * (0.012 + rim * 0.03);
      vec3 seen = vec3(
        texture2D(uBackdrop, vCenter + from * 0.87 - bend * 0.85).r,
        texture2D(uBackdrop, vCenter + from * 0.86 - bend).g,
        texture2D(uBackdrop, vCenter + from * 0.85 - bend * 1.18).b
      );
      vec3 mirror = texture2D(uBackdrop, uv + n.xy * 0.08).rgb;
      color += (seen * 0.9 + mirror * rim * 0.9) * uOpacity;
      // A face cobre mais o que está atrás: o céu dali já vem refratado (menos imagem dupla).
      alpha += (1.0 - alpha) * 0.5 * uOpacity;
    }
    gl_FragColor = vec4(color, alpha);
  }
`;

export type GlassOptions = { rim?: THREE.Color; rimPower?: number; glow?: number; body?: number };

/**
 * O céu atrás do vidro (`stage/backdrop.ts`), o mesmo para todo vidro. O palco liga só na
 * qualidade alta e com vidro na tela; desligado, o vidro é o escuro de sempre.
 */
export const glassBackdrop = {
  uBackdrop: { value: null as THREE.Texture | null },
  uBackdropOn: { value: 0 },
  /** Tamanho do desenho em px da tela (o `gl_FragCoord`). */
  uBuffer: { value: new THREE.Vector2(1, 1) },
};

export function glassMaterial({ rim = COLORS.paper, rimPower = 2.6, glow = 1.1, body = 0.82 }: GlassOptions = {}) {
  const material = over(
    new THREE.ShaderMaterial({
      uniforms: {
        ...glassBackdrop,
        uRim: { value: rim.clone() },
        uRimPower: { value: rimPower },
        uGlow: { value: glow },
        uBody: { value: body },
        uOpacity: { value: 1 },
      },
      vertexShader: glassVertex,
      fragmentShader: glassFragment,
      side: THREE.DoubleSide,
    }),
  );
  material.userData.glass = true;
  return material;
}

export type LineOptions = { color?: THREE.Color; width?: number; opacity?: number };

/** Linhas finas com espessura real em px, nítidas em qualquer tela. */
export function lines(
  context: StationContext,
  positions: number[],
  { color = COLORS.paper, width = 1.25, opacity = 1 }: LineOptions = {},
): LineSegments2 {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(positions);
  const material = additive(
    new LineMaterial({ color: color.getHex(), linewidth: width, transparent: true, opacity }),
  );
  material.premultipliedAlpha = true;
  material.color.copy(color);
  // A mesma resolução para todas as linhas: muda junto com a tela.
  material.uniforms.resolution.value = context.lineResolution;
  const segments = new LineSegments2(geometry, material);
  segments.frustumCulled = false;
  return segments;
}

/**
 * Troca os pontos de uma linha criada por `lines` sem recriar o buffer na GPU.
 * Precisa do mesmo número de segmentos da criação.
 */
export function setSegments(line: LineSegments2, values: ArrayLike<number>): void {
  const start = line.geometry.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute;
  start.data.array.set(values);
  start.data.needsUpdate = true;
}

/** Contorno fechado (ou aberto) em pares de pontos para `lines`. */
export function polyline(points: THREE.Vector3[], closed = true): number[] {
  const out: number[] = [];
  const total = closed ? points.length : points.length - 1;
  for (let i = 0; i < total; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    out.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  return out;
}

/** Retângulo de cantos arredondados no plano xz (y fixo), centrado em (cx, cz). */
export function roundedRect(cx: number, cz: number, w: number, d: number, r: number, y = 0, steps = 5) {
  const points: THREE.Vector3[] = [];
  const corners: [number, number, number][] = [
    [cx + w / 2 - r, cz - d / 2 + r, -Math.PI / 2],
    [cx + w / 2 - r, cz + d / 2 - r, 0],
    [cx - w / 2 + r, cz + d / 2 - r, Math.PI / 2],
    [cx - w / 2 + r, cz - d / 2 + r, Math.PI],
  ];
  for (const [x, z, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = start + (i / steps) * (Math.PI / 2);
      points.push(new THREE.Vector3(x + Math.cos(angle) * r, y, z + Math.sin(angle) * r));
    }
  }
  return points;
}

/** Círculo no plano xz. */
export function circle(cx: number, cz: number, radius: number, y = 0, steps = 40) {
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return new THREE.Vector3(cx + Math.cos(angle) * radius, y, cz + Math.sin(angle) * radius);
  });
}

/** Pontos de luz (pacotes, nós): posições escritas a cada quadro pela estação. */
export function glowPoints(context: StationContext, count: number, color: THREE.Color, size = 7) {
  const positions = new Float32Array(count * 3);
  const strength = new Float32Array(count).fill(1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("aStrength", new THREE.BufferAttribute(strength, 1).setUsage(THREE.DynamicDrawUsage));
  const material = additive(
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: color.clone() },
        uSize: { value: size },
        uPixelRatio: context.pixelRatio,
        uOpacity: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aStrength;
        uniform float uSize;
        uniform float uPixelRatio;
        varying float vStrength;
        void main() {
          vStrength = aStrength;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * uPixelRatio * (0.6 + 0.4 * aStrength);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vStrength;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = 1.0 - smoothstep(0.0, 0.32, d);
          float halo = exp(-d * d * 5.0) * 0.45;
          float a = (core * 1.6 + halo) * vStrength * uOpacity * smoothstep(1.0, 0.8, d);
          if (a < 0.003) discard;
          gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.6) * a, a);
        }
      `,
    }),
  );
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, positions, strength, material };
}

/** Letra ou palavra nítida numa textura (para teclas e rótulos). */
export function glyphTexture(text: string, font: string, { size = 256, weight = 600, scale = 0.62 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = size * Math.max(1, Math.ceil(text.length * 0.62));
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#fff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `${weight} ${Math.round(size * scale)}px ${font}`;
    context.fillText(text, canvas.width / 2, canvas.height / 2 + size * 0.04);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { texture, aspect: canvas.width / canvas.height };
}

/** Plano com uma textura de letra, somando luz. */
export function glyphPlane(texture: THREE.Texture, width: number, height: number, color = COLORS.paper) {
  const material = additive(
    new THREE.MeshBasicMaterial({ map: texture, color: color.clone(), transparent: true, side: THREE.DoubleSide }),
  );
  // O alfa da textura vira intensidade na soma.
  material.premultipliedAlpha = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  return mesh;
}

/** Descarta geometria, material e texturas de tudo dentro de um objeto. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const map = (material as THREE.MeshBasicMaterial).map;
      map?.dispose();
      material.dispose();
    }
  });
}
