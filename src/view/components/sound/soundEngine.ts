import type { StageEffect } from "@/view/components/stage/stageController";
import { note, walk } from "./scale";

/**
 * Som do universo, todo sintetizado (WebAudio, sem arquivos) e afinado numa escala só
 * (`scale.ts`): um acorde aberto e grave que respira, estrelas que tocam notas soltas e,
 * na rolagem, uma melodia que corre pela escala no sentido dela. Cada efeito do palco tem o
 * seu som. Tudo passa por uma reverberação longa e um eco, o "espaço".
 */
export type SoundEngine = {
  /** Liga ou desliga, com fade. Ligar sem WebAudio no navegador lança erro. */
  setEnabled(on: boolean): void;
  play(effect: StageEffect): void;
  /** A cada quadro, com a velocidade da rolagem (px/s). */
  update(velocity: number): void;
};

/** Volume geral: som de ambiente, por baixo de tudo. */
const VOLUME = 0.16;
/** Volume do acorde de fundo. */
const DRONE_LEVEL = 0.12;
/** Brilho do filtro do acorde de fundo (Hz), parado; a rolagem abre mais. */
const DRONE_TONE = 1300;
/** Volume da camada aguda que a rolagem acende. */
const SHIMMER_LEVEL = 0.05;
/** Velocidade da rolagem (px/s) em que a camada dela chega ao máximo. */
const FULL_SPEED = 2400;
/** Notas por segundo na rolagem mais rápida. */
const MAX_GRAINS = 14;
const GRAIN_LEVEL = 0.034;
/** Faixa da escala por onde a melodia da rolagem anda (lá 4 a ré 6). */
const WALK_LOW = 8;
const WALK_HIGH = 15;
const TWINKLE_LEVEL = 0.022;
/** Quanto tempo um estrondo cobre a onda que o palco dispara junto com ele (s). */
const COVER = 0.25;
/** Tempo do buraco negro até a carga cheia (s), o mesmo do palco. */
const CHARGE_SECONDS = 1.8;
/** Uma carga que ninguém soltou some sozinha (o soltar pode se perder). */
const MAX_CHARGE_MS = 12_000;
const ATTACK = 0.006;

/** Sino: o seno e dois harmônicos que somem antes dele (razão, parte). */
const BELL: [number, number][] = [
  [1, 1],
  [2, 0.22],
  [3, 0.06],
];
/**
 * Acordes do fundo (passo da escala, volume), trocados devagar: ré com nona, si menor e lá
 * com nona, a volta toda dentro da pentatônica.
 */
const CHORDS: [number, number][][] = [
  [
    [-5, 0.2],
    [-2, 0.2],
    [0, 0.18],
    [3, 0.15],
    [6, 0.11],
    [8, 0.07],
  ],
  [
    [-1, 0.22],
    [2, 0.17],
    [4, 0.14],
    [5, 0.12],
    [7, 0.1],
    [9, 0.06],
  ],
  [
    [-2, 0.22],
    [1, 0.17],
    [3, 0.15],
    [4, 0.11],
    [6, 0.1],
    [8, 0.07],
  ],
];
/** Quanto dura cada acorde do fundo (s, o primeiro dura menos) e a constante da troca. */
const CHORD_SECONDS = 20;
const FIRST_CHORD_SECONDS = 12;
const CHORD_FADE = 2.5;
/** Timbre macio (harmônicos 1 a 5): mais presença que o seno puro, sem ficar áspero. */
const SOFT = [0, 1, 0.22, 0.08, 0.04, 0.015];
/** Ar agudo (ruído acima de 5,5 kHz) na rolagem rápida. */
const AIR_LEVEL = 0.03;
/** Camada aguda da rolagem: ré 5, mi 5, lá 5, ré 6. */
const SHIMMER: [number, number][] = [
  [10, 0.5],
  [11, 0.32],
  [13, 0.26],
  [15, 0.12],
];
/**
 * Buraco negro carregando (passo, volume, começo em s): acorde suspenso (ré, lá, mi), a
 * tensão que o soltar resolve, e um brilho agudo quando a carga enche.
 */
