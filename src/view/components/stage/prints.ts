import * as THREE from "three";
import { over } from "./sky";
import { damp, smoothstep } from "./stations/common";

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * O print como líquido atrás de vidro: parado, é a imagem exata; rolando, o
 * meio fica para trás e as cores se separam; com o mouse em cima, ondas saem
 * do ponteiro e a imagem cresce um pouco dentro da moldura.
 */
const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uSize;
  uniform vec4 uRadius;
  uniform float uPixelRatio;
  uniform float uBend;
  uniform float uHover;
  uniform vec2 uMouse;
  uniform float uTime;
  uniform float uReveal;
  varying vec2 vUv;

  const float PI = 3.14159265;

  /** Retângulo com um raio por canto (x: cima-dir., y: baixo-dir., z: cima-esq., w: baixo-esq.). */
  float roundBox(vec2 p, vec2 extent, vec4 r) {
    r.xy = p.x > 0.0 ? r.xy : r.zw;
    r.x = p.y > 0.0 ? r.x : r.y;
    vec2 q = abs(p) - extent + r.x;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
  }

  void main() {
    float d = roundBox((vUv - 0.5) * uSize, uSize * 0.5, uRadius);
    float mask = clamp(0.5 - d * uPixelRatio, 0.0, 1.0);

    // Entrada: a imagem sobe por trás de uma borda que varre de baixo para cima.
    float edge = uReveal * 1.04 - 0.02;
    mask *= smoothstep(edge + 0.02, edge - 0.02, vUv.y);
    vec2 uv = vUv;
    uv.y += (1.0 - uReveal) * 0.12;

    float zoom = 1.0 + uHover * 0.03 + abs(uBend) * 0.06 + (1.0 - uReveal) * 0.08;
    uv = (uv - 0.5) / zoom + 0.5;
    uv.y += sin(vUv.x * PI) * uBend * 0.025;

    vec2 toMouse = (vUv - uMouse) * vec2(uSize.x / uSize.y, 1.0);
    float dist = length(toMouse);
    float wave = sin(dist * 38.0 - uTime * 5.0) * exp(-dist * 5.0) * uHover;
    uv += toMouse / max(dist, 0.0001) * wave * 0.006;

    float split = abs(uBend) * 0.004 + uHover * exp(-dist * 4.0) * 0.0015;
    vec3 color = vec3(
      texture2D(uMap, uv + vec2(split, 0.0)).r,
      texture2D(uMap, uv).g,
      texture2D(uMap, uv - vec2(split, 0.0)).b
    );
    gl_FragColor = vec4(color * mask, mask);
  }
