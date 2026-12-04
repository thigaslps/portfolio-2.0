import * as THREE from "three";
import { SECTION_JUMP_EVENT, gsap } from "@/lib/gsap";
import type { Constellation } from "./constellation";
import { createDirector } from "./director";
import { placeInSlot } from "./placement";
import {
  MORPH_SPREAD,
  MORPH_WINDOW,
  SWIRL,
  dustFragment,
  dustVertex,
  glowFragment,
  lineFragment,
  lineVertex,
  nebulaFragment,
  nebulaVertex,
  nodeFragment,
  nodeVertex,
  starFragment,
  starVertex,
} from "./shaders";
import { SHAPE_MOTION, buildShape, buildVoid, type ShapeData, type Viewport } from "./shapes";
import { buildStarField, createNoiseTexture } from "./space";
import type { StageApi } from "./stageController";
import type { Fit, Scene, ShapeId } from "./types";

type StageOptions = {
  reducedMotion: boolean;
  getScrollY: () => number;
  getScenes: () => Scene[];
  getScene: (id: string) => Scene | undefined;
  onReady: () => void;
  /** O canvas parou de desenhar (contexto WebGL perdido): o nome do DOM deve voltar. */
  onLost: () => void;
};

export type Stage = StageApi & { dispose(): void };

/** O que o palco está mostrando, já resolvido a partir da cena. */
type StageTarget = {
  key: string;
  /** `null`: nenhuma forma, as partículas recuam para o fundo do céu. */
  shape: ShapeId | null;
  slot: HTMLElement | null;
  fit: Fit | "screen";
  opacity: number;
  maxFrac: number;
};

const VOID: StageTarget = { key: "void", shape: null, slot: null, fit: "screen", opacity: 1, maxFrac: 0 };

const FOV = 35;
/** Onde clicar e segurar brinca com as partículas (fora de links e campos). */
const PLAY_ZONE = "[data-stage-play]";
const INTERACTIVE = "a, button, input, textarea, select, label";
const HOLD_DELAY_MS = 220;
/** A forma não encosta nas bordas do espaço reservado. */
const SLOT_PADDING = 0.84;
const MIN_SLOT = 48;
const MAX_NODES = 48;
const MAX_EDGES = 64;

function dustCount(width: number): number {
  if (width < 768) return 2600;
  const cores = navigator.hardwareConcurrency ?? 4;
  return cores <= 4 ? 4000 : 5600;
}

function starCount(width: number): number {
  return width < 768 ? 1500 : 3200;
}