const CHARGE_CHORD: [number, number, number][] = [
  [0, 0.035, 0],
  [3, 0.03, 0],
  [5, 0.024, 0],
  [6, 0.021, 0],
  [8, 0.014, 0],
  [13, 0.009, 1.4],
  [15, 0.006, 1.6],
];
/** Ao soltar, resolve no ré maior (ré 4, fá sustenido 4, lá 4, ré 5, mi 5, fá sustenido 5, lá 5). */
const RESOLVE = [5, 7, 8, 10, 11, 12, 13];
/** Renascimento do Big Crunch: o acorde inteiro, do grave ao agudo. */
const BLOOM = [0, 3, 5, 7, 8, 10, 11, 12, 13, 15];
const PARTY = [5, 7, 8, 10, 12, 13, 15];

type Route = { dry?: number; space?: number; echo?: number; pan?: number; to?: AudioNode };
type Voice = { stop(fade: number): void };
type Graph = {
  audio: AudioContext;
  master: GainNode;
  reverb: ConvolverNode;
  echo: GainNode;
  drone: GainNode;
  droneTone: BiquadFilterNode;
  /** Volume de cada nota do fundo no acorde atual (passo da escala → ganho). */
  voices: Map<number, GainNode>;
  shimmer: GainNode;
  air: GainNode;
  soft: PeriodicWave;
};

/** Para a automação onde ela está agora (o Firefox não tem `cancelAndHoldAtTime`). */
function holdAt(param: AudioParam, time: number) {
  if ("cancelAndHoldAtTime" in param) {
    param.cancelAndHoldAtTime(time);
    return;
  }
  const value = (param as AudioParam).value;
  (param as AudioParam).cancelScheduledValues(time);
  (param as AudioParam).setValueAtTime(value, time);
}

/** Resposta de um salão enorme: ruído que morre em `seconds`, com os agudos morrendo antes. */
function impulse(audio: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = audio.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = audio.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      // Filtro de um polo que fecha com o tempo: começa aberto e termina perto de 1,5 kHz.
      low += (Math.random() * 2 - 1 - low) * (0.2 + 0.8 * Math.exp(-t * 1.4));
      data[i] = low * Math.exp((-6.9 * t) / seconds) * Math.min(1, t / 0.004);
    }
  }
  return buffer;
}

/** Liga `node` à saída: seco, na reverberação e no eco, com posição no estéreo (ou só em `to`). */
function connect(graph: Graph, node: AudioNode, { dry = 1, space = 0, echo = 0, pan = 0, to }: Route) {
  let out = node;
  if (pan) {
    const panner = graph.audio.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(panner);
    out = panner;
  }
  if (to) {
    out.connect(to);
    return;
  }
  for (const [target, level] of [
    [graph.master, dry],
    [graph.reverb, space],
    [graph.echo, echo],
  ] as const) {
    if (level <= 0) continue;
    const send = graph.audio.createGain();
    send.gain.value = level;
    out.connect(send).connect(target);
  }
}

/** Duas osciladoras quase iguais, uma de cada lado: batem devagar e abrem o som no estéreo. */
function pair(
  audio: BaseAudioContext,
  frequency: number,
  to: AudioNode,
  at: number,
  width = 0.6,
  beat = 0.09,
  wave?: PeriodicWave,
) {
  return [-1, 1].map((side) => {
    const oscillator = audio.createOscillator();
    if (wave) oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = frequency + side * beat;
    const panner = audio.createStereoPanner();
    panner.pan.value = side * width;
    oscillator.connect(panner).connect(to);
    oscillator.start(at);
    return oscillator;
  });
}

/** Nota de sino: nasce macia e some sozinha em `decay` s. */
function bell(graph: Graph, at: number, frequency: number, level: number, decay: number, route: Route) {
  const { audio } = graph;
  const out = audio.createGain();
  for (const [ratio, share] of BELL) {
    const oscillator = audio.createOscillator();
    oscillator.frequency.value = frequency * ratio;
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level * share, at + ATTACK);
    envelope.gain.setTargetAtTime(0, at + ATTACK, decay / (4 * ratio));
    oscillator.connect(envelope).connect(out);
    oscillator.start(at);
    oscillator.stop(at + decay * 1.6);
  }
  connect(graph, out, route);
}

