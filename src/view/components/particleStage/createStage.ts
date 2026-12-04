import * as THREE from "three";
import { gsap } from "@/lib/gsap";
import {
  SHAPE_MOTION,
  anchorPlacement,
  buildScatter,
  buildShape,
  type ShapeBuildContext,
  type Viewport,
} from "./shapes";
import {
  MORPH_SPREAD,
  MORPH_WINDOW,
  SWIRL,
  fragmentShader,
  vertexShader,
} from "./shaders";
import type { StageApi } from "./stageController";
import type { StageTarget } from "./types";

type StageOptions = {
  reducedMotion: boolean;
  getScrollY: () => number;
  getNameElement: () => HTMLElement | null;
  onReady: () => void;
  /** O canvas parou de desenhar (contexto WebGL perdido): o nome do DOM deve voltar. */
  onLost: () => void;
};

export type Stage = StageApi & { dispose(): void };

const FOV = 35;
/** Onde clicar e segurar brinca com as partículas (fora de links e campos). */
const PLAY_ZONE = "[data-stage-play]";
const INTERACTIVE = "a, button, input, textarea, select, label";
const HOLD_DELAY_MS = 220;
const PAPER = "#EDEAE3";
const SIGNAL = "#FF5A1F";

function particleCount(width: number): number {
  if (width < 768) return 9000;
  const cores = navigator.hardwareConcurrency ?? 4;
  return cores <= 4 ? 15000 : 24000;
}