/** Mistura de cor pré-multiplicada: a luz soma, o alfa compõe por cima da página. */
function additive(material: THREE.ShaderMaterial): THREE.ShaderMaterial {
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneFactor;
  material.blendSrcAlpha = THREE.OneFactor;
  material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return material;
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const reduced = options.reducedMotion;
  const viewport: Viewport = { width: window.innerWidth, height: window.innerHeight };
  const count = dustCount(viewport.width);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 9000);

  // Uniformes que todas as camadas do plano das formas compartilham.
  const shared = {
    uTime: { value: 0 },
    uParty: { value: 0 },
    uMouse: { value: new THREE.Vector2(99999, 99999) },
    uMouseForce: { value: 0 },
    uMouseRadius: { value: 140 },
    uShock: { value: new THREE.Vector4(0, 0, -10, 0) },
    uWell: { value: new THREE.Vector3(0, 0, 0) },
    uPixelRatio: { value: 1 },
    uCamDist: { value: 1000 },
    uAngle: { value: 0 },
    uTilt: { value: 0 },
  };
  const parallax = new THREE.Vector2();
  const resolution = new THREE.Vector2(1, 1);

  // --- Nebulosa -------------------------------------------------------------
  const noise = createNoiseTexture();
  const nebulaUniforms = {
    uNoise: { value: noise },
    uTime: shared.uTime,
    uScroll: { value: 0 },
    uResolution: { value: resolution },
    uParallax: { value: parallax },
    uIntensity: { value: 0.24 },
  };
  const nebulaMaterial = additive(
    new THREE.ShaderMaterial({ uniforms: nebulaUniforms, vertexShader: nebulaVertex, fragmentShader: nebulaFragment }),
  );
  // A nebulosa é coberta pelo resto: mistura normal, não soma.
  nebulaMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;
  const nebula = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nebulaMaterial);
  nebula.frustumCulled = false;
  nebula.renderOrder = 0;
  scene.add(nebula);

  // --- Campo de estrelas ------------------------------------------------------
  const starGeometry = new THREE.BufferGeometry();
  const starUniforms = {
    uTime: shared.uTime,
    uPixelRatio: shared.uPixelRatio,
    uCamDist: shared.uCamDist,
    uTravel: { value: 0 },
    uLift: { value: 0 },
    uHalfHeight: { value: 1000 },
    uParallax: { value: parallax },
    uStarSize: { value: viewport.width < 768 ? 1.7 : 1.9 },
  };
  const starMaterial = additive(
    new THREE.ShaderMaterial({ uniforms: starUniforms, vertexShader: starVertex, fragmentShader: starFragment }),
  );
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  scene.add(stars);

  function rebuildStars() {
    const field = buildStarField(
      starCount(viewport.width),
      viewport.width / viewport.height,
      shared.uCamDist.value,
      FOV,
    );
    starGeometry.setAttribute("position", new THREE.BufferAttribute(field.positions, 3));
    starGeometry.setAttribute("aRand", new THREE.BufferAttribute(field.rand, 4));
    starUniforms.uHalfHeight.value = field.halfHeight;
  }

  // --- Poeira das formas ------------------------------------------------------
  const from = new Float32Array(count * 4);
  const to = new Float32Array(count * 4);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = Math.random();

  const dustGeometry = new THREE.BufferGeometry();
  const fromAttribute = new THREE.BufferAttribute(from, 4).setUsage(THREE.DynamicDrawUsage);
  const toAttribute = new THREE.BufferAttribute(to, 4).setUsage(THREE.DynamicDrawUsage);
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  dustGeometry.setAttribute("aFrom", fromAttribute);
  dustGeometry.setAttribute("aTo", toAttribute);
  dustGeometry.setAttribute("aRand", new THREE.BufferAttribute(rand, 4));

  const dustUniforms = {
    ...shared,
    uMix: { value: 1 },
    uSwirl: { value: 0 },
    uScatter: { value: 0 },
    uScale: { value: 1 },
    uSize: { value: viewport.width < 768 ? 2.6 : 3 },
    uOpacity: { value: 1 },
    uCenter: { value: new THREE.Vector3() },
  };
  const dustMaterial = additive(
    new THREE.ShaderMaterial({ uniforms: dustUniforms, vertexShader: dustVertex, fragmentShader: dustFragment }),
  );
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  dust.renderOrder = 2;
  scene.add(dust);

  // A mesma poeira de novo, só uma parte e bem maior: uma aura em volta da forma.
  const glow = new THREE.Points(
    dustGeometry,
    additive(
      new THREE.ShaderMaterial({
        uniforms: dustUniforms,
        vertexShader: dustVertex,
        fragmentShader: glowFragment,
        defines: { GLOW: "" },
      }),
    ),
  );
  glow.frustumCulled = false;
  glow.renderOrder = 2;
  scene.add(glow);

  // --- Constelações -----------------------------------------------------------
  const constellationUniforms = {
    ...shared,
    uLineCenter: { value: new THREE.Vector3() },
    uLineScale: { value: 1 },
    uDraw: { value: 0 },
    uLineAlpha: { value: 0 },
    uResolution: { value: resolution },
    uLineWidth: { value: 1 },
    uNodeSize: { value: viewport.width < 768 ? 9 : 11 },
  };

  const lineA = new Float32Array(MAX_EDGES * 4 * 3);
  const lineB = new Float32Array(MAX_EDGES * 4 * 3);
  const lineIds = new Float32Array(MAX_EDGES * 4 * 2);
  const lineWindow = new Float32Array(MAX_EDGES * 4 * 2);
  const lineCorner = new Float32Array(MAX_EDGES * 4 * 2);
  const lineIndex: number[] = [];
  for (let edge = 0; edge < MAX_EDGES; edge++) {
    const v = edge * 4;
    lineCorner.set([0, -1, 0, 1, 1, -1, 1, 1], v * 2);
    lineIndex.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
  }
  const lineGeometry = new THREE.BufferGeometry();
  const lineAttributes = {
    aA: new THREE.BufferAttribute(lineA, 3),
    aB: new THREE.BufferAttribute(lineB, 3),
    aIds: new THREE.BufferAttribute(lineIds, 2),
    aWindow: new THREE.BufferAttribute(lineWindow, 2),
  };
  lineGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_EDGES * 4 * 3), 3));
  for (const [name, attribute] of Object.entries(lineAttributes)) lineGeometry.setAttribute(name, attribute);
  lineGeometry.setAttribute("aCorner", new THREE.BufferAttribute(lineCorner, 2));
  lineGeometry.setIndex(lineIndex);
  lineGeometry.setDrawRange(0, 0);
  const lines = new THREE.Mesh(
    lineGeometry,
    additive(new THREE.ShaderMaterial({ uniforms: constellationUniforms, vertexShader: lineVertex, fragmentShader: lineFragment })),
  );
  lines.frustumCulled = false;
  lines.renderOrder = 3;
  scene.add(lines);

  const nodePositions = new Float32Array(MAX_NODES * 3);
  const nodeIds = new Float32Array(MAX_NODES);
  const nodeOrder = new Float32Array(MAX_NODES);
  const nodeGeometry = new THREE.BufferGeometry();
  nodeGeometry.setAttribute("position", new THREE.BufferAttribute(nodePositions, 3));
  nodeGeometry.setAttribute("aId", new THREE.BufferAttribute(nodeIds, 1));
  nodeGeometry.setAttribute("aOrder", new THREE.BufferAttribute(nodeOrder, 1));
  nodeGeometry.setDrawRange(0, 0);
  const nodes = new THREE.Points(
    nodeGeometry,
    additive(new THREE.ShaderMaterial({ uniforms: constellationUniforms, vertexShader: nodeVertex, fragmentShader: nodeFragment })),
  );
  nodes.frustumCulled = false;
  nodes.renderOrder = 4;
  scene.add(nodes);

  let constellationSeed = 0;
  function loadConstellation(constellation: Constellation | null) {
    if (!constellation) {
      lineGeometry.setDrawRange(0, 0);
      nodeGeometry.setDrawRange(0, 0);
      return;
    }
    // Ids novos a cada troca: a cintilação não se repete entre formas.
    constellationSeed += 97;
    const nodeTotal = Math.min(constellation.nodes.length / 3, MAX_NODES);
    for (let i = 0; i < nodeTotal; i++) {
      nodePositions.set(constellation.nodes.subarray(i * 3, i * 3 + 3), i * 3);
      nodeIds[i] = constellationSeed + i;
      nodeOrder[i] = constellation.order[i] * 0.85;
    }
    const edges = constellation.edges.filter((edge) => edge.from < nodeTotal && edge.to < nodeTotal).slice(0, MAX_EDGES);
    edges.forEach((edge, index) => {
      const a = constellation.nodes.subarray(edge.from * 3, edge.from * 3 + 3);
      const b = constellation.nodes.subarray(edge.to * 3, edge.to * 3 + 3);
      for (let corner = 0; corner < 4; corner++) {
        const v = index * 4 + corner;
        lineA.set(a, v * 3);
        lineB.set(b, v * 3);
        lineIds.set([constellationSeed + edge.from, constellationSeed + edge.to], v * 2);
        lineWindow.set([edge.start * 0.85, constellation.span * 0.85], v * 2);
      }
    });
    for (const attribute of Object.values(lineAttributes)) attribute.needsUpdate = true;
    for (const name of ["position", "aId", "aOrder"]) nodeGeometry.getAttribute(name).needsUpdate = true;
    lineGeometry.setDrawRange(0, edges.length * 6);
    nodeGeometry.setDrawRange(0, nodeTotal);
  }

  // --- Formas e alvos ---------------------------------------------------------
  const cache = new Map<ShapeId, ShapeData | null>();
  let voidDust = buildVoid(count, viewport);
  const motion = { angle: 0, spin: 0 };
  const mouse = { x: 99999, y: 99999, targetX: 99999, targetY: 99999, force: 0, targetForce: 0 };
  const pointerParallax = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let dustTarget: StageTarget = VOID;
  let lineTarget: StageTarget = VOID;
  let scatterTarget = 0;
  let mixTween: gsap.core.Tween | null = null;
  let lineFade: gsap.core.Tween | null = null;
  let drawTween: gsap.core.Tween | null = null;
  let firstShape = true;
  let ready = false;

  function shapeData(shape: ShapeId): ShapeData | null {
    if (!cache.has(shape)) {
      cache.set(shape, buildShape(shape, count, document.querySelector<HTMLElement>("[data-stage-name]")));
    }
    return cache.get(shape) ?? null;
  }

  function slotVisible(slot: HTMLElement): boolean {
    const rect = slot.getBoundingClientRect();
    return rect.width >= MIN_SLOT && rect.height >= MIN_SLOT;
  }

  function resolve(id: string | null, top: number | null): StageTarget {
    const sceneEntry = id ? options.getScene(id) : undefined;
    if (!sceneEntry) return VOID;
    const target = sceneEntry.getTarget({ top: top ?? 0 });
    if (!target.slot || !slotVisible(target.slot)) return VOID;
    if (reduced && target.shape !== "name") return VOID;
    return {
      key: `${sceneEntry.id}:${target.shape}`,
      shape: target.shape,
      slot: target.slot,
      fit: target.fit ?? "slot",
      opacity: target.opacity ?? 1,
      maxFrac: target.maxFrac ?? 0.62,
    };
  }

  /** Centro (mundo) e escala de um alvo agora; `false` se o espaço sumiu da tela. */
  function place(target: StageTarget, center: THREE.Vector3, scale: { value: number }): boolean {
    if (target.fit === "screen" || !target.slot || !target.shape) {
      center.set(0, 0, 0);
      scale.value = 1;
      return true;
    }
    const rect = target.slot.getBoundingClientRect();
    if (target.fit === "element") {
      if (rect.width === 0) return false;
      center.set(rect.left + rect.width / 2 - viewport.width / 2, viewport.height / 2 - (rect.top + rect.height / 2), 0);
      scale.value = 1;
      return true;
    }
    const placement = placeInSlot(rect, viewport, target.maxFrac);
    if (!placement) return false;
    center.set(placement.cx - viewport.width / 2, viewport.height / 2 - placement.cy, 0);
    scale.value = placement.size * SHAPE_MOTION[target.shape].scale * SLOT_PADDING;
    return true;
  }

  function markDirty() {
    fromAttribute.needsUpdate = true;
    toAttribute.needsUpdate = true;
  }

  /** Copia para `from` onde cada partícula está agora (mesma conta do shader, sem o tremor). */
  function captureDisplayed() {
    const mixValue = dustUniforms.uMix.value;
    const swirl = dustUniforms.uSwirl.value;
    const scale = dustUniforms.uScale.value;
    const center = dustUniforms.uCenter.value;
    const cosA = Math.cos(motion.angle);
    const sinA = Math.sin(motion.angle);
    const cosT = Math.cos(shared.uTilt.value);
    const sinT = Math.sin(shared.uTilt.value);

    for (let i = 0; i < count; i++) {
      const o = i * 4;
      let t = Math.min(Math.max((mixValue - rand[o] * MORPH_SPREAD) / MORPH_WINDOW, 0), 1);
      t = t * t * (3 - 2 * t);
      if (t === 0) continue;

      const lx = to[o] * scale;
      const ly = to[o + 1] * scale;
      const lz = to[o + 2] * scale;
      const rx = cosA * lx + sinA * lz;
      const rz = -sinA * lx + cosA * lz;
      const tx = center.x + rx;
      const ty = center.y + cosT * ly - sinT * rz;
      const tz = center.z + sinT * ly + cosT * rz;
      const flight = Math.sin(t * Math.PI) * swirl;

      from[o] += (tx - from[o]) * t + (rand[o + 1] - 0.5) * SWIRL[0] * flight;
      from[o + 1] += (ty - from[o + 1]) * t + (rand[o + 2] - 0.5) * SWIRL[1] * flight;
      from[o + 2] += (tz - from[o + 2]) * t + (rand[o + 3] - 0.5) * SWIRL[2] * flight;
      from[o + 3] += (to[o + 3] - from[o + 3]) * t;
    }
  }

  function switchLines(target: StageTarget, constellation: Constellation | null, morphDuration: number) {
    lineFade?.kill();
    drawTween?.kill();
    const show = () => {
      loadConstellation(constellation);
      lineTarget = target;
      constellationUniforms.uDraw.value = 0;
      constellationUniforms.uLineAlpha.value = constellation ? target.opacity : 0;
      if (!constellation) return;
      if (reduced) {
        constellationUniforms.uDraw.value = 1;
        return;
      }
      // As linhas se desenham quando a poeira já chegou perto da forma.
      drawTween = gsap.to(constellationUniforms.uDraw, {
        value: 1,
        duration: 1.5,
        delay: morphDuration * 0.55,
        ease: "power1.inOut",
      });
    };

    if (reduced || constellationUniforms.uLineAlpha.value === 0) {
      show();
      return;
    }
    lineFade = gsap.to(constellationUniforms.uLineAlpha, {
      value: 0,
      duration: 0.25,
      ease: "power1.out",
      onComplete: show,
    });
  }

  function go(target: StageTarget) {
    const data = target.shape ? shapeData(target.shape) : null;
    const resolved = target.shape && !data ? VOID : target;
    const sameSlot = resolved.slot !== null && resolved.slot === dustTarget.slot;
    const duration = firstShape ? 2.6 : sameSlot ? 1.2 : 1.6;
    firstShape = false;
    // A cena aplicada fica visível no DOM (ajuda a depurar e a testar).
    canvas.dataset.scene = resolved.key;

    const next = data ? data.dust : voidDust;
    const shapeMotion = resolved.shape ? SHAPE_MOTION[resolved.shape] : { spin: 0, tilt: 0, scale: 1 };
    motion.spin = reduced ? 0 : shapeMotion.spin;
    gsap.killTweensOf([motion, shared.uTilt, dustUniforms.uOpacity]);

    if (reduced) {
      from.set(next);
      to.set(next);
      markDirty();
      dustTarget = resolved;
      dustUniforms.uMix.value = 1;
      dustUniforms.uSwirl.value = 0;
      dustUniforms.uOpacity.value = resolved.opacity;
      shared.uTilt.value = shapeMotion.tilt;
      motion.angle = 0;
      switchLines(resolved, data?.constellation ?? null, 0);
      return;
    }

    captureDisplayed();
    to.set(next);
    markDirty();
    dustTarget = resolved;

    mixTween?.kill();
    dustUniforms.uMix.value = 0;
    // Trocas no mesmo espaço (hover entre projetos, camadas da stack) giram menos.
    dustUniforms.uSwirl.value = sameSlot ? 0.3 : resolved.shape ? 0.8 : 0.45;
    mixTween = gsap.to(dustUniforms.uMix, { value: 1, duration, ease: "none" });

    gsap.to(shared.uTilt, { value: shapeMotion.tilt, duration, ease: "power2.inOut" });
    gsap.to(dustUniforms.uOpacity, { value: resolved.opacity, duration: duration * 0.6, ease: "power1.out" });
    if (motion.spin === 0) {
      const settled = Math.round(motion.angle / (Math.PI * 2)) * Math.PI * 2;
      gsap.to(motion, { angle: settled, duration, ease: "power2.inOut" });
    }

    switchLines(resolved, data?.constellation ?? null, duration);
  }

  const director = createDirector<StageTarget>({
    measure: () =>
      options.getScenes().map((entry) => {
        const rect = entry.element.getBoundingClientRect();
        return { id: entry.id, top: rect.top, bottom: rect.bottom };
      }),
    focusY: () => viewport.height * 0.5,
    resolve,
    keyOf: (target) => target.key,
    apply: go,
    settleMs: 140,
  });

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const widthChanged = width !== viewport.width;
    const bigHeightChange = Math.abs(height - viewport.height) > 160;
    viewport.width = width;
    viewport.height = height;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(resolution);
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.updateProjectionMatrix();

    shared.uCamDist.value = camera.position.z;
    shared.uPixelRatio.value = pixelRatio;
    shared.uMouseRadius.value = Math.max(110, Math.min(width, height) * 0.16);
    constellationUniforms.uLineWidth.value = 0.75 * pixelRatio;

    // A barra de endereço do celular muda só a altura: não vale refazer nada.
    if (!widthChanged && !bigHeightChange && starGeometry.getAttribute("position")) return;
    rebuildStars();
    voidDust = buildVoid(count, viewport);

    // O nome é medido no DOM: muda com a largura. As outras formas são locais.
    if (cache.has("name")) {
      cache.delete("name");
      const name = dustTarget.shape === "name" ? shapeData("name") : null;
      if (name) {
        mixTween?.kill();
        from.set(name.dust);
        to.set(name.dust);
        dustUniforms.uMix.value = 1;
        markDirty();
      }
    }
    // Um espaço reservado pode ter aparecido ou sumido com o novo layout.
    director.refresh();
  }

  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  };

  const onPointerMove = (event: PointerEvent) => {
    mouse.targetX = event.clientX - viewport.width / 2;
    mouse.targetY = viewport.height / 2 - event.clientY;
    if (mouse.force < 0.01) {
      mouse.x = mouse.targetX;
      mouse.y = mouse.targetY;
    }
    mouse.targetForce = 1;
    if (event.pointerType === "mouse") {
      pointerParallax.targetX = (event.clientX / viewport.width) * 2 - 1;
      pointerParallax.targetY = 1 - (event.clientY / viewport.height) * 2;
    }
  };
  const onPointerOut = (event: PointerEvent) => {
    if (event.pointerType === "touch" || !event.relatedTarget) mouse.targetForce = 0;
  };

  // Clique rápido: onda de choque. Segurar: buraco negro; soltar: explosão.
  const hold = { pointerId: -1, timer: 0, active: false };
  const well = shared.uWell.value;

  function shockwave(clientX: number, clientY: number, strength = 1) {
    if (reduced) return;
    shared.uShock.value.set(
      clientX - viewport.width / 2,
      viewport.height / 2 - clientY,
      shared.uTime.value,
      strength,
    );
  }

  function endHold(event: PointerEvent, burst: boolean) {
    if (event.pointerId !== hold.pointerId) return;
    window.clearTimeout(hold.timer);
    hold.pointerId = -1;
    if (!hold.active) {
      if (burst) shockwave(event.clientX, event.clientY);
      return;
    }
    hold.active = false;
    const charge = well.z;
    gsap.to(well, { z: 0, duration: burst ? 0.18 : 0.6, ease: "power2.out", overwrite: true });
    if (burst) shockwave(event.clientX, event.clientY, 1 + charge * 1.6);
  }

  const onPointerDown = (event: PointerEvent) => {
    if (reduced || !event.isPrimary || event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(PLAY_ZONE) || target.closest(INTERACTIVE)) return;
    if (event.pointerType === "mouse") event.preventDefault();
    onPointerMove(event);
    mouse.x = mouse.targetX;
    mouse.y = mouse.targetY;
    hold.pointerId = event.pointerId;
    hold.active = false;
    window.clearTimeout(hold.timer);
    hold.timer = window.setTimeout(() => {
      hold.active = true;
      gsap.to(well, { z: 1, duration: 1.6, ease: "power2.in", overwrite: true });
    }, HOLD_DELAY_MS);
  };
  const onPointerUp = (event: PointerEvent) => endHold(event, true);
  const onPointerCancel = (event: PointerEvent) => endHold(event, false);

  const onJump = (event: Event) => {
    const { detail } = event as CustomEvent<{ top: number }>;
    if (typeof detail?.top === "number") director.jump(detail.top, performance.now());
  };

  const dustScale = { value: 1 };
  const lineScale = { value: 1 };
  const timer = new THREE.Timer();

  function frame(timestamp?: number) {
    timer.update(timestamp);
    const delta = Math.min(timer.getDelta(), 0.05);
    const scrollY = options.getScrollY();
    if (!reduced) shared.uTime.value += delta;

    director.evaluate(performance.now());

    motion.angle += motion.spin * delta * (1 + shared.uParty.value * 5);
    shared.uAngle.value = motion.angle;

    // As formas acompanham o espaço reservado a cada quadro, junto com o conteúdo.
    if (place(dustTarget, dustUniforms.uCenter.value, dustScale)) dustUniforms.uScale.value = dustScale.value;
    if (place(lineTarget, constellationUniforms.uLineCenter.value, lineScale)) {
      constellationUniforms.uLineScale.value = lineScale.value;
    }

    mouse.x += (mouse.targetX - mouse.x) * 0.14;
    mouse.y += (mouse.targetY - mouse.y) * 0.14;
    mouse.force += (mouse.targetForce - mouse.force) * 0.06;
    shared.uMouse.value.set(mouse.x, mouse.y);
    well.x = mouse.x;
    well.y = mouse.y;
    shared.uMouseForce.value = reduced ? 0 : mouse.force;

    if (!reduced) {
      pointerParallax.x += (pointerParallax.targetX - pointerParallax.x) * 0.04;
      pointerParallax.y += (pointerParallax.targetY - pointerParallax.y) * 0.04;
      parallax.set(pointerParallax.x, pointerParallax.y);
      starUniforms.uTravel.value = scrollY * 0.32;
      starUniforms.uLift.value = scrollY;
      nebulaUniforms.uScroll.value = scrollY;
    }

    const scatter = dustTarget.shape === "name" ? scatterTarget : 0;
    dustUniforms.uScatter.value += (scatter - dustUniforms.uScatter.value) * 0.12;

    renderer.render(scene, camera);

    if (!ready) {
      ready = true;
      options.onReady();
    }
  }

  let contextLost = false;

  const onVisibility = () => {
    if (contextLost) return;
    renderer.setAnimationLoop(document.hidden ? null : frame);
    if (!document.hidden) timer.reset();
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    ready = false;
    renderer.setAnimationLoop(null);
    options.onLost();
  };

  // O three.js recria os buffers sozinho; basta voltar a desenhar (e o onReady esconde o nome do DOM).
  const onContextRestored = () => {
    contextLost = false;
    timer.reset();
    renderer.setAnimationLoop(document.hidden ? null : frame);
  };

  // Ponto de partida: as partículas no fundo do céu, apagadas; o nome se forma vindo de lá.
  resize();
  from.set(voidDust);
  to.set(voidDust);
  markDirty();

  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener(SECTION_JUMP_EVENT, onJump);
  document.addEventListener("pointerout", onPointerOut);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  renderer.setAnimationLoop(frame);

  return {
    invalidate(id: string) {
      director.invalidate(id);
    },
    jump(targetTop: number) {
      director.jump(targetTop, performance.now());
    },
    setScatter(value: number) {
      scatterTarget = Math.min(Math.max(value, 0), 1);
    },
    shockwave,
    party(on: boolean) {
      if (reduced) return;
      gsap.to(shared.uParty, { value: on ? 1 : 0, duration: on ? 0.6 : 1.4, ease: "power2.inOut" });
    },
    dispose() {
      renderer.setAnimationLoop(null);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(hold.timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener(SECTION_JUMP_EVENT, onJump);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      mixTween?.kill();
      lineFade?.kill();
      drawTween?.kill();
      gsap.killTweensOf([
        motion,
        shared.uTilt,
        shared.uParty,
        dustUniforms.uOpacity,
        constellationUniforms.uLineAlpha,
        constellationUniforms.uDraw,
        well,
      ]);
      for (const object of [nebula, stars, dust, lines, nodes]) object.geometry.dispose();
      for (const object of [nebula, stars, dust, glow, lines, nodes]) (object.material as THREE.Material).dispose();
      noise.dispose();
      renderer.dispose();
    },
  };
}