/** Grave redondo que desce de `from` a `to` Hz: o peso de uma onda ou de um estrondo. */
function woom(graph: Graph, at: number, level: number, decay: number, from: number, to: number) {
  const { audio } = graph;
  const envelope = audio.createGain();
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(level, at + 0.02);
  envelope.gain.setTargetAtTime(0, at + 0.02, decay / 4);
  connect(graph, envelope, { dry: 0.6, space: 0.5 });
  // A oitava por cima deixa o grave audível em alto-falante pequeno.
  for (const [ratio, share] of [
    [1, 1],
    [2, 0.3],
  ]) {
    const oscillator = audio.createOscillator();
    oscillator.frequency.setValueAtTime(from * ratio, at);
    oscillator.frequency.exponentialRampToValueAtTime(to * ratio, at + Math.min(0.35, decay * 0.3));
    const gain = audio.createGain();
    gain.gain.value = share;
    oscillator.connect(gain).connect(envelope);
    oscillator.start(at);
    oscillator.stop(at + decay * 1.6);
  }
}

/**
 * Acorde que desliza `ratio` vezes no tom em `seconds`. Com `swell`, cresce até o fim e fecha
 * (a implosão do Big Crunch); sem, cresce e some no caminho (o salto pelo menu).
 */
function glide(graph: Graph, at: number, steps: number[], ratio: number, seconds: number, level: number, swell: boolean) {
  const { audio } = graph;
  const envelope = audio.createGain();
  const tone = audio.createBiquadFilter();
  tone.type = "lowpass";
  tone.Q.value = 0.5;
  tone.frequency.setValueAtTime(swell ? 3200 : 700, at);
  tone.frequency.exponentialRampToValueAtTime(swell ? 300 : 3400, at + seconds);
  envelope.gain.setValueAtTime(0, at);
  if (swell) {
    envelope.gain.linearRampToValueAtTime(level, at + seconds);
    envelope.gain.setTargetAtTime(0, at + seconds, 0.04);
  } else {
    envelope.gain.linearRampToValueAtTime(level, at + seconds * 0.35);
    envelope.gain.setTargetAtTime(0, at + seconds * 0.35, seconds * 0.22);
  }
  envelope.connect(tone);
  connect(graph, tone, { dry: 0.4, space: 0.85 });
  for (const step of steps) {
    for (const oscillator of pair(audio, note(step), envelope, at, 0.7, 0.4)) {
      const start = oscillator.frequency.value;
      oscillator.frequency.setValueAtTime(start, at);
      oscillator.frequency.exponentialRampToValueAtTime(start * ratio, at + seconds);
      oscillator.stop(at + seconds + 1);
    }
  }
}

/** O buraco negro carregando: o acorde cresce e um arpejo sobe acelerando até a carga encher. */
function charge(graph: Graph): Voice {
  const { audio } = graph;
  const now = audio.currentTime;
  const bus = audio.createGain();
  const tone = audio.createBiquadFilter();
  tone.type = "lowpass";
  tone.Q.value = 0.4;
  tone.frequency.setValueAtTime(500, now);
  tone.frequency.setTargetAtTime(3400, now, 0.8);
  bus.connect(tone);
  connect(graph, tone, { dry: 0.4, space: 0.85, echo: 0.12 });

  const sources: OscillatorNode[] = [];
  for (const [step, level, delay] of CHARGE_CHORD) {
    const voice = audio.createGain();
    // Zero até a hora dela (o ganho começa em 1).
    voice.gain.value = 0;
    voice.gain.setValueAtTime(0, now + delay);
    voice.gain.setTargetAtTime(level, now + delay, 0.55);
    voice.connect(bus);
    sources.push(...pair(audio, note(step), voice, now, 0.5, 0.12, graph.soft));
  }
  // Do ré 4 ao ré 6, cada vez mais perto uma da outra.
  const count = 11;
  for (let k = 0; k < count; k++) {
    const progress = k / count;
    const at = now + CHARGE_SECONDS * Math.sqrt(progress);
    bell(graph, at, note(5 + k), 0.009 + progress * 0.02, 1.3, { pan: k % 2 ? 0.45 : -0.45, to: bus });
  }

  let stopped = false;
  let limit = 0;
  const voice: Voice = {
    stop(fade) {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(limit);
      const at = audio.currentTime;
      bus.gain.setTargetAtTime(0, at, fade / 4);
      for (const source of sources) source.stop(at + fade * 1.5);
    },
  };
  limit = window.setTimeout(() => voice.stop(2), MAX_CHARGE_MS);
  return voice;
}

