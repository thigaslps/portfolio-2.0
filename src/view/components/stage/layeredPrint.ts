import * as THREE from "three";
import { roundBox } from "./glsl";
import { MAX_CHILDREN, assemblyOf, liftOf, parentsOf, tiltOf, type PrintLayerSpec, type PrintLayout } from "./printLayers";
import { over } from "./sky";
import { damp } from "./stations/common";

/** Altura de um nível acima do de baixo, em larguras do print. */
const GAP = 0.055;
/** Desmontado: inclinado para trás, girado no próprio plano (rad) e menor, para caber na moldura. */
const TILT = 0.85;
const ROLL = -0.28;
const FIT = 0.3;
/** Com o mouse em cima, as camadas se abrem até esta fração do desmontado. */
const HOVER_LIFT = 0.2;
/** Folga da malha em volta de cada camada, em px da imagem: a borda antisserrilhada cai nela. */
const PAD = 6;

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Uma camada do print: o pedaço dela na imagem, com a borda acesa enquanto está no
 * ar; onde um filho estava, o vão (a cor do fundo em volta) e a sombra dele. Tudo
 * em px da imagem; o recorte final é a moldura do print na tela.
 */
const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uImage;
  /** Esta camada em px da imagem: x, y (de cima), largura e altura. */
  uniform vec4 uRect;
  uniform float uRadius;
  uniform float uGlow;
  uniform vec4 uKids[${MAX_CHILDREN}];
  uniform vec3 uKidColor[${MAX_CHILDREN}];
  /** Raio dos cantos do filho e a altura dele acima desta camada, em px da imagem. */
  uniform vec2 uKidMeta[${MAX_CHILDREN}];
  uniform int uKidCount;
  /** A moldura do print em px do canvas (x0, y0, x1, y1, y para cima) e os raios dela. */
  uniform vec4 uClip;
  uniform vec4 uClipRadius;
  uniform float uBend;
  varying vec2 vUv;

  const float PI = 3.14159265;
  const vec3 PAPER = vec3(0.929, 0.918, 0.890);

  ${roundBox}

  void main() {
    // Este pixel em px da imagem (y para baixo); a malha tem a folga em volta da camada.
    vec2 local = (vUv - 0.5) * (uRect.zw + ${(2 * PAD).toFixed(1)});
    vec2 img = uRect.xy + uRect.zw * 0.5 + vec2(local.x, -local.y);
    float d = roundBox(local, uRect.zw * 0.5, vec4(uRadius));
    float aa = max(fwidth(d), 0.0001);
    float mask = clamp(0.5 - d / aa, 0.0, 1.0);

    vec2 clipCenter = (uClip.xy + uClip.zw) * 0.5;
    float clipped = roundBox(gl_FragCoord.xy - clipCenter, (uClip.zw - uClip.xy) * 0.5, uClipRadius);
    // O menor dos dois, e não o produto: montada, a borda da base e a da moldura caem no mesmo pixel.
    float alpha = min(mask, clamp(0.5 - clipped, 0.0, 1.0));
    if (alpha <= 0.0) discard;

    // A mesma onda da rolagem do print plano, pela posição na imagem: as camadas seguem alinhadas.
    vec2 uv = img / uImage;
    uv = (uv - 0.5) / (1.0 + abs(uBend) * 0.06) + 0.5;
    uv.y -= sin(uv.x * PI) * uBend * 0.025;
    vec2 tex = vec2(uv.x, 1.0 - uv.y);
    float split = abs(uBend) * 0.004;
    vec3 color = vec3(
      texture2D(uMap, tex + vec2(split, 0.0)).r,
      texture2D(uMap, tex).g,
      texture2D(uMap, tex - vec2(split, 0.0)).b
    );

    for (int i = 0; i < ${MAX_CHILDREN}; i++) {
      if (i >= uKidCount) break;
      float height = uKidMeta[i].y;
      if (height <= 0.0) continue;
      float open = smoothstep(0.0, 10.0, height);
      vec4 kid = uKids[i];
      vec4 corner = vec4(uKidMeta[i].x);
      vec2 q = img - (kid.xy + kid.zw * 0.5);
      q.y = -q.y;
      // O vão que ele deixou: a cor do fundo em volta, mais escura junto da parede.
      float hole = roundBox(q, kid.zw * 0.5, corner);
      float inside = clamp(0.5 - hole / aa, 0.0, 1.0) * open;
      float wall = 1.0 - smoothstep(0.0, 24.0, -hole);
      color = mix(color, uKidColor[i] * (1.0 - 0.5 * wall), inside);
      // A sombra dele, mais longe e mais macia quanto mais alto ele está.
      float blur = 6.0 + height * 0.45;
      float shade = roundBox(q - vec2(0.1, -0.28) * height, kid.zw * 0.5, corner);
      color *= 1.0 - (1.0 - smoothstep(-blur, blur, shade)) * open * 0.55;
    }

    // Borda acesa enquanto a camada está no ar (uns 1,5 px na tela).
    float edge = 1.0 - smoothstep(0.0, 1.5, abs(d) / aa);
    color += PAPER * edge * uGlow * 0.6;

    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

type Uniforms = {
  uMap: { value: THREE.Texture };
  uImage: { value: THREE.Vector2 };
  uRect: { value: THREE.Vector4 };
  uRadius: { value: number };
  uGlow: { value: number };
  uKids: { value: THREE.Vector4[] };
  uKidColor: { value: THREE.Color[] };
  uKidMeta: { value: THREE.Vector2[] };
  uKidCount: { value: number };
  uClip: { value: THREE.Vector4 };
  uClipRadius: { value: THREE.Vector4 };
  uBend: { value: number };
};

type Plane = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  uniforms: Uniforms;
  level: number;
  /** Índices dos filhos diretos em `planes`. */
  kids: number[];
  /** Altura agora, em larguras do print. */
  z: number;
  /** Bordas no grupo (esquerda, direita, cima, baixo), em larguras do print. */
  bounds: [number, number, number, number];
};