function keyOf(target: StageTarget): string {
  return `${target.shape}:${target.anchor}`;
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const reduced = options.reducedMotion;
  const viewport: Viewport = { width: window.innerWidth, height: window.innerHeight };
  const count = particleCount(viewport.width);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 8000);

  const from = new Float32Array(count * 3);
  const to = new Float32Array(count * 3);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = Math.random();

  const geometry = new THREE.BufferGeometry();
  const fromAttribute = new THREE.BufferAttribute(from, 3).setUsage(THREE.DynamicDrawUsage);
  const toAttribute = new THREE.BufferAttribute(to, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("aFrom", fromAttribute);
  geometry.setAttribute("aTo", toAttribute);
  geometry.setAttribute("aRand", new THREE.BufferAttribute(rand, 4));

  const uniforms = {
    uTime: { value: 0 },
    uMix: { value: 1 },
    uSwirl: { value: 0 },
    uScatter: { value: 0 },
    uAngle: { value: 0 },
    uTilt: { value: 0 },
    uParty: { value: 0 },
    uScrollY: { value: 0 },
    uSize: { value: viewport.width < 768 ? 2.1 : 2.3 },
    uPixelRatio: { value: 1 },
    uCamDist: { value: 1000 },
    uOpacity: { value: 1 },
    uCenter: { value: new THREE.Vector3() },
    uMouse: { value: new THREE.Vector2(99999, 99999) },
    uMouseForce: { value: 0 },
    uMouseRadius: { value: 140 },
    uShock: { value: new THREE.Vector4(0, 0, -10, 0) },
    uWell: { value: new THREE.Vector3(0, 0, 0) },
    uColor: { value: new THREE.Color(PAPER) },
    uAccent: { value: new THREE.Color(SIGNAL) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const cache = new Map<string, Float32Array>();
  const motion = { angle: 0, spin: 0, follow: 0 };
  const mouse = { x: 99999, y: 99999, targetX: 99999, targetY: 99999, force: 0, targetForce: 0 };
  let current: StageTarget | null = null;
  let scatterTarget = 0;
  let mixTween: gsap.core.Tween | null = null;
  let ready = false;

  const buildContext = (): ShapeBuildContext => ({
    count,
    viewport,
    scrollY: options.getScrollY(),
    nameElement: options.getNameElement(),
  });

  function shapeFor(target: StageTarget): Float32Array {
    const key = keyOf(target);
    let positions = cache.get(key);
    if (!positions) {
      positions = buildShape(target.shape, target.anchor, buildContext());
      cache.set(key, positions);
    }
    return positions;
  }

  function markDirty() {
    fromAttribute.needsUpdate = true;
    toAttribute.needsUpdate = true;
  }

  /** Copia para `from` onde cada partícula está agora (mesma conta do shader). */
  function captureDisplayed() {
    const mixValue = uniforms.uMix.value;
    const swirl = uniforms.uSwirl.value;
    for (let i = 0; i < count; i++) {
      const delay = rand[i * 4] * MORPH_SPREAD;
      let t = Math.min(Math.max((mixValue - delay) / MORPH_WINDOW, 0), 1);
      t = t * t * (3 - 2 * t);
      const flight = Math.sin(t * Math.PI) * swirl;
      for (let k = 0; k < 3; k++) {
        const index = i * 3 + k;
        from[index] =
          from[index] + (to[index] - from[index]) * t + (rand[i * 4 + 1 + k] - 0.5) * SWIRL[k] * flight;
      }
    }
  }

  /** No celular as formas ficam atrás do texto: bem mais apagadas. */
  function opacityFor(target: StageTarget): number {
    if (reduced && target.shape !== "name") return 0;
    const narrow = viewport.width < 1024 && target.anchor !== "hero";
    return (target.opacity ?? 1) * (narrow ? 0.25 : 1);
  }

  function applyMotion(target: StageTarget, duration: number) {
    const shapeMotion = SHAPE_MOTION[target.shape];
    const { cx, cy } = anchorPlacement(target.anchor, viewport);
    const opacity = opacityFor(target);

    gsap.killTweensOf(motion);
    gsap.killTweensOf(uniforms.uTilt);
    gsap.killTweensOf(uniforms.uOpacity);
    gsap.killTweensOf(uniforms.uCenter.value);

    motion.spin = reduced ? 0 : shapeMotion.spin;

    if (duration === 0) {
      uniforms.uCenter.value.set(cx, cy, 0);
      uniforms.uTilt.value = shapeMotion.tilt;
      uniforms.uOpacity.value = opacity;
      motion.follow = shapeMotion.follow ? 1 : 0;
      if (motion.spin === 0) motion.angle = 0;
      return;
    }

    gsap.to(uniforms.uCenter.value, { x: cx, y: cy, duration: duration * 0.8, ease: "power2.inOut" });
    gsap.to(uniforms.uTilt, { value: shapeMotion.tilt, duration, ease: "power2.inOut" });
    gsap.to(uniforms.uOpacity, { value: opacity, duration: duration * 0.6, ease: "power1.out" });
    gsap.to(motion, { follow: shapeMotion.follow ? 1 : 0, duration: duration * 0.9, ease: "power2.inOut" });
    if (motion.spin === 0) {
      const settled = Math.round(motion.angle / (Math.PI * 2)) * Math.PI * 2;
      gsap.to(motion, { angle: settled, duration, ease: "power2.inOut" });
    }
  }

  function go(target: StageTarget, duration = 1.6) {
    const sameShape = current !== null && keyOf(current) === keyOf(target);
    const sameAnchor = current?.anchor === target.anchor;
    current = target;

    if (sameShape) {
      gsap.to(uniforms.uOpacity, { value: opacityFor(target), duration: 0.6 });
      return;
    }

    const next = shapeFor(target);

    if (reduced) {
      from.set(next);
      to.set(next);
      uniforms.uMix.value = 1;
      uniforms.uSwirl.value = 0;
      markDirty();
      applyMotion(target, 0);
      return;
    }

    captureDisplayed();
    to.set(next);
    markDirty();

    mixTween?.kill();
    uniforms.uMix.value = 0;
    // Trocas na mesma âncora (hover entre projetos) giram menos que mudanças de seção.
    uniforms.uSwirl.value = sameAnchor ? 0.35 : 0.85;
    mixTween = gsap.to(uniforms.uMix, { value: 1, duration, ease: "none" });
    applyMotion(target, duration);
  }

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
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.updateProjectionMatrix();

    uniforms.uCamDist.value = camera.position.z;
    uniforms.uPixelRatio.value = pixelRatio;
    uniforms.uMouseRadius.value = Math.max(110, Math.min(width, height) * 0.16);

    // A barra de endereço do celular muda só a altura: não vale refazer as formas.
    if ((widthChanged || bigHeightChange) && current) {
      cache.clear();
      const next = shapeFor(current);
      mixTween?.kill();
      from.set(next);
      to.set(next);
      uniforms.uMix.value = 1;
      markDirty();
      applyMotion(current, 0);
    }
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
  };
  const onPointerOut = (event: PointerEvent) => {
    if (event.pointerType === "touch" || !event.relatedTarget) mouse.targetForce = 0;
  };

  // Clique rápido: onda de choque. Segurar: buraco negro; soltar: explosão.
  const hold = { pointerId: -1, timer: 0, active: false };
  const well = uniforms.uWell.value;

  function shockwave(clientX: number, clientY: number, strength = 1) {
    if (reduced) return;
    uniforms.uShock.value.set(
      clientX - viewport.width / 2,
      viewport.height / 2 - clientY,
      uniforms.uTime.value,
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

  const timer = new THREE.Timer();
  function frame(timestamp?: number) {
    timer.update(timestamp);
    const delta = Math.min(timer.getDelta(), 0.05);
    if (!reduced) uniforms.uTime.value += delta;

    motion.angle += motion.spin * delta * (1 + uniforms.uParty.value * 5);
    uniforms.uAngle.value = motion.angle;
    uniforms.uScrollY.value = options.getScrollY() * motion.follow;

    mouse.x += (mouse.targetX - mouse.x) * 0.14;
    mouse.y += (mouse.targetY - mouse.y) * 0.14;
    mouse.force += (mouse.targetForce - mouse.force) * 0.06;
    uniforms.uMouse.value.set(mouse.x, mouse.y);
    well.x = mouse.x;
    well.y = mouse.y;
    uniforms.uMouseForce.value = reduced ? 0 : mouse.force;

    const scatter = scatterTarget * motion.follow;
    uniforms.uScatter.value += (scatter - uniforms.uScatter.value) * 0.12;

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

  // Ponto de partida: uma nuvem solta, de onde o nome se forma na entrada.
  resize();
  const scatter = reduced ? null : buildScatter(count, viewport);
  if (scatter) {
    from.set(scatter);
    to.set(scatter);
    markDirty();
  }

  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  document.addEventListener("pointerout", onPointerOut);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  renderer.setAnimationLoop(frame);

  return {
    go,
    setScatter(value: number) {
      scatterTarget = Math.min(Math.max(value, 0), 1);
    },
    shockwave,
    party(on: boolean) {
      if (reduced) return;
      gsap.to(uniforms.uParty, { value: on ? 1 : 0, duration: on ? 0.6 : 1.4, ease: "power2.inOut" });
    },
    dispose() {
      renderer.setAnimationLoop(null);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.clearTimeout(hold.timer);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      mixTween?.kill();
      gsap.killTweensOf([motion, uniforms.uTilt, uniforms.uOpacity, uniforms.uParty, uniforms.uCenter.value, well]);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