function setup(): Graph {
  if (typeof AudioContext === "undefined") throw new Error("WebAudio indisponível");
  const audio = new AudioContext();

  const master = audio.createGain();
  master.gain.value = 0;
  // Teto macio para os sons somados não estourarem.
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.25;
  // Sem o subgrave que alto-falante nenhum toca e só embola o resto.
  const floor = audio.createBiquadFilter();
  floor.type = "highpass";
  floor.frequency.value = 35;
  master.connect(floor).connect(limiter).connect(audio.destination);

  const reverb = audio.createConvolver();
  reverb.buffer = impulse(audio, 4.5);
  const reverbOut = audio.createGain();
  reverbOut.gain.value = 0.8;
  reverb.connect(reverbOut).connect(master);

  // Eco que vai de um lado ao outro (pingue-pongue), cada volta mais escura.
  const echo = audio.createGain();
  const tone = audio.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 3200;
  const left = audio.createDelay(1);
  const right = audio.createDelay(1);
  left.delayTime.value = 0.3;
  right.delayTime.value = 0.3;
  const feedback = audio.createGain();
  feedback.gain.value = 0.4;
  echo.connect(tone).connect(left).connect(right).connect(feedback).connect(tone);
  const merger = audio.createChannelMerger(2);
  left.connect(merger, 0, 0);
  right.connect(merger, 0, 1);
  const echoOut = audio.createGain();
  echoOut.gain.value = 0.55;
  merger.connect(echoOut).connect(master);
  const echoSpace = audio.createGain();
  echoSpace.gain.value = 0.35;
  echoOut.connect(echoSpace).connect(reverb);

  const graph: Graph = {
    audio,
    master,
    reverb,
    echo,
    drone: audio.createGain(),
    droneTone: audio.createBiquadFilter(),
    voices: new Map(),
    shimmer: audio.createGain(),
    air: audio.createGain(),
    soft: audio.createPeriodicWave(new Float32Array(SOFT.length), Float32Array.from(SOFT)),
  };

  // Fundo: cada nota respira e bate no seu ritmo (nunca todas juntas), o filtro abre e fecha
  // devagar e o acorde muda de tempos em tempos.
  const droneMix = audio.createGain();
  graph.droneTone.type = "lowpass";
  graph.droneTone.frequency.value = DRONE_TONE;
  graph.droneTone.Q.value = 0.3;
  graph.drone.gain.value = DRONE_LEVEL;
  droneMix.connect(graph.droneTone).connect(graph.drone);
  connect(graph, graph.drone, { dry: 0.8, space: 0.55 });
  const breathe = (target: AudioParam, rate: number, depth: number) => {
    const lfo = audio.createOscillator();
    lfo.frequency.value = rate;
    const amount = audio.createGain();
    amount.gain.value = depth;
    lfo.connect(amount).connect(target);
    lfo.start();
  };
  for (const step of new Set(CHORDS.flat().map(([chordStep]) => chordStep))) {
    const breath = audio.createGain();
    breath.gain.value = 0.75;
    breathe(breath.gain, 0.025 + Math.random() * 0.05, 0.25);
    const voice = audio.createGain();
    voice.gain.value = CHORDS[0].find(([chordStep]) => chordStep === step)?.[1] ?? 0;
    breath.connect(voice).connect(droneMix);
    graph.voices.set(step, voice);
    pair(audio, note(step), breath, 0, 0.6, 0.04 + Math.random() * 0.09, graph.soft);
  }
  breathe(graph.droneTone.frequency, 0.035, 350);

  // Camada aguda que a rolagem acende.
  const shimmerMix = audio.createGain();
  for (const [step, level] of SHIMMER) {
    const voice = audio.createGain();
    voice.gain.value = level;
    voice.connect(shimmerMix);
    pair(audio, note(step), voice, 0, 0.8, 0.25);
  }
  graph.shimmer.gain.value = 0;
  shimmerMix.connect(graph.shimmer);
  connect(graph, graph.shimmer, { dry: 0.3, space: 0.9, echo: 0.15 });

  // Ar da rolagem rápida: ruído branco (o laço não tem emenda) só nos agudos.
  const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const hiss = audio.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const high = audio.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 5500;
  high.Q.value = 0.5;
  const soften = audio.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 11000;
  graph.air.gain.value = 0;
  hiss.connect(high).connect(soften).connect(graph.air);
  connect(graph, graph.air, { dry: 0.6, space: 0.6 });
  hiss.start();
  return graph;
}