/** O que a camada lê do quadro do palco (é um pedaço de `PrintFrame`). */
export type LayeredFrame = {
  delta: number;
  /** Velocidade da rolagem em px/s, suavizada. */
  velocity: number;
  pointer: { x: number; y: number };
  viewport: { width: number; height: number };
  /** Tamanho do canvas em px do aparelho (o recorte é em `gl_FragCoord`). */
  buffer: { width: number; height: number };
  /** Distância da câmera ao plano da página, em px (para a perspectiva). */
  distance: number;
};

export type LayeredPrint = {
  object: THREE.Group;
  /** O material da base (as camadas usam o mesmo programa): diz se o shader compilou. */
  material: THREE.ShaderMaterial;
  /** `hold`: fica montado, pela posição ou não (ficou pronto já na tela). */
  update(rect: DOMRect, frame: LayeredFrame, hovered: boolean, hold: boolean): void;
  /** Saiu da tela: sem mouse em cima na volta. */
  leave(): void;
  dispose(): void;
};

/**
 * A cor do fundo em volta de cada camada (o vão que ela deixa ao subir), lida da
 * imagem uma vez: a média de pontos logo fora de cada lado, dentro do pai e fora
 * de outras camadas (que não sejam as de baixo dela).
 */
function holeColors(source: CanvasImageSource, layout: PrintLayout, parents: number[]): THREE.Color[] {
  const { width, height, layers } = layout;
  // Um quarto do tamanho basta para a cor do fundo e custa bem menos para desenhar e ler.
  const scale = 0.25;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return layers.map(() => new THREE.Color(0, 0, 0));
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const whole: PrintLayerSpec = [0, 0, width, height, 0, 0];

  // Cada pixel da cópia é a média de um bloco de 4 x 4 da imagem: perto de uma borda, o
  // bloco mistura as duas cores. Vale o bloco inteiro dentro do pai e longe das outras.
  const step = 1 / scale;
  const within = (spec: PrintLayerSpec, bx: number, by: number) =>
    bx * step >= spec[0] &&
    by * step >= spec[1] &&
    (bx + 1) * step <= spec[0] + spec[2] &&
    (by + 1) * step <= spec[1] + spec[3];
  const touches = (spec: PrintLayerSpec, bx: number, by: number) =>
    bx * step < spec[0] + spec[2] && (bx + 1) * step > spec[0] && by * step < spec[1] + spec[3] && (by + 1) * step > spec[1];

  return layers.map((layer, index) => {
    const [x, y, w, h] = layer;
    const parent = parents[index] >= 0 ? layers[parents[index]] : whole;
    const below = new Set<number>();
    for (let up = parents[index]; up >= 0; up = parents[up]) below.add(up);
    const around = [
      [x - 10, y + h / 2],
      [x + w + 10, y + h / 2],
      [x + w / 2, y - 10],
      [x + w / 2, y + h + 10],
    ]
      .map(([px, py]) => [Math.floor(px * scale), Math.floor(py * scale)])
      .filter(([bx, by]) => within(parent, bx, by));
    const clear = around.filter(([bx, by]) => layers.every((other, o) => below.has(o) || !touches(other, bx, by)));
    const blocks = clear.length > 0 ? clear : around;
    if (blocks.length === 0) return new THREE.Color(0, 0, 0);

    let r = 0;
    let g = 0;
    let b = 0;
    for (const [bx, by] of blocks) {
      const data = context.getImageData(bx, by, 1, 1).data;
      r += data[0];
      g += data[1];
      b += data[2];
    }
    const total = blocks.length * 255;
    // Cor crua em sRGB, como o resto do palco.
    return new THREE.Color(r / total, g / total, b / total);
  });
}