`;

export type PrintFrame = {
  time: number;
  delta: number;
  /** Velocidade da rolagem em px/s, suavizada. */
  velocity: number;
  /** Ponteiro em px da tela e o elemento embaixo dele. */
  pointer: { x: number; y: number };
  hovered: Element | null;
  viewport: { width: number; height: number };
  pixelRatio: number;
};

type Uniforms = {
  uMap: { value: THREE.Texture | null };
  uSize: { value: THREE.Vector2 };
  uRadius: { value: THREE.Vector4 };
  uPixelRatio: { value: number };
  uBend: { value: number };
  uHover: { value: number };
  uMouse: { value: THREE.Vector2 };
  uTime: { value: number };
  uReveal: { value: number };
};

type Live = {
  element: HTMLElement;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null;
  uniforms: Uniforms | null;
  loading: boolean;
  /** A imagem não decodificou: fica a do DOM, sem tentar de novo a cada quadro. */
  failed: boolean;
  /** -1 = ainda não entrou; 0 a 1 = entrando; a entrada só toca se o print estava pronto antes. */
  reveal: number;
};

/** O programa do material compilou (o three guarda o diagnóstico só quando há erro). */
export function compiled(renderer: THREE.WebGLRenderer, material: THREE.Material): boolean {
  const state = renderer.properties.get(material) as { currentProgram?: { diagnostics?: { runnable: boolean } } };
  const program = state.currentProgram;
  return program !== undefined && program.diagnostics?.runnable !== false;
}

/** Raios dos cantos em px, na ordem do CSS (cima-esq., cima-dir., baixo-dir., baixo-esq.). */
function radiusOf(element: HTMLElement): THREE.Vector4 {
  const [tl = 0, tr = tl, br = tl, bl = tr] = (element.dataset.glRadius ?? "0").split(/\s+/).map(Number);
  return new THREE.Vector4(tr, br, tl, bl);
}

export type Prints = {
  update(elements: HTMLElement[], frame: PrintFrame): void;
  /** Desenha por cima do que o pós-processamento já pôs na tela. */
  render(): void;
  dispose(): void;
};

/**
 * Prints dos projetos desenhados pelo palco, no lugar exato da imagem do DOM
 * (`[data-gl-print]`). Ficam fora do pós-processamento: sem bloom, vinheta ou
 * grão, a imagem parada sai igual à original. A do DOM só some (`data-gl="on"`)
 * depois que a do canvas foi desenhada.
 */
export function createPrints(renderer: THREE.WebGLRenderer, camera: THREE.Camera): Prints {
  const scene = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const lives = new Map<HTMLElement, Live>();
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  let disposed = false;
  // Driver que recusou o shader: os prints saem do palco e a imagem do DOM fica.
  let broken = false;

  function load(live: Live) {
    const img = live.element.querySelector("img");
    if (!img) return;
    live.loading = true;
    // Cópia solta da mesma imagem (vem do cache): na imagem da página, `width` é a
    // largura na tela, e o three reservaria a textura menor que o arquivo.
    const source = new Image();
    img
      .decode()
      .then(() => {
        source.src = img.currentSrc || img.src;
        return source.decode();
      })
      .then(() => {
        if (disposed || !lives.has(live.element)) return;
        const texture = new THREE.Texture(source);
        texture.colorSpace = THREE.NoColorSpace;
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
        // Sobe a textura agora, e não no primeiro quadro em que aparece.
        renderer.initTexture(texture);
        const uniforms: Uniforms = {
          uMap: { value: texture },
          uSize: { value: new THREE.Vector2(1, 1) },
          uRadius: { value: radiusOf(live.element) },
          uPixelRatio: { value: 1 },
          uBend: { value: 0 },
          uHover: { value: 0 },
          uMouse: { value: new THREE.Vector2(0.5, 0.5) },
          uTime: { value: 0 },
          uReveal: { value: 1 },
        };
        const material = over(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment }));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.visible = false;
        scene.add(mesh);
        live.mesh = mesh;
        live.uniforms = uniforms;
        // Pronto antes de entrar na tela: a entrada fica por conta do palco.
        const rect = live.element.getBoundingClientRect();
        live.reveal = rect.top > window.innerHeight * 0.9 ? -1 : 1;
      })
      .catch(() => {
        live.loading = false;
        live.failed = true;
      });
  }

  function drop(live: Live) {
    delete live.element.dataset.gl;
    if (!live.mesh) return;
    scene.remove(live.mesh);
    live.uniforms?.uMap.value?.dispose();
    live.mesh.material.dispose();
    live.mesh = null;
    live.uniforms = null;
  }

  return {
    update(elements, frame) {
      if (broken) return;
      const present = new Set(elements);
      for (const [element, live] of lives) {
        if (present.has(element)) continue;
        drop(live);
        lives.delete(element);
      }

      const { width, height } = frame.viewport;
      for (const element of elements) {
        let live = lives.get(element);
        if (!live) {
          live = { element, mesh: null, uniforms: null, loading: false, failed: false, reveal: 1 };
          lives.set(element, live);
        }
        const rect = element.getBoundingClientRect();
        const near = rect.bottom > -height && rect.top < height * 2.5 && rect.width > 0;
        if (near && !live.mesh && !live.loading && !live.failed) load(live);
        const mesh = live.mesh;
        const uniforms = live.uniforms;
        if (!mesh || !uniforms) continue;

        const visible = rect.bottom > 0 && rect.top < height && rect.width > 0;
        mesh.visible = visible;
        if (!visible) continue;
        mesh.position.set(rect.left + rect.width / 2 - width / 2, height / 2 - (rect.top + rect.height / 2), 0);
        mesh.scale.set(rect.width, rect.height, 1);

        if (live.reveal < 0 && rect.top < height * 0.85) live.reveal = 0;
        if (live.reveal >= 0 && live.reveal < 1) live.reveal = Math.min(1, live.reveal + frame.delta / 1.3);
        uniforms.uReveal.value = live.reveal < 0 ? 0 : smoothstep(0, 1, live.reveal);

        const inside =
          frame.pointer.x >= rect.left &&
          frame.pointer.x <= rect.right &&
          frame.pointer.y >= rect.top &&
          frame.pointer.y <= rect.bottom;
        const hovered = inside && frame.hovered !== null && element.contains(frame.hovered);
        uniforms.uHover.value = damp(uniforms.uHover.value, hovered ? 1 : 0, 5, frame.delta);
        if (inside) {
          const u = (frame.pointer.x - rect.left) / rect.width;
          const v = 1 - (frame.pointer.y - rect.top) / rect.height;
          uniforms.uMouse.value.set(
            damp(uniforms.uMouse.value.x, u, 8, frame.delta),
            damp(uniforms.uMouse.value.y, v, 8, frame.delta),
          );
        }
        uniforms.uSize.value.set(rect.width, rect.height);
        uniforms.uPixelRatio.value = frame.pixelRatio;
        uniforms.uBend.value = Math.max(-1, Math.min(1, frame.velocity / 2600));
        uniforms.uTime.value = frame.time;
      }
    },
    render() {
      if (broken) return;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
      // Só agora a imagem do DOM pode sumir: a do canvas já está na tela.
      for (const live of lives.values()) {
        if (!live.mesh?.visible || live.element.dataset.gl === "on") continue;
        if (!compiled(renderer, live.mesh.material)) {
          broken = true;
          for (const other of lives.values()) drop(other);
          lives.clear();
          return;
        }
        live.element.dataset.gl = "on";
      }
    },
    dispose() {
      disposed = true;
      for (const live of lives.values()) drop(live);
      lives.clear();
      geometry.dispose();
    },
  };
}
