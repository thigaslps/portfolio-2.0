import * as THREE from "three";
import { fallLocal, fallPose, type FallHole } from "./fall";
import { compiled } from "./prints";
import { over } from "./sky";
import type { NameTarget } from "./types";

const vertex = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xy;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/**
 * Uma letra caindo. Cada pixel pergunta à lente de onde vem a luz que chega nele
 * (lente de ponto): longe do buraco é a própria letra; perto, a imagem de fora estica
 * em arco e uma segunda imagem, invertida, aparece do outro lado (anel de Einstein).
 * Dentro da sombra não chega luz nenhuma.
 */
const fragment = /* glsl */ `
  uniform sampler2D uAtlas;
  /** Retângulo da letra no atlas: canto de baixo e tamanho, em UV. */
  uniform vec4 uCell;
  uniform vec2 uCenter;
  /** Do mundo para a letra (matriz 2x2 por linhas). */
  uniform vec4 uInverse;
  /** Centro da lente, raio de Einstein (px) e força. */
  uniform vec4 uLens;
  uniform float uShadow;
  uniform vec3 uColor;
  uniform vec3 uGlow;
  uniform float uAlpha;
  varying vec2 vWorld;

  void main() {
    vec2 theta = vWorld - uLens.xy;
    float r2 = max(dot(theta, theta), 1.0);
    vec2 beta = vWorld - uLens.w * uLens.z * uLens.z * theta / r2;
    vec2 v = beta - uCenter;
    vec2 local = vec2(dot(uInverse.xy, v), dot(uInverse.zw, v)) + 0.5;
    if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) discard;
    vec2 uv = uCell.xy + local * uCell.zw;
    float ink = texture2D(uAtlas, uv).a;
    // Brasa: a mesma letra num nível de mipmap alto vira o brilho em volta dela.
    float halo = texture2D(uAtlas, uv, 3.5).a;
    float sky = uShadow > 0.0 ? smoothstep(uShadow, uShadow + 1.5, sqrt(r2)) : 1.0;
    float alpha = ink * uAlpha * sky;
    gl_FragColor = vec4((uColor * ink + uGlow * halo) * uAlpha * sky, alpha);
  }
`;

/** Folga em volta de cada letra no atlas, em em: a itálica passa da caixa e a brasa espalha. */
const PAD = 0.4;
const MAX_ATLAS = 4096;
/** Cores em sRGB, como no CSS: `paper` (a letra parada), a brasa e o vermelho do horizonte. */
const PAPER = new THREE.Color(0.929, 0.918, 0.89);
const EMBER = new THREE.Color(1, 0.76, 0.6);
const DEEP = new THREE.Color(0.62, 0.08, 0.025);
const GLOW = new THREE.Color(1, 0.42, 0.14);

type Cell = { u: number; v: number; du: number; dv: number; width: number; height: number };
type Atlas = { texture: THREE.CanvasTexture; cells: Cell[]; key: string };

type LetterUniforms = {
  uAtlas: { value: THREE.Texture | null };
  uCell: { value: THREE.Vector4 };
  uCenter: { value: THREE.Vector2 };
  uInverse: { value: THREE.Vector4 };
  uLens: { value: THREE.Vector4 };
  uShadow: { value: number };
  uColor: { value: THREE.Color };
  uGlow: { value: THREE.Color };
  uAlpha: { value: number };
};

type Letter = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; uniforms: LetterUniforms };

/** O buraco negro na tela, para o nome: centro, sombra e lente (raio de Einstein e força). */
export type NameHole = FallHole & { einstein: number; strength: number };

export type NameFrame = {
  viewport: { width: number; height: number };
  pixelRatio: number;
  hole: NameHole | null;
  /** Big Crunch: não desenha e não mexe no DOM. */
  paused: boolean;
};

export type NameLayer = {
  update(target: NameTarget | null, frame: NameFrame): void;
  /** Desenha por cima do que o pós-processamento já pôs na tela. */
  render(): void;
  /** O palco parou (contexto perdido): as letras do DOM voltam. */
  release(): void;
  dispose(): void;
};

/**
 * Cada letra na textura, no tamanho em que está na tela, com a linha de base onde o
 * navegador a põe dentro da caixa (meia entrelinha acima da fonte).
 */
