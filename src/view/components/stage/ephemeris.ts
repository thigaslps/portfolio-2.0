/**
 * Onde estão o Sol, a Lua e os planetas vistos da Terra, em direções equatoriais J2000 (as
 * mesmas do catálogo de estrelas: x para o ponto vernal, z para o polo norte celeste).
 * Precisão de desenho, não de navegação: planetas pelos elementos aproximados do JPL (Standish,
 * tabela 1, 1800 a 2050; minutos de arco) e a Lua pela fórmula de baixa precisão do
 * Astronomical Almanac (~0,3°).
 */
import type { Vec3 } from "./celestialMath";

const DEGREE = Math.PI / 180;
/** Obliquidade da eclíptica em J2000 (a do JPL). */
const OBLIQUITY = 23.43928 * DEGREE;
/** Precessão geral em longitude (graus por século): leva a Lua "da data" para J2000. */
const PRECESSION = 1.397;

export type PlanetId = "mercury" | "venus" | "mars" | "jupiter" | "saturn";

/** a (ua), e, I, L, longitude do periélio, longitude do nodo (graus), e as taxas por século. */
type Elements = [number, number, number, number, number, number];

/** JPL, "Approximate Positions of the Planets", tabela 1 (eclíptica e equinócio J2000). */
const ELEMENTS: Record<PlanetId | "earth", [Elements, Elements]> = {
  mercury: [
    [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  ],
  venus: [
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  ],
  // O baricentro Terra-Lua: a diferença para a Terra (~4700 km) não aparece no desenho.
  earth: [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  ],
  mars: [
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  ],
  jupiter: [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
  saturn: [
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  ],
};

/** Séculos julianos desde J2000 (12h TT de 1/1/2000; a diferença para UTC não importa aqui). */
export function centuries(ms: number): number {
  return (ms / 86_400_000 + 2440587.5 - 2451545) / 36525;
}

const wrap = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Posição heliocêntrica na eclíptica J2000 (ua). */
function heliocentric(body: PlanetId | "earth", t: number): Vec3 {
  const [base, rate] = ELEMENTS[body];
  const [a, e, inclination, meanLongitude, perihelion, node] = base.map((value, i) => value + rate[i] * t);
  const omega = (perihelion - node) * DEGREE;
  const mean = wrap(meanLongitude - perihelion) * DEGREE;
  // Kepler: E - e sen E = M, por Newton.
  let anomaly = mean + e * Math.sin(mean);
  for (let i = 0; i < 8; i++) anomaly -= (anomaly - e * Math.sin(anomaly) - mean) / (1 - e * Math.cos(anomaly));
  const x = a * (Math.cos(anomaly) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(anomaly);
  const [co, so] = [Math.cos(omega), Math.sin(omega)];
  const [cn, sn] = [Math.cos(node * DEGREE), Math.sin(node * DEGREE)];
  const [ci, si] = [Math.cos(inclination * DEGREE), Math.sin(inclination * DEGREE)];
  return [
    (co * cn - so * sn * ci) * x + (-so * cn - co * sn * ci) * y,
    (co * sn + so * cn * ci) * x + (-so * sn + co * cn * ci) * y,
    so * si * x + co * si * y,
  ];
}

/** Da eclíptica J2000 para o equador J2000, normalizado. */
function toEquatorial([x, y, z]: Vec3): Vec3 {
  const [c, s] = [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)];
  const out: Vec3 = [x, c * y - s * z, s * y + c * z];
  const length = Math.hypot(...out);
  return [out[0] / length, out[1] / length, out[2] / length];
}

/** Direção de um planeta visto da Terra. */
export function planetDirection(planet: PlanetId, ms: number): Vec3 {
  const t = centuries(ms);
  const p = heliocentric(planet, t);
  const earth = heliocentric("earth", t);
  return toEquatorial([p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]]);
}

/** Direção do Sol visto da Terra. */
export function sunDirection(ms: number): Vec3 {
  const [x, y, z] = heliocentric("earth", centuries(ms));
  return toEquatorial([-x, -y, -z]);
}

/** Direção da Lua vista do centro da Terra (sem a paralaxe, de até 1°). */
export function moonDirection(ms: number): Vec3 {
  const t = centuries(ms);
  const sin = (degrees: number) => Math.sin(degrees * DEGREE);
  const longitude =
    218.32 +
    481267.881 * t +
    6.29 * sin(135.0 + 477198.87 * t) -
    1.27 * sin(259.3 - 413335.36 * t) +
    0.66 * sin(235.7 + 890534.22 * t) +
    0.21 * sin(269.9 + 954397.74 * t) -
    0.19 * sin(357.5 + 35999.05 * t) -
    0.11 * sin(186.5 + 966404.03 * t) -
    PRECESSION * t;
  const latitude =
    5.13 * sin(93.3 + 483202.02 * t) +
    0.28 * sin(228.2 + 960400.89 * t) -
    0.28 * sin(318.3 + 6003.15 * t) -
    0.17 * sin(217.6 - 407332.21 * t);
  const [cl, sl] = [Math.cos(longitude * DEGREE), Math.sin(longitude * DEGREE)];
  const [cb, sb] = [Math.cos(latitude * DEGREE), Math.sin(latitude * DEGREE)];
  return toEquatorial([cb * cl, cb * sl, sb]);
}

/** Ângulo entre duas direções (rad). */
export function separation(a: Vec3, b: Vec3): number {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return Math.acos(dot);
}

/** Fração acesa do disco da Lua (0 nova, 1 cheia), pela distância até o Sol no céu. */
export function moonLit(ms: number): number {
  return (1 - Math.cos(separation(moonDirection(ms), sunDirection(ms)))) / 2;
}
