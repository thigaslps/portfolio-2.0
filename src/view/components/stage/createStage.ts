import * as THREE from "three";
import { gsap } from "@/lib/gsap";
import { createCelestial } from "./celestial";
import { crunchScale, unscaleRect } from "./crunch";
import { placeInSlot, type Placement, type SlotRect } from "./placement";
import { EXPOSURE_DELAY, EXPOSURE_SECONDS, HOLD_DELAY_MS, IDLE_SECONDS, INTERACTIVE, PLAY_ZONE } from "./interaction";
import { createGlints } from "./glints";
import type { PageLight } from "./light";
import { createNameLayer } from "./name";
import { createBackdrop } from "./backdrop";
import { createPost } from "./post";
import { createPrints } from "./prints";
import { slotPresence, slotTransit } from "./presence";
import { createSky } from "./sky";
import { createStream } from "./stream";
import { createTilt, readTilt } from "./tilt";
import { damp, glassBackdrop, type Station, type StationContext, type StationFrame } from "./stations/common";
import { STATION_TINTS, createStation } from "./stations";
import type { StageApi, StageEffect } from "./stageController";
import type { NameTarget, Scene, SceneTarget, StationId } from "./types";

type StageOptions = {
  reducedMotion: boolean;
  /** Cair de qualidade sozinho quando o quadro demora (sem isso, a qualidade só muda com a tela). */
  adaptive: boolean;
  getScrollY: () => number;
  getScenes: () => Scene[];
  getPrints: () => HTMLElement[];
  /** Bordas que a luz dos objetos acende (`<Glint />`). */
  getGlints: () => HTMLElement[];
  /** O nome do hero, que cai no buraco negro desenhado pelo palco. */
  getName: () => NameTarget | null;
  /** Abertura da página (0 a 1), compartilhada com o hero. */
  intro: { value: number };
  /** Big Crunch do "Voltar ao topo" (0 a 1) e o clarão do renascimento. */
  crunch: { value: number; bang: number };
  onReady: () => void;
  /** O canvas parou de desenhar (contexto WebGL perdido). */
  onLost: () => void;
  /** Um efeito aconteceu (o som acompanha). */
  onEffect: (effect: StageEffect) => void;
};

export type Stage = StageApi & { dispose(): void };

const FOV = 35;
const MIN_SLOT = 48;
/** Um objeto é montado quando o espaço dele chega a esta distância da tela (em telas). */
const PRELOAD_SCREENS = 1.5;
/** No Big Crunch, abaixo desta escala a página é quase um ponto: o palco para de medir. */
const FREEZE_SCALE = 0.05;

type Quality = { tier: number; maxPixelRatio: number; bloom: boolean; samples: number; stars: number; grains: number };

function pickQuality(width: number, forced: string | null): Quality {
  const cores = navigator.hardwareConcurrency ?? 4;
  const small = width < 768 || window.matchMedia("(pointer: coarse)").matches;
  let tier = small || cores <= 4 ? 1 : 0;
  if (forced === "high") tier = 0;
  if (forced === "low") tier = 2;
  return qualityFor(tier, width);
}

function qualityFor(tier: number, width: number): Quality {
  return {
    tier,
    maxPixelRatio: [1.75, 1.5, 1][tier],
    bloom: tier < 2,
    samples: tier < 2 ? 4 : 0,
    stars: (width < 768 ? [1600, 1600, 900] : [3000, 2200, 1400])[tier],
    /** Grãos da matéria que viaja entre as seções. */
    grains: (width < 768 ? [2400, 2400, 1200] : [5000, 3500, 1600])[tier],
  };
}

type Live = {
  scene: Scene;
  stationId: StationId;
  station: Station | null;
  presence: number;
  placement: Placement | null;
  /** Último espaço medido (sem a escala do Big Crunch). */
  rect: SlotRect | null;
};

/** Luz de quem não define a sua: do centro, com a cor do objeto, crescendo com a presença. */
const DEFAULT_LIGHT = { x: 0, y: 0, span: 0, power: 0.6, reach: 0.8, wave: -1 };

