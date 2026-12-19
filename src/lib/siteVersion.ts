import { CAP_MEASURE, MIN_CAP, capFps } from "./frameRate";

/**
 * Duas versões da mesma página: a 3D (`/`, com o palco WebGL) e a leve (`/leve`, sem WebGL).
 * Em qualquer aparelho decide o script do `<head>` da 3D, medindo os quadros antes de o palco
 * carregar; depois, o `FrameGuard` vigia o palco rodando. O que foi decidido (pela pessoa ou
 * pela medida) vale até o fim da visita (sessionStorage).
 */
export type SiteVersion = "3d" | "leve";

export const LITE_PATH = "/leve";
const VERSION_KEY = "portfolio-versao";
/** "fps" quando a troca para a leve foi automática: a leve avisa por que abriu. */
const REASON_KEY = "portfolio-versao-motivo";
const GATE_EVENT = "portfolio:gate";

type GateConfig = {
  versionKey: string;
  reasonKey: string;
  litePath: string;
  event: string;
  /** Teto de tela abaixo do qual vai para a leve (`MIN_CAP`). */
  minCap: number;
  /** Quantos intervalos medir, e o tempo máximo para isso (ms). */
  frames: number;
  maxMs: number;
  /** Com menos intervalos que isso no tempo máximo, a medida não vale (ver `versionGate`). */
  minFrames: number;
};

/**
 * Roda no `<head>` da 3D, antes de tudo; vai como texto no HTML, então não usa nada de fora
 * (o que precisa chega por parâmetro). Enquanto mede, `data-gate="medindo"` esconde a página
 * (sem ver a 3D piscar antes da troca) e o palco espera.
 */
function versionGate(config: GateConfig, fpsOf: (intervals: number[]) => number): void {
  const root = document.documentElement;
  const leave = (reason: string | null) => {
    try {
      sessionStorage.setItem(config.versionKey, "leve");
      if (reason) sessionStorage.setItem(config.reasonKey, reason);
    } catch {}
    location.replace(config.litePath + location.hash);
  };

  // Robô (buscador, Lighthouse, prévia de link) vê a 3D sem medida: o ritmo dele não é o de
  // quem visita, e a página não pode ficar escondida para ele.
  if (/bot|crawl|spider|lighthouse|preview/i.test(navigator.userAgent)) {
    root.dataset.gate = "3d";
    return;
  }

  let choice: string | null = null;
  try {
    choice = sessionStorage.getItem(config.versionKey);
  } catch {}
  if (choice === "leve") return leave(null);

  if (choice === "3d") {
    root.dataset.gate = "3d";
    return;
  }

  root.dataset.gate = "medindo";
  const intervals: number[] = [];
  let first = 0;
  let last = 0;
  const tick = (now: number) => {
    if (first) intervals.push(now - last);
    else first = now;
    last = now;
    if (intervals.length < config.frames && now - first < config.maxMs) {
      requestAnimationFrame(tick);
      return;
    }
    // Poucos quadros no tempo todo é tarefa longa no meio (hidratação, script carregando), não
    // o teto da tela: abre a 3D e o vigia dela decide com o palco rodando.
    if (intervals.length >= config.minFrames) {
      const cap = fpsOf(intervals);
      if (cap < config.minCap) return leave("fps");
      // O vigia ajusta a marca a telas de 48 ou 50 Hz (`guardBar`).
      if (isFinite(cap)) root.dataset.gateCap = String(Math.round(cap));
    }
    root.dataset.gate = "3d";
    // Passou na medida: o palco roda vigiado (a medida do começo não vê o peso do 3D).
    root.dataset.gateWatch = "on";
    dispatchEvent(new Event(config.event));
  };
  requestAnimationFrame(tick);
}

/** O script do `<head>` da 3D, pronto para `dangerouslySetInnerHTML`. */
export function gateScript(): string {
  const config: GateConfig = {
    versionKey: VERSION_KEY,
    reasonKey: REASON_KEY,
    litePath: LITE_PATH,
    event: GATE_EVENT,
    minCap: MIN_CAP,
    ...CAP_MEASURE,
  };
  return `(${versionGate.toString()})(${JSON.stringify(config)}, ${capFps.toString()})`;
}

/** Resolve quando a 3D fica (na hora, se a pessoa escolheu a 3D). Se a medida mandar para a leve, nunca. */
export function whenGateOpen(): Promise<void> {
  if (document.documentElement.dataset.gate !== "medindo") return Promise.resolve();
  return new Promise((resolve) => window.addEventListener(GATE_EVENT, () => resolve(), { once: true }));
}

/** Passou na medida do começo (sem ter escolhido a 3D): o `FrameGuard` vigia o palco. */
export function isWatched(): boolean {
  return document.documentElement.dataset.gateWatch === "on";
}

/** Menor lado da tela (px CSS) abaixo do qual um aparelho de toque é celular. */
const PHONE_MAX = 600;

/**
 * Celular: lento, vai direto para a leve (a qualidade de baixo nele fica borrada). Fora dele a 3D
 * tenta antes um degrau de qualidade, quando há um que não muda a cara (`stepDownQuality`).
 */
export function isPhone(): boolean {
  return matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < PHONE_MAX;
}

/** A seção que está na tela agora (a última cujo topo passou de 40% da altura). */
function currentSection(): string | null {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("main section[id]"));
  let current: string | null = null;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= window.innerHeight * 0.4) current = section.id;
  }
  return current;
}

/**
 * Troca de versão na mesma seção. `replace`: as duas são a mesma página, então voltar no
 * navegador sai do site em vez de cair na versão que acabou de ser trocada.
 */
export function switchVersion(version: SiteVersion, reason?: "fps"): void {
  try {
    sessionStorage.setItem(VERSION_KEY, version);
    if (reason) sessionStorage.setItem(REASON_KEY, reason);
    else sessionStorage.removeItem(REASON_KEY);
  } catch {}
  const section = currentSection();
  const hash = section && section !== "inicio" ? `#${section}` : "";
  window.location.replace((version === "3d" ? "/" : LITE_PATH) + hash);
}

/** Uma vez só: a leve abriu sozinha porque o 3D ficaria travado neste aparelho? */
export function takeSwitchReason(): "fps" | null {
  try {
    const reason = sessionStorage.getItem(REASON_KEY);
    sessionStorage.removeItem(REASON_KEY);
    return reason === "fps" ? "fps" : null;
  } catch {
    return null;
  }
}
