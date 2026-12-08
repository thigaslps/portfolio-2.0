/**
 * Inclinação do aparelho (giroscópio) no papel do ponteiro, para o toque: o celular
 * inclinado mexe o céu e os objetos como o mouse mexe na tela grande.
 */

/** Graus de inclinação para o ponteiro ir do meio até a borda. */
export const TILT_RANGE = 18;
/** Segundos para o jeito de segurar virar o meio: só o movimento conta, não a pose. */
const SETTLE = 4;

export type TiltState = { baseX: number; baseY: number; time: number; ready: boolean };

export type TiltReading = {
  /** Frente e trás, em graus (`DeviceOrientationEvent.beta`). */
  beta: number | null;
  /** Lados, em graus (`DeviceOrientationEvent.gamma`). */
  gamma: number | null;
  /** Giro da tela (`screen.orientation.angle`): deitado, os eixos trocam. */
  angle: number;
  /** Em ms. */
  time: number;
};

export function createTilt(): TiltState {
  return { baseX: 0, baseY: 0, time: 0, ready: false };
}

const clamp = (value: number) => Math.min(1, Math.max(-1, value));
const RAD = Math.PI / 180;
const degrees = (component: number) => Math.asin(Math.min(1, Math.max(-1, component))) / RAD;

/**
 * Ponteiro (-1 a 1, y para cima) da leitura, relativo ao jeito de segurar, que vai sendo
 * alcançado devagar. `null` sem sensor.
 */
export function readTilt(state: TiltState, reading: TiltReading): { x: number; y: number } | null {
  if (reading.beta === null || reading.gamma === null) return null;
  // A gravidade no plano da tela, não os ângulos: perto de em pé o gamma salta (gimbal
  // lock), mas a gravidade calculada dele não.
  const beta = reading.beta * RAD;
  const gamma = reading.gamma * RAD;
  const gx = Math.sin(gamma) * Math.cos(beta);
  const gy = -Math.sin(beta);
  const turn = reading.angle * RAD;
  const sx = degrees(gx * Math.cos(turn) - gy * Math.sin(turn));
  const sy = degrees(gx * Math.sin(turn) + gy * Math.cos(turn));

  if (!state.ready) {
    state.baseX = sx;
    state.baseY = sy;
    state.time = reading.time;
    state.ready = true;
    return { x: 0, y: 0 };
  }

  const dx = sx - state.baseX;
  const dy = sy - state.baseY;
  const seconds = Math.min(1, Math.max(0, (reading.time - state.time) / 1000));
  state.time = reading.time;
  const follow = 1 - Math.exp(-seconds / SETTLE);
  state.baseX += dx * follow;
  state.baseY += dy * follow;
  // A direita descendo puxa a gravidade para a direita; o topo indo para longe, para cima.
  return { x: clamp(dx / TILT_RANGE), y: clamp(dy / TILT_RANGE) };
}