function buildAtlas(chars: HTMLElement[], pixelRatio: number, key: string): Atlas | null {
  const specs = chars.map((char) => {
    const style = getComputedStyle(char);
    const pad = Math.ceil(parseFloat(style.fontSize) * PAD);
    return {
      text: char.firstChild?.textContent ?? "",
      font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
      box: char.offsetHeight,
      pad,
      width: char.offsetWidth + pad * 2,
      height: char.offsetHeight + pad * 2,
    };
  });

  // Prateleiras: letras lado a lado até a largura máxima.
  let scale = pixelRatio;
  const layout = () => {
    const limit = MAX_ATLAS / scale;
    const spots: { x: number; y: number }[] = [];
    let x = 0;
    let y = 0;
    let row = 0;
    let width = 0;
    for (const spec of specs) {
      if (x > 0 && x + spec.width > limit) {
        x = 0;
        y += row;
        row = 0;
      }
      spots.push({ x, y });
      x += spec.width;
      row = Math.max(row, spec.height);
      width = Math.max(width, x);
    }
    return { spots, width, height: y + row };
  };
  let packed = layout();
  if (packed.height * scale > MAX_ATLAS) {
    scale = MAX_ATLAS / packed.height;
    packed = layout();
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(packed.width * scale);
  canvas.height = Math.ceil(packed.height * scale);
  const context = canvas.getContext("2d");
  if (!context || canvas.width === 0 || canvas.height === 0) return null;
  context.scale(scale, scale);
  context.fillStyle = "#fff";
  context.textBaseline = "alphabetic";
  const cells = specs.map((spec, index) => {
    const spot = packed.spots[index];
    context.font = spec.font;
    const metrics = context.measureText(spec.text);
    const ascent = metrics.fontBoundingBoxAscent;
    const baseline = (spec.box - (ascent + metrics.fontBoundingBoxDescent)) / 2 + ascent;
    context.fillText(spec.text, spot.x + spec.pad, spot.y + spec.pad + baseline);
    // A textura sobe de cabeça para baixo (flipY): v conta de baixo.
    return {
      u: (spot.x * scale) / canvas.width,
      v: 1 - ((spot.y + spec.height) * scale) / canvas.height,
      du: (spec.width * scale) / canvas.width,
      dv: (spec.height * scale) / canvas.height,
      width: spec.width,
      height: spec.height,
    };
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return { texture, cells, key };
}

/** Matriz 2x2 por linhas: [a, b, c, d] = [[a, b], [c, d]]. */
type Mat2 = [number, number, number, number];
const multiply = (m: Mat2, n: Mat2): Mat2 => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
];
const rotation = (angle: number): Mat2 => [Math.cos(angle), -Math.sin(angle), Math.sin(angle), Math.cos(angle)];

/**
 * O nome do hero caindo no buraco negro, desenhado pelo palco. Parada, cada letra é a do
 * DOM (mesma fonte, lugar e cor); na queda ela gira em espiral, estica com a maré,
 * esquenta, avermelha e congela no horizonte, e a lente do buraco a distorce. As letras
 * do DOM só somem (`data-name-gl="on"`) depois que as do canvas foram desenhadas.
 */
export function createNameLayer(renderer: THREE.WebGLRenderer, camera: THREE.Camera): NameLayer {
  const scene = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const letters: Letter[] = [];
  let atlas: Atlas | null = null;
  let flagged: HTMLElement | null = null;
  let element: HTMLElement | null = null;
  let drawing = false;
  // O shader foi testado num quadro com letra desenhada (só então o DOM pode esconder as dele).
  let verified = false;
  // Driver que recusou o shader: as letras do DOM caem como antes.
  let broken = false;

  function setFlag(on: boolean) {
    if (on && element && flagged !== element) {
      if (flagged) delete flagged.dataset.nameGl;
      element.dataset.nameGl = "on";
      flagged = element;
    }
    if (!on && flagged) {
      delete flagged.dataset.nameGl;
      flagged = null;
    }
  }

  function hideAll() {
    drawing = false;
    for (const letter of letters) letter.mesh.visible = false;
  }

  function letterAt(index: number): Letter {
    let letter = letters[index];
    if (letter) return letter;
    const uniforms: LetterUniforms = {
      uAtlas: { value: null },
      uCell: { value: new THREE.Vector4() },
      uCenter: { value: new THREE.Vector2() },
      uInverse: { value: new THREE.Vector4() },
      uLens: { value: new THREE.Vector4() },
      uShadow: { value: 0 },
      uColor: { value: PAPER.clone() },
      uGlow: { value: new THREE.Color(0, 0, 0) },
      uAlpha: { value: 1 },
    };
    const material = over(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    letter = { mesh, uniforms };
    letters[index] = letter;
    return letter;
  }

  function dropAtlas() {
    atlas?.texture.dispose();
    atlas = null;
  }

  return {
    update(target, frame) {
      element = target?.element ?? null;
      if (broken || !target) {
        hideAll();
        setFlag(false);
        return;
      }
      const resting = target.letters();
      // Sem queda ou sem medida: as letras são as do DOM (também no renascimento do Big
      // Crunch, quando a abertura já anima as do DOM com o palco ainda pausado).
      if (target.fall <= 0 || resting.length !== target.chars.length || resting.length === 0) {
        hideAll();
        setFlag(false);
        return;
      }
      if (frame.paused) {
        hideAll();
        return;
      }
      if (!frame.hole) {
        // Sem buraco não há o que desenhar. Já engolidas, o DOM continua escondido; senão,
        // a queda do DOM assume (o nome não pode sumir no meio).
        hideAll();
        if (!resting.every((rest) => fallLocal(target.fall, rest.delay) >= 1)) setFlag(false);
        return;
      }

      const key = `${frame.pixelRatio}|${resting.map((letter) => `${letter.width}x${letter.height}`).join(",")}`;
      if (atlas?.key !== key) {
        dropAtlas();
        atlas = buildAtlas(target.chars, frame.pixelRatio, key);
      }
      if (!atlas) {
        hideAll();
        setFlag(false);
        return;
      }

      const { width, height } = frame.viewport;
      const hole = frame.hole;
      const lensX = hole.x - width / 2;
      const lensY = height / 2 - hole.y;
      drawing = false;
      for (let index = letters.length - 1; index >= resting.length; index--) letters[index].mesh.visible = false;
      resting.forEach((rest, index) => {
        const letter = letterAt(index);
        const cell = atlas?.cells[index];
        const pose = fallPose(rest, hole, fallLocal(target.fall, rest.delay), index);
        if (!cell || pose.alpha <= 0.002) {
          letter.mesh.visible = false;
          return;
        }
        // Da letra (-0,5 a 0,5) para o mundo (px, y para cima): tamanho, giro e a maré
        // ao longo da direção do buraco. Na tela o y desce, então os ângulos trocam de sinal.
        const radial = -pose.radial;
        const tide = multiply(
          multiply(rotation(radial), [pose.stretch, 0, 0, 1 / Math.sqrt(pose.stretch)]),
          rotation(-radial),
        );
        const forward = multiply(
          multiply(tide, rotation(-pose.spin)),
          [cell.width * pose.scale, 0, 0, cell.height * pose.scale],
        );
        const det = forward[0] * forward[3] - forward[1] * forward[2];
        const centerX = pose.x - width / 2;
        const centerY = height / 2 - pose.y;

        // Área a desenhar: a letra, a imagem empurrada pela lente e, perto, o anel.
        const lens = hole.strength * pose.lens;
        const push = hole.einstein * lens;
        let left = Infinity;
        let right = -Infinity;
        let bottom = Infinity;
        let top = -Infinity;
        for (const [qx, qy] of [
          [-0.5, -0.5],
          [0.5, -0.5],
          [-0.5, 0.5],
          [0.5, 0.5],
        ]) {
          const x = centerX + forward[0] * qx + forward[1] * qy;
          const y = centerY + forward[2] * qx + forward[3] * qy;
          left = Math.min(left, x - push);
          right = Math.max(right, x + push);
          bottom = Math.min(bottom, y - push);
          top = Math.max(top, y + push);
        }
        if (lens > 0.01 && Math.hypot(centerX - lensX, centerY - lensY) < hole.einstein * 8) {
          const ring = hole.einstein * 1.1;
          left = Math.min(left, lensX - ring);
          right = Math.max(right, lensX + ring);
          bottom = Math.min(bottom, lensY - ring);
          top = Math.max(top, lensY + ring);
        }
        letter.mesh.position.set((left + right) / 2, (bottom + top) / 2, 0);
        letter.mesh.scale.set(right - left + 2, top - bottom + 2, 1);
        letter.mesh.visible = true;
        drawing = true;

        const uniforms = letter.uniforms;
        uniforms.uAtlas.value = atlas?.texture ?? null;
        uniforms.uCell.value.set(cell.u, cell.v, cell.du, cell.dv);
        uniforms.uCenter.value.set(centerX, centerY);
        uniforms.uInverse.value.set(forward[3] / det, -forward[1] / det, -forward[2] / det, forward[0] / det);
        uniforms.uLens.value.set(lensX, lensY, hole.einstein, lens);
        uniforms.uShadow.value = hole.strength > 0 ? hole.shadow : 0;
        // Papel, brasa e o vermelho do horizonte, apagando junto.
        uniforms.uColor.value
          .copy(PAPER)
          .lerp(EMBER, pose.heat)
          .lerp(DEEP, pose.shift)
          .multiplyScalar(1 - pose.shift * 0.55);
        uniforms.uGlow.value.copy(GLOW).multiplyScalar(pose.heat * 0.6 * (1 - pose.shift * 0.6));
        uniforms.uAlpha.value = pose.alpha;
      });
      // Todas já engolidas: com o shader testado, o DOM continua escondido.
      if (!drawing && verified) setFlag(true);
    },
    render() {
      if (broken || !drawing) return;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
      if (!verified) {
        const shown = letters.find((letter) => letter.mesh.visible);
        if (!shown) return;
        if (!compiled(renderer, shown.mesh.material)) {
          broken = true;
          hideAll();
          setFlag(false);
          return;
        }
        verified = true;
      }
      // Só agora as letras do DOM podem sumir: as do canvas já estão na tela.
      setFlag(true);
    },
    release() {
      hideAll();
      setFlag(false);
    },
    dispose() {
      hideAll();
      setFlag(false);
      dropAtlas();
      for (const letter of letters) letter.mesh.material.dispose();
      letters.length = 0;
      geometry.dispose();
    },
  };
}