/** Cor de cada objeto no formato do CSS `rgb(r g b)`. */
const CSS_TINTS = Object.fromEntries(
  Object.entries(STATION_TINTS).map(([id, color]) => [
    id,
    [color.r, color.g, color.b].map((channel) => Math.round(Math.min(channel, 1) * 255)).join(" "),
  ]),
) as Record<StationId, string>;

/** Cena com espaço medido neste quadro, na ordem da página. */
type Measured = { id: string; live: Live; top: number; bottom: number; goal: number };

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  // Tudo é escrito direto em sRGB, como o CSS: o three não converte cor nenhuma.
  THREE.ColorManagement.enabled = false;
  renderer.setClearColor(new THREE.Color(0.043, 0.043, 0.039), 1);

  const reduced = options.reducedMotion;
  // Largura sem a barra de rolagem: é a do canvas (`fixed inset-0`) e a que o
  // getBoundingClientRect usa. Com innerWidth tudo saía esticado alguns px.
  const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
  const forcedQuality = new URLSearchParams(window.location.search).get("stage-quality");
  let quality = pickQuality(viewport.width, forcedQuality);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 12000);
  const sky = createSky(reduced);
  for (const object of sky.objects) scene.add(object);
  let post = createPost(renderer, scene, camera, quality.samples);
  post.setBloom(quality.bloom);
  // O céu atrás do vidro, para ele refratar (só na qualidade alta).
  const backdrop = createBackdrop(renderer);
  glassBackdrop.uBackdrop.value = backdrop.texture;
  const bufferSize = new THREE.Vector2();
  // Matéria que viaja entre as seções (parada não tem o que mostrar: fica de fora).
  let stream = reduced ? null : createStream(quality.grains);
  if (stream) scene.add(stream.object);
  // Prints em WebGL com o ScrollSmoother ligado (também no toque, com `smoothTouch`): a página
  // anda no quadro do palco. Com movimento reduzido não há smoother, e fica a imagem do DOM.
  const prints = reduced ? null : createPrints(renderer, camera);
  // O nome caindo no buraco negro (parado, o do DOM basta).
  const nameLayer = reduced ? null : createNameLayer(renderer, camera);
  // A luz dos objetos nas bordas da página (botões e molduras perto deles).
  const glints = createGlints();
  const lights: PageLight[] = [];
  const pointerClient = { x: -1, y: -1 };
  let hovered: Element | null = null;

  const rootStyle = getComputedStyle(document.documentElement);
  const context: StationContext = {
    reduced,
    tier: quality.tier,
    noise: sky.noise,
    lineResolution: new THREE.Vector2(viewport.width, viewport.height),
    pixelRatio: { value: 1 },
    fonts: {
      sans: rootStyle.getPropertyValue("--font-geist").trim() || "sans-serif",
      mono: rootStyle.getPropertyValue("--font-geist-mono").trim() || "monospace",
      serif: rootStyle.getPropertyValue("--font-instrument").trim() || "serif",
    },
    intro: options.intro,
  };

  const lives = new Map<string, Live>();
  const pointer = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();
  const lens = { x: 0, y: 0, radius: 0, strength: 0, shadow: 0 };
  const party = { value: 0 };
  const warp = { value: 0, direction: 1 };
  const hold = { pointerId: -1, timer: 0, active: false, sceneId: "", charge: { value: 0 }, x: 0, y: 0, start: 0 };
  // No toque, a inclinação do aparelho faz o papel do ponteiro.
  const tilt = !reduced && window.matchMedia("(hover: none) and (pointer: coarse)").matches ? createTilt() : null;
  let time = reduced ? 2.4 : 0;
  let lastScrollY = options.getScrollY();
  let velocity = 0;
  let ready = false;
  let dirty = true;
  // A última vez (tempo do palco) que a pessoa mexeu: parada, aparecem as constelações.
  let lastInput = 0;
  const figures = { value: 0 };
  const exposure = { value: 0 };

  // O céu real ao fundo, atrás dos objetos.
  const celestial = createCelestial({
    reduced,
    tier: quality.tier,
    pixelRatio: context.pixelRatio,
    font: context.fonts.mono,
    onLoad: () => {
      dirty = true;
    },
  });
  scene.add(celestial.object);

  function resize() {
    viewport.width = document.documentElement.clientWidth;
    viewport.height = window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(viewport.width, viewport.height, false);
    post.setSize(viewport.width, viewport.height, pixelRatio);
    renderer.getDrawingBufferSize(bufferSize);
    backdrop.setSize(bufferSize.x, bufferSize.y);
    glassBackdrop.uBuffer.value.copy(bufferSize);
    camera.aspect = viewport.width / viewport.height;
    // 1 unidade do mundo = 1 px da tela no plano z = 0.
    camera.position.z = viewport.height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.far = camera.position.z + 6000;
    camera.updateProjectionMatrix();
    context.lineResolution.set(viewport.width, viewport.height);
    context.pixelRatio.value = pixelRatio;
    sky.resize(viewport.width, viewport.height, camera.position.z, FOV, quality.stars);
    celestial.resize(viewport.width, viewport.height);
    dirty = true;
  }

  function setTier(tier: number) {
    quality = qualityFor(tier, viewport.width);
    context.tier = tier;
    post.dispose();
    post = createPost(renderer, scene, camera, quality.samples);
    post.setBloom(quality.bloom);
    celestial.setTier(tier);
    if (stream) {
      scene.remove(stream.object);
      stream.dispose();
      stream = createStream(quality.grains);
      scene.add(stream.object);
    }
    resize();
  }

  function liveFor(entry: Scene, target: SceneTarget): Live {
    let live = lives.get(entry.id);
    if (live && live.scene !== entry) live.scene = entry;
    if (live && live.stationId !== target.station) {
      dropStation(live);
      live.stationId = target.station;
    }
    if (!live) {
      live = { scene: entry, stationId: target.station, station: null, presence: 0, placement: null, rect: null };
      lives.set(entry.id, live);
    }
    return live;
  }

  function dropStation(live: Live) {
    if (!live.station) return;
    scene.remove(live.station.object);
    live.station.dispose();
    live.station = null;
  }

  const pace = { frames: 0, total: 0, slow: 0, mounted: false };

  function mountStation(live: Live) {
    pace.mounted = true;
    const station = createStation(live.stationId, context);
    if (!station) return;
    live.station = station;
    scene.add(station.object);
    // Com vidro, o céu atrás dele é desenhado à parte (na qualidade alta).
    let glass = false;
    station.object.traverse((child) => {
      const material = (child as Partial<THREE.Mesh>).material;
      if (material && !Array.isArray(material) && material.userData.glass) glass = true;
    });
    station.object.userData.glass = glass;
    // Compila os shaders agora, longe da tela, para a entrada não engasgar.
    renderer.compile(station.object, camera);
    station.object.visible = false;
  }

  const frameState: StationFrame = {
    time: 0,
    delta: 0,
    presence: 0,
    progress: 0,
    param: 0,
    size: 1,
    pointer,
    hold: 0,
    party: 0,
  };

  /**
   * O espaço de uma cena na tela. No Big Crunch a página encolhe com `transform`: a
   * escala sai da medida (o pós-processamento encolhe o palco junto) e, quase num
   * ponto, vale a última medida.
   */
  function measureSlot(live: Live, slot: HTMLElement | null, scale: number): SlotRect | null {
    if (scale < FREEZE_SCALE) return live.rect;
    const rect = slot?.getBoundingClientRect() ?? null;
    live.rect = rect && scale < 1 ? unscaleRect(rect, viewport, scale) : rect;
    return live.rect;
  }

  function updateStations(delta: number) {
    const present = new Set<string>();
    const crunching = options.crunch.value > 0;
    const scale = crunchScale(options.crunch.value);
    lens.strength = 0;
    lens.shadow = 0;
    lights.length = 0;
    const visibleIds: string[] = [];
    const measured: Measured[] = [];

    for (const entry of options.getScenes()) {
      present.add(entry.id);
      const target = entry.getTarget();
      const live = liveFor(entry, target);
      const rect = measureSlot(live, target.slot, scale);
      const usable = rect && rect.right - rect.left >= MIN_SLOT && rect.bottom - rect.top >= MIN_SLOT;
      const near =
        usable && rect.top < viewport.height * (1 + PRELOAD_SCREENS) && rect.bottom > -viewport.height * PRELOAD_SCREENS;

      if (near && !live.station) mountStation(live);
      const view = usable ? slotPresence(rect, viewport.height) : { presence: 0, progress: 0 };
      if (usable) live.placement = placeInSlot(rect, viewport, target.maxFrac ?? 0.72, target.footprint);
      const goal = usable && live.placement ? view.presence : 0;
      if (usable && live.placement) measured.push({ id: entry.id, live, top: rect.top, bottom: rect.bottom, goal });
      // No Big Crunch a página pula para o topo no escuro: a presença vai direto.
      live.presence = reduced || crunching ? goal : damp(live.presence, goal, 5, delta);

      const station = live.station;
      if (!station) continue;
      const visible = live.presence > 0.003 && live.placement !== null;
      station.object.visible = visible;
      if (!visible || !live.placement) continue;

      const { cx, cy, size } = live.placement;
      station.object.position.set(cx - viewport.width / 2, viewport.height / 2 - cy, 0);
      station.object.scale.setScalar(size);

      frameState.presence = live.presence;
      frameState.progress = view.progress;
      frameState.param = target.param ?? 0;
      frameState.size = size;
      frameState.hold = hold.active && hold.sceneId === entry.id ? hold.charge.value : 0;
      station.update(frameState);
      visibleIds.push(entry.id);

      const light = station.light ?? { ...DEFAULT_LIGHT, power: DEFAULT_LIGHT.power * live.presence };
      if (light.power > 0.001 && !crunching) {
        lights.push({
          x: cx + light.x * size,
          y: cy - light.y * size,
          span: light.span * size,
          power: light.power,
          reach: light.reach * size,
          front: light.wave * size,
          width: size * 0.22,
          color: CSS_TINTS[live.stationId],
        });
      }

      if (station.lens && station.lens.strength > lens.strength) {
        lens.x = cx;
        lens.y = cy;
        lens.radius = station.lens.radius * size;
        lens.strength = station.lens.strength;
        lens.shadow = (station.lens.shadow ?? 0) * size;
      }
    }

    if (crunching) stream?.update(null);
    else updateStream(measured);

    // Seções que saíram da página (troca de layout) levam o objeto junto.
    for (const [id, live] of lives) {
      if (present.has(id)) continue;
      dropStation(live);
      lives.delete(id);
    }

    // Quais objetos estão na tela fica no DOM (ajuda a depurar e a testar).
    const list = visibleIds.join(" ");
    if (canvas.dataset.stations !== list) canvas.dataset.stations = list;
  }

  /**
   * Entre dois objetos seguidos, a matéria atravessa enquanto o de cima some e o de
   * baixo se monta. Vale o par em travessia; sem ele, o que ainda está pousando
   * (a presença anda atrás da posição) ou se desfazendo de volta.
   */
  let streamPair = "";

  function updateStream(measured: Measured[]) {
    if (!stream) return;
    measured.sort((a, b) => a.top - b.top);
    let best: { from: Measured; to: Measured; value: number; span: number } | null = null;
    let rank = 0;
    for (let i = 0; i + 1 < measured.length; i++) {
      const from = measured[i];
      const to = measured[i + 1];
      const transit = slotTransit(from, to, viewport.height);
      if (!transit) continue;
      const moving = transit.value > 0 && transit.value < 1;
      // A presença anda atrás da posição: a travessia de agora há pouco continua até o
      // de baixo terminar de pousar (ou o de cima se refazer, rolando de volta).
      const settling =
        `${from.id}>${to.id}` === streamPair &&
        ((transit.value >= 1 && to.goal > 0.99 && to.live.presence < 0.99) ||
          (transit.value <= 0 && from.goal > 0.99 && from.live.presence < 0.99));
      const score = moving ? 2 : settling ? 1 : 0;
      if (score > rank) {
        rank = score;
        best = { from, to, value: transit.value, span: transit.span };
      }
    }
    streamPair = best ? `${best.from.id}>${best.to.id}` : "";
    // O par em travessia fica no DOM (ajuda a depurar e a testar).
    const label = best ? `${streamPair}:${best.value.toFixed(2)}` : "";
    if (canvas.dataset.stream !== label) canvas.dataset.stream = label;
    if (!best || !best.from.live.placement || !best.to.live.placement) {
      stream.update(null);
      return;
    }
    // O objeto de destino pode estar longe ainda: monta já para saber a forma dele.
    if (!best.from.live.station) mountStation(best.from.live);
    if (!best.to.live.station) mountStation(best.to.live);
    const fromStation = best.from.live.station;
    const toStation = best.to.live.station;
    if (!fromStation || !toStation) {
      stream.update(null);
      return;
    }
    stream.update({
      from: {
        key: best.from.id,
        stationId: best.from.live.stationId,
        station: fromStation,
        placement: best.from.live.placement,
        presence: best.from.live.presence,
      },
      to: {
        key: best.to.id,
        stationId: best.to.live.stationId,
        station: toStation,
        placement: best.to.live.placement,
        presence: best.to.live.presence,
      },
      transit: best.value,
      span: best.span,
      time,
      velocity,
      viewport,
    });
  }

  /**
   * Qualidade automática: mede a média de 90 quadros o tempo todo e desce um degrau
   * só depois de duas janelas lentas seguidas (~3 s). Janela em que um objeto foi
   * montado não conta: compilar shader dá pico e não diz nada sobre a máquina.
   */
  function watchPace(delta: number) {
    if (forcedQuality || reduced || !options.adaptive || quality.tier >= 2) return;
    pace.frames += 1;
    if (pace.frames < 20) return;
    pace.total += delta;
    if (pace.frames < 110) return;
    const average = pace.total / 90;
    const skip = pace.mounted;
    pace.frames = 0;
    pace.total = 0;
    pace.mounted = false;
    if (skip) return;
    pace.slow = average > 1 / 38 ? pace.slow + 1 : 0;
    if (pace.slow < 2) return;
    pace.slow = 0;
    setTier(quality.tier + 1);
  }

  const timer = new THREE.Timer();

  function frame() {
    timer.update();
    const delta = Math.min(timer.getDelta(), 0.05);
    const scrollY = options.getScrollY();
    if (reduced) {
      // Movimento reduzido: só redesenha quando a página mexe.
      if (!dirty && scrollY === lastScrollY) return;
    } else {
      time += delta;
      // A longa exposição é enfeite de quem está parado: a janela dela não derruba a qualidade.
      if (exposure.value > 0) pace.mounted = true;
      watchPace(delta);
    }

    const rawVelocity = delta > 0 ? (scrollY - lastScrollY) / delta : 0;
    // O pulo do Big Crunch não é rolagem: sem rastro de estrela nem aberração.
    velocity = reduced || options.crunch.value > 0 ? 0 : damp(velocity, rawVelocity, 10, delta);
    if (scrollY !== lastScrollY) lastInput = time;
    lastScrollY = scrollY;
    // Só no topo: mais abaixo há texto corrido, e quem lê também fica parado.
    const idle = !reduced && time - lastInput > IDLE_SECONDS && scrollY < viewport.height * 0.6;
    // Chegam devagar e somem rápido, ao primeiro movimento.
    figures.value = reduced ? 0 : damp(figures.value, idle ? 1 : 0, idle ? 0.9 : 6, delta);
    // Parada por mais tempo, o céu vira uma foto de longa exposição: cresce devagar e sem pressa,
    // some rápido ao primeiro movimento (o rastro só encolhe para a estrela).
    const exposing = idle && time - lastInput > IDLE_SECONDS + EXPOSURE_DELAY;
    exposure.value = exposing
      ? Math.min(1, exposure.value + delta / EXPOSURE_SECONDS)
      : exposure.value < 0.001
        ? 0
        : damp(exposure.value, 0, 6, delta);

    pointer.x = damp(pointer.x, pointerTarget.x, 3, delta);
    pointer.y = damp(pointer.y, pointerTarget.y, 3, delta);
    frameState.time = time;
    frameState.delta = delta;
    frameState.party = party.value;

    updateStations(delta);
    glints.update(options.getGlints(), lights, viewport.height);
    sky.update({ time, scrollY, velocity, parallax: pointer, lens, warp });
    celestial.update({
      time,
      delta,
      now: Date.now(),
      scrollY,
      parallax: pointer,
      lens,
      figures: figures.value,
      exposure: exposure.value,
    });

    const uniforms = post.uniforms;
    uniforms.uTime.value = time;
    uniforms.uParty.value = party.value * 0.85;
    uniforms.uAberration.value = Math.min(Math.abs(velocity) / 6000, 1) * 0.02 + warp.value * 0.03;
    // No Big Crunch o desfoque radial do salto puxa tudo para o centro.
    uniforms.uWarp.value = Math.max(warp.value, options.crunch.value * 0.6);
    uniforms.uCrunch.value = options.crunch.value;
    uniforms.uCrunchScale.value = crunchScale(options.crunch.value);
    uniforms.uBang.value = options.crunch.bang;
    uniforms.uGrain.value = reduced ? 0.02 : 0.028;
    const glassOnScreen =
      quality.tier === 0 && [...lives.values()].some((live) => live.station?.object.visible && live.station.object.userData.glass);
    glassBackdrop.uBackdropOn.value = glassOnScreen ? 1 : 0;
    if (glassOnScreen) {
      // Em meia resolução, o tamanho dos pontos (em px do desenho) também cai pela metade.
      const pixelRatio = context.pixelRatio.value;
      context.pixelRatio.value = pixelRatio / 2;
      backdrop.render(scene, camera, [...sky.objects, celestial.object]);
      context.pixelRatio.value = pixelRatio;
    }
    post.render();
    if (nameLayer) {
      nameLayer.update(options.getName(), {
        viewport,
        pixelRatio: context.pixelRatio.value,
        hole:
          lens.strength > 0 && lens.shadow > 0
            ? { x: lens.x, y: lens.y, shadow: lens.shadow, einstein: lens.radius, strength: lens.strength }
            : null,
        paused: options.crunch.value > 0,
      });
      nameLayer.render();
    }
    if (prints) {
      prints.update(options.getPrints(), {
        time,
        delta,
        velocity,
        pointer: pointerClient,
        hovered,
        viewport,
        pixelRatio: context.pixelRatio.value,
      });
      prints.render();
    }
    dirty = false;

    if (!ready) {
      ready = true;
      options.onReady();
    }
  }

  // --- Interações -------------------------------------------------------------

  function ripple(clientX: number, clientY: number, strength = 1) {
    if (reduced) return;
    post.ripple(clientX / viewport.width, 1 - clientY / viewport.height, time, strength);
    options.onEffect({ type: "ripple", strength });
  }

  function sceneIdAt(target: Element | null): string {
    return target?.closest<HTMLElement>("[data-stage-scene]")?.dataset.stageScene ?? "";
  }

  const onPointerMove = (event: PointerEvent) => {
    lastInput = time;
    if (event.pointerType !== "mouse") return;
    pointerClient.x = event.clientX;
    pointerClient.y = event.clientY;
    hovered = event.target instanceof Element ? event.target : null;
    pointerTarget.set((event.clientX / viewport.width) * 2 - 1, 1 - (event.clientY / viewport.height) * 2);
  };

  /** Uma carga que ficou presa (o soltar se perdeu fora da janela) volta ao zero, em silêncio. */
  function dropHold() {
    if (!hold.active) return;
    hold.active = false;
    gsap.to(hold.charge, { value: 0, duration: 0.5, ease: "power2.out", overwrite: true });
    options.onEffect({ type: "cancel" });
  }

  const onPointerDown = (event: PointerEvent) => {
    lastInput = time;
    if (!event.isPrimary || event.button !== 0) return;
    // Só o ponteiro principal: um segundo dedo na tela não desfaz a carga do primeiro.
    dropHold();
    if (reduced) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(INTERACTIVE)) return;
    hold.pointerId = event.pointerId;
    hold.x = event.clientX;
    hold.y = event.clientY;
    hold.start = performance.now();
    window.clearTimeout(hold.timer);
    if (!target.closest(PLAY_ZONE)) return;
    if (event.pointerType === "mouse") event.preventDefault();
    hold.sceneId = sceneIdAt(target);
    hold.timer = window.setTimeout(() => {
      hold.active = true;
      options.onEffect({ type: "charge" });
      navigator.vibrate?.(12);
      gsap.to(hold.charge, { value: 1, duration: 1.8, ease: "power2.in", overwrite: true });
    }, HOLD_DELAY_MS);
  };

  function endHold(event: PointerEvent, release: boolean) {
    if (event.pointerId !== hold.pointerId) return;
    window.clearTimeout(hold.timer);
    hold.pointerId = -1;
    const moved = Math.hypot(event.clientX - hold.x, event.clientY - hold.y);

    if (!hold.active) {
      // Toque rápido sem arrastar: ondulação.
      if (release && moved < 8 && performance.now() - hold.start < 400) ripple(event.clientX, event.clientY, 0.8);
      return;
    }
    hold.active = false;
    const charge = hold.charge.value;
    gsap.to(hold.charge, { value: 0, duration: 0.5, ease: "power2.out", overwrite: true });
    if (!release) {
      options.onEffect({ type: "cancel" });
      return;
    }
    navigator.vibrate?.([18, 40, 26]);
    // Antes da onda: o estrondo cobre o baque dela.
    options.onEffect({ type: "release", strength: charge });
    ripple(event.clientX, event.clientY, 0.8 + charge * 1.4);
    lives.get(hold.sceneId)?.station?.burst?.(charge);
  }

  const onOrientation = (event: DeviceOrientationEvent) => {
    if (!tilt) return;
    // iOS antes do 16.4 não tem `screen.orientation`: o `window.orientation` antigo dá o giro.
    const angle = screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
    const next = readTilt(tilt, { beta: event.beta, gamma: event.gamma, angle, time: event.timeStamp });
    if (!next) return;
    // Inclinar mexe o céu: conta como movimento (o tremor da mão parada, não).
    if (Math.abs(next.x - pointerTarget.x) + Math.abs(next.y - pointerTarget.y) > 0.015) lastInput = time;
    pointerTarget.set(next.x, next.y);
  };
  // iOS só entrega o sensor com permissão, pedida num toque: o primeiro na área de brincar
  // (quem toca o céu está brincando com ele), nunca sozinha ao abrir a página. O fim de uma
  // rolagem não vale como gesto (o pedido é recusado): só toque parado, e só desiste quando
  // a pessoa responde.
  const orientationPermission = (
    globalThis.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined
  )?.requestPermission;
  const tap = { x: 0, y: 0, asking: false };
  let disposed = false;
  const onPermissionStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    tap.x = touch.clientX;
    tap.y = touch.clientY;
  };
  const onPermissionTap = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    const target = event.target instanceof Element ? event.target : null;
    if (!orientationPermission || tap.asking || !touch || Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 10) return;
    if (!target?.closest(PLAY_ZONE) || target.closest(INTERACTIVE)) return;
    tap.asking = true;
    orientationPermission
      .call(DeviceOrientationEvent)
      .then((state) => {
        stopAsking();
        if (state === "granted" && !disposed) window.addEventListener("deviceorientation", onOrientation);
      })
      // Recusado sem resposta da pessoa (gesto não aceito): tenta no próximo toque.
      .catch(() => {})
      .finally(() => {
        tap.asking = false;
      });
  };
  function stopAsking() {
    window.removeEventListener("touchstart", onPermissionStart);
    window.removeEventListener("touchend", onPermissionTap);
  }

  const onKey = () => {
    lastInput = time;
  };
  const onPointerUp = (event: PointerEvent) => endHold(event, true);
  const onPointerCancel = (event: PointerEvent) => endHold(event, false);
  const onPointerOut = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.relatedTarget) return;
    pointerTarget.set(0, 0);
    hovered = null;
  };

  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 120);
  };

  // O laço roda no ticker do GSAP, depois do ScrollSmoother: o palco lê a página
  // já na posição deste quadro (os prints andam colados na moldura do DOM).
  let looping = false;
  function setLooping(on: boolean) {
    if (on === looping) return;
    looping = on;
    if (on) gsap.ticker.add(frame);
    else gsap.ticker.remove(frame);
  }

  let contextLost = false;
  const onVisibility = () => {
    if (contextLost) return;
    setLooping(!document.hidden);
    if (!document.hidden) timer.reset();
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    ready = false;
    setLooping(false);
    nameLayer?.release();
    options.onLost();
  };
  const onContextRestored = () => {
    contextLost = false;
    dirty = true;
    timer.reset();
    setLooping(!document.hidden);
  };

  resize();
  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  document.addEventListener("pointerout", onPointerOut);
  if (tilt && orientationPermission) {
    window.addEventListener("touchstart", onPermissionStart, { passive: true });
    window.addEventListener("touchend", onPermissionTap, { passive: true });
  } else if (tilt) {
    window.addEventListener("deviceorientation", onOrientation);
  }
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("keydown", onKey);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  setLooping(true);

  return {
    ripple,
    burst(sceneId: string, strength = 1) {
      const station = lives.get(sceneId)?.station;
      if (reduced || !station?.burst) return;
      station.burst(strength);
      options.onEffect({ type: "release", strength });
    },
    warp(direction: number) {
      if (reduced) return;
      warp.direction = Math.sign(direction) || 1;
      options.onEffect({ type: "warp", direction: warp.direction });
      // Acelera rápido e freia devagar, no tempo que o smoother leva para chegar.
      gsap.killTweensOf(warp);
      gsap
        .timeline()
        .to(warp, { value: 1, duration: 0.3, ease: "power2.in" })
        .to(warp, { value: 0, duration: 1.05, ease: "power3.out" });
    },
    party(on: boolean) {
      if (reduced) return;
      gsap.to(party, { value: on ? 1 : 0, duration: on ? 0.6 : 1.4, ease: "power2.inOut" });
    },
    // Do 0 para o 1 o bloom e o antisserrilhado ficam; do 1 para o 2 eles saem (outra cara).
    stepDownQuality() {
      if (forcedQuality || quality.tier !== 0) return false;
      setTier(1);
      return true;
    },
    dispose() {
      setLooping(false);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(hold.timer);
      dropHold();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      document.removeEventListener("pointerout", onPointerOut);
      disposed = true;
      stopAsking();
      window.removeEventListener("deviceorientation", onOrientation);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      gsap.killTweensOf([party, hold.charge, warp]);
      for (const live of lives.values()) dropStation(live);
      lives.clear();
      sky.dispose();
      celestial.dispose();
      backdrop.dispose();
      glassBackdrop.uBackdrop.value = null;
      post.dispose();
      prints?.dispose();
      nameLayer?.dispose();
      stream?.dispose();
      renderer.dispose();
    },
  };
}