/**
 * Print em camadas (vista explodida): base e camadas (`printLayers.ts`) como planos
 * com a mesma textura, num grupo no lugar do print. Desmontado ao entrar na tela,
 * inclinado e com as camadas no ar; com a rolagem ele se deita e as camadas pousam,
 * as de cima por último, até virar a imagem exata. Com o mouse em cima, abre um
 * pouco de novo e inclina para o ponteiro. Nada sai da moldura do print.
 */
export function createLayeredPrint(
  texture: THREE.Texture,
  source: CanvasImageSource,
  layout: PrintLayout,
  geometry: THREE.PlaneGeometry,
  /** Raios dos cantos da moldura em px (cima-dir., baixo-dir., cima-esq., baixo-esq.). */
  radius: THREE.Vector4,
): LayeredPrint {
  const { width, height, layers } = layout;
  const parents = parentsOf(layers);
  const colors = holeColors(source, layout, parents);
  const group = new THREE.Group();
  const specs: PrintLayerSpec[] = [[0, 0, width, height, 0, 0], ...layers];

  const planes: Plane[] = specs.map(([x, y, w, h, corner, level]) => {
    const uniforms: Uniforms = {
      uMap: { value: texture },
      uImage: { value: new THREE.Vector2(width, height) },
      uRect: { value: new THREE.Vector4(x, y, w, h) },
      uRadius: { value: corner },
      uGlow: { value: 0 },
      uKids: { value: Array.from({ length: MAX_CHILDREN }, () => new THREE.Vector4()) },
      uKidColor: { value: Array.from({ length: MAX_CHILDREN }, () => new THREE.Color()) },
      uKidMeta: { value: Array.from({ length: MAX_CHILDREN }, () => new THREE.Vector2()) },
      uKidCount: { value: 0 },
      uClip: { value: new THREE.Vector4() },
      uClipRadius: { value: new THREE.Vector4() },
      uBend: { value: 0 },
    };
    const material = over(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = level;
    // Em larguras do print, com a origem no centro da imagem e y para cima.
    mesh.position.set((x + w / 2) / width - 0.5, (height / 2 - (y + h / 2)) / width, 0);
    mesh.scale.set((w + 2 * PAD) / width, (h + 2 * PAD) / width, 1);
    group.add(mesh);
    const bounds: Plane["bounds"] = [x / width - 0.5, (x + w) / width - 0.5, (height / 2 - y) / width, (height / 2 - y - h) / width];
    return { mesh, uniforms, level, kids: [], z: 0, bounds };
  });

  parents.forEach((parent, index) => planes[parent + 1].kids.push(index + 1));
  for (const plane of planes) {
    plane.uniforms.uKidCount.value = plane.kids.length;
    plane.kids.forEach((kid, slot) => {
      const [x, y, w, h, corner] = specs[kid];
      plane.uniforms.uKids.value[slot].set(x, y, w, h);
      plane.uniforms.uKidColor.value[slot].copy(colors[kid - 1]);
      plane.uniforms.uKidMeta.value[slot].set(corner, 0);
    });
  }

  let hover = 0;
  const mouse = new THREE.Vector2(0.5, 0.5);
  const corner = new THREE.Vector3();

  /**
   * Quanto encolher (até 1) para todas as camadas, vistas em perspectiva, caberem no
   * retângulo do print: a moldura recorta o que sai, e cortaria os cantos.
   */
  function fitScale(size: number, stretch: number, rect: DOMRect, distance: number): number {
    let scale = 1;
    for (let pass = 0; pass < 2; pass++) {
      group.scale.set(size * scale, size * scale * stretch, size * scale);
      group.updateMatrix();
      let ratio = 0;
      for (const plane of planes) {
        const [left, right, top, bottom] = plane.bounds;
        for (let c = 0; c < 4; c++) {
          corner.set(c & 1 ? right : left, c & 2 ? bottom : top, plane.z).applyMatrix4(group.matrix);
          const k = distance / (distance - corner.z);
          ratio = Math.max(
            ratio,
            Math.abs(corner.x * k - group.position.x) / (rect.width / 2),
            Math.abs(corner.y * k - group.position.y) / (rect.height / 2),
          );
        }
      }
      if (ratio <= 1) break;
      scale /= ratio;
    }
    return scale;
  }

  return {
    object: group,
    material: planes[0].mesh.material,
    update(rect, frame, hovered, hold) {
      const { width: viewWidth, height: viewHeight } = frame.viewport;
      hover = damp(hover, hovered ? 1 : 0, 4, frame.delta);
      // A aproximação nunca chega a 0: sem isto, as camadas seriam desenhadas para sempre.
      if (!hovered && hover < 1e-3) hover = 0;
      if (hovered) {
        mouse.set(
          damp(mouse.x, (frame.pointer.x - rect.left) / rect.width, 6, frame.delta),
          damp(mouse.y, (frame.pointer.y - rect.top) / rect.height, 6, frame.delta),
        );
      }

      const assembly = hold ? 1 : assemblyOf(rect.top + rect.height / 2, viewHeight);
      const open = HOVER_LIFT * hover;
      const tilt = Math.max(tiltOf(assembly), open);
      group.position.set(rect.left + rect.width / 2 - viewWidth / 2, viewHeight / 2 - (rect.top + rect.height / 2), 0);
      // O lado sob o ponteiro afunda, como um cartão apertado.
      group.rotation.set(
        -TILT * tilt + (mouse.y - 0.5) * 0.35 * hover,
        (mouse.x - 0.5) * 0.45 * hover,
        ROLL * tiltOf(assembly),
      );

      let moving = tilt > 0;
      for (const plane of planes) {
        plane.z = plane.level === 0 ? 0 : GAP * plane.level * Math.max(liftOf(assembly, plane.level), open);
        plane.mesh.position.z = plane.z;
        if (plane.z > 0) moving = true;
      }

      // Montado, cobre o retângulo do print como o print plano (que estica a imagem até ele):
      // a altura do retângulo difere da proporção da imagem por frações de px.
      const stretch = (rect.height / rect.width) * (width / height);
      let size = rect.width * (1 - FIT * tilt);
      if (moving) size *= fitScale(size, stretch, rect, frame.distance);
      group.scale.set(size, size * stretch, size);

      // O recorte é em px do canvas, que é arredondado: a razão exata, e não a da tela.
      const scaleX = frame.buffer.width / viewWidth;
      const scaleY = frame.buffer.height / viewHeight;
      const bend = Math.max(-1, Math.min(1, frame.velocity / 2600));
      for (const plane of planes) {
        const uniforms = plane.uniforms;
        // Tudo no lugar: só a base, as camadas repetiriam os mesmos pixels.
        plane.mesh.visible = plane.level === 0 || moving;
        uniforms.uGlow.value = plane.level === 0 ? tilt : Math.min(1, plane.z / GAP);
        plane.kids.forEach((kid, slot) => {
          uniforms.uKidMeta.value[slot].y = (planes[kid].z - plane.z) * width;
        });
        uniforms.uClip.value.set(
          rect.left * scaleX,
          (viewHeight - rect.bottom) * scaleY,
          rect.right * scaleX,
          (viewHeight - rect.top) * scaleY,
        );
        uniforms.uClipRadius.value.copy(radius).multiplyScalar((scaleX + scaleY) / 2);
        uniforms.uBend.value = bend;
      }
    },
    leave() {
      hover = 0;
    },
    dispose() {
      for (const plane of planes) plane.mesh.material.dispose();
    },
  };
}