export function createSoundEngine(): SoundEngine {
  let graph: Graph | null = null;
  let enabled = false;
  let charging: Voice | null = null;
  let suspendTimer = 0;
  let disarm: (() => void) | null = null;
  let coveredUntil = 0;
  let lastTime = 0;
  /** Velocidade da rolagem de 0 a 1, suavizada. */
  let speed = 0;
  /** Notas da rolagem devidas (a fração passa para o quadro seguinte). */
  let grains = 0;
  let direction = 1;
  let step = 10;
  let lastRipple = -1;
  let nextTwinkle = 0;
  let chord = 0;
  let nextChord = 0;
  const targets = new Map<AudioParam, number>();

  /** Agenda um alvo só quando ele muda de verdade: um evento por quadro encheria a fila do parâmetro. */
  function approach(param: AudioParam, value: number, now: number, timeConstant: number) {
    const last = targets.get(param);
    if (last !== undefined && Math.abs(value - last) <= Math.abs(last) * 0.02 + 1e-4) return;
    targets.set(param, value);
    param.setTargetAtTime(value, now, timeConstant);
  }

  /** Retoma o áudio. O iOS só deixa num gesto: se não voltou, tenta de novo no próximo toque ou tecla. */
  function resume(audio: AudioContext) {
    const check = () => {
      if (audio.state === "running" || disarm || !enabled) return;
      const retry = () => {
        if (!enabled) return;
        audio.resume().then(
          () => {
            if (audio.state === "running") disarm?.();
          },
          () => {},
        );
      };
      const events = ["pointerdown", "pointerup", "keydown"] as const;
      for (const type of events) window.addEventListener(type, retry, true);
      disarm = () => {
        for (const type of events) window.removeEventListener(type, retry, true);
        disarm = null;
      };
    };
    audio.resume().then(check, check);
  }

  return {
    setEnabled(on) {
      window.clearTimeout(suspendTimer);
      if (on) {
        // Só fica ligado se o áudio nascer (sem WebAudio, `setup` lança e nada muda).
        graph ??= setup();
        enabled = true;
        const { audio, master } = graph;
        resume(audio);
        holdAt(master.gain, audio.currentTime);
        master.gain.setTargetAtTime(VOLUME, audio.currentTime, 1.2);
        lastTime = audio.currentTime;
        nextTwinkle = audio.currentTime + 1.5;
        nextChord ||= audio.currentTime + FIRST_CHORD_SECONDS;
        return;
      }
      enabled = false;
      disarm?.();
      if (!graph) return;
      charging?.stop(0.2);
      charging = null;
      const { audio, master } = graph;
      holdAt(master.gain, audio.currentTime);
      master.gain.setTargetAtTime(0, audio.currentTime, 0.08);
      suspendTimer = window.setTimeout(() => void audio.suspend().catch(() => {}), 600);
    },
    play(effect) {
      if (!enabled || !graph) return;
      const now = graph.audio.currentTime;
      switch (effect.type) {
        case "ripple": {
          if (now < coveredUntil) break;
          const k = Math.min(effect.strength, 2);
          // Uma nota da escala por onda, sem repetir a anterior: clicar vira melodia.
          let next = lastRipple;
          while (next === lastRipple) next = 5 + Math.floor(Math.random() * 8);
          lastRipple = next;
          const pan = Math.random() * 0.8 - 0.4;
          bell(graph, now, note(next), 0.035 * k, 1.8, { dry: 0.4, space: 0.8, echo: 0.22, pan });
          bell(graph, now, note(next - 5), 0.02 * k, 1.2, { dry: 0.5, space: 0.6, pan });
          woom(graph, now, 0.035 * k, 0.8, note(-2), note(-5));
          break;
        }
        case "charge":
          charging?.stop(0.1);
          charging = charge(graph);
          break;
        case "release": {
          charging?.stop(0.35);
          charging = null;
          coveredUntil = now + COVER;
          const k = 0.5 + Math.min(Math.max(effect.strength, 0), 1) * 0.5;
          woom(graph, now, 0.13 * k, 2.4, note(0), note(-5));
          RESOLVE.slice(0, 4 + Math.round(k * 3)).forEach((resolved, i) =>
            bell(graph!, now + 0.04 + i * 0.05, note(resolved), 0.025 * k, 3.4, {
              dry: 0.35,
              space: 0.85,
              echo: 0.22,
              pan: (i / (RESOLVE.length - 1)) * 1.2 - 0.6,
            }),
          );
          break;
        }
        case "cancel":
          charging?.stop(0.5);
          charging = null;
          break;
        case "warp": {
          // Salto na velocidade da luz: as estrelas passam numa escala corrida e o acorde desliza uma oitava.
          const rising = effect.direction > 0;
          for (let i = 0; i < 14; i++) {
            const run = rising ? 3 + i : 16 - i;
            bell(graph, now + i * 0.04, note(run), 0.013 + (rising ? i : 13 - i) * 0.0009, 0.9, {
              dry: 0.3,
              space: 0.8,
              echo: 0.25,
              pan: Math.sin(i * 0.9) * 0.6,
            });
          }
          glide(graph, now, [0, 3, 5], rising ? 2 : 0.5, 1.2, 0.022, false);
          break;
        }
        case "party":
          PARTY.forEach((party, i) =>
            bell(graph!, now + i * 0.075, note(party), 0.045, 1.6, { dry: 0.4, space: 0.85, echo: 0.35, pan: Math.sin(i) * 0.6 }),
          );
          break;
        case "crunch":
          // Tudo é engolido: o fundo some e um acorde cresce caindo de tom até o ponto.
          charging?.stop(0.3);
          charging = null;
          holdAt(graph.drone.gain, now);
          graph.drone.gain.setTargetAtTime(0, now, effect.seconds / 3);
          // O fundo volta sozinho mesmo se o renascimento não tocar (som desligado, aba
          // escondida ou Big Crunch interrompido); o "bang" só adianta a volta.
          graph.drone.gain.setTargetAtTime(DRONE_LEVEL, now + effect.seconds + 2, 1.2);
          glide(graph, now, [0, 3, 5, 8, 10], 0.5, effect.seconds, 0.025, true);
          break;
        case "bang":
          coveredUntil = now + COVER;
          woom(graph, now, 0.17, 3.2, note(0), note(-5));
          BLOOM.forEach((bloom, i) =>
            bell(graph!, now + i * 0.03, note(bloom), 0.022, 4.2, {
              dry: 0.3,
              space: 0.9,
              echo: 0.25,
              pan: (i % 2 ? 1 : -1) * (0.2 + i * 0.06),
            }),
          );
          holdAt(graph.drone.gain, now);
          graph.drone.gain.setTargetAtTime(DRONE_LEVEL, now + 0.8, 1.2);
          break;
      }
    },
    update(velocity) {
      if (!enabled || !graph) return;
      const now = graph.audio.currentTime;
      const delta = Math.min(Math.max(now - lastTime, 0), 0.1);
      lastTime = now;
      // Áudio parado (suspenso, aba voltando): nada a fazer.
      if (delta === 0) return;

      const target = Math.min(1, Math.abs(velocity) / FULL_SPEED);
      speed += (target - speed) * (1 - Math.exp(-delta * (target > speed ? 8 : 2.5)));
      approach(graph.shimmer.gain, speed * SHIMMER_LEVEL, now, 0.1);
      approach(graph.air.gain, speed * speed * AIR_LEVEL, now, 0.12);
      approach(graph.droneTone.frequency, DRONE_TONE + speed * 1600, now, 0.2);

      // Estrelas passando: cada uma uma nota, andando pela escala no sentido da rolagem.
      if (Math.abs(velocity) > 1) direction = Math.sign(velocity);
      grains += speed * MAX_GRAINS * delta;
      while (grains >= 1) {
        grains -= 1;
        step = walk(step, direction, Math.random(), WALK_LOW, WALK_HIGH);
        bell(graph, now + Math.random() * delta, note(step), GRAIN_LEVEL * (0.6 + speed * 0.6), 1.1, {
          dry: 0.3,
          space: 0.9,
          echo: 0.3,
          pan: Math.random() * 1.4 - 0.7,
        });
      }

      if (now >= nextChord) {
        nextChord = now + CHORD_SECONDS * (0.8 + Math.random() * 0.4);
        chord = (chord + 1) % CHORDS.length;
        for (const [voiceStep, voice] of graph.voices) {
          const level = CHORDS[chord].find(([chordStep]) => chordStep === voiceStep)?.[1] ?? 0;
          voice.gain.setTargetAtTime(level, now, CHORD_FADE);
        }
      }

      // Uma estrela solta de vez em quando, mesmo parado.
      if (now >= nextTwinkle) {
        nextTwinkle = now + 2.5 + Math.random() * 5;
        bell(graph, now, note(10 + Math.floor(Math.random() * 6)), TWINKLE_LEVEL, 2.6, {
          dry: 0.3,
          space: 0.9,
          echo: 0.35,
          pan: Math.random() * 1.6 - 0.8,
        });
      }
    },
  };
}
