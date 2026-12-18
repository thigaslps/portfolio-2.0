/**
 * Contas do céu real: onde cada estrela do catálogo está para quem olha para o alto, no
 * lugar e na hora do visitante. Sem pedir localização: o lugar sai do fuso do navegador.
 */

const DEGREE = Math.PI / 180;

export type Place = { lat: number; lon: number };
export type Vec3 = [number, number, number];
/** Linhas da base (x para a direita, y para cima na tela, z para o centro da vista). */
export type Basis = [Vec3, Vec3, Vec3];

/** Fusos comuns e uma cidade de cada (graus). */
const ZONES: Record<string, Place> = {
  "America/Sao_Paulo": { lat: -23.55, lon: -46.63 },
  "America/Bahia": { lat: -12.97, lon: -38.5 },
  "America/Fortaleza": { lat: -3.73, lon: -38.52 },
  "America/Recife": { lat: -8.05, lon: -34.9 },
  "America/Maceio": { lat: -9.67, lon: -35.74 },
  "America/Belem": { lat: -1.46, lon: -48.5 },
  "America/Araguaina": { lat: -7.19, lon: -48.2 },
  "America/Santarem": { lat: -2.44, lon: -54.7 },
  "America/Manaus": { lat: -3.1, lon: -60.02 },
  "America/Cuiaba": { lat: -15.6, lon: -56.1 },
  "America/Campo_Grande": { lat: -20.44, lon: -54.65 },
  "America/Porto_Velho": { lat: -8.76, lon: -63.9 },
  "America/Boa_Vista": { lat: 2.82, lon: -60.67 },
  "America/Rio_Branco": { lat: -9.97, lon: -67.81 },
  "America/Noronha": { lat: -3.85, lon: -32.42 },
  "America/Argentina/Buenos_Aires": { lat: -34.6, lon: -58.38 },
  "America/Montevideo": { lat: -34.9, lon: -56.16 },
  "America/Santiago": { lat: -33.45, lon: -70.67 },
  "America/Lima": { lat: -12.05, lon: -77.04 },
  "America/Bogota": { lat: 4.71, lon: -74.07 },
  "America/Mexico_City": { lat: 19.43, lon: -99.13 },
  "America/New_York": { lat: 40.71, lon: -74.01 },
  "America/Chicago": { lat: 41.88, lon: -87.63 },
  "America/Denver": { lat: 39.74, lon: -104.99 },
  "America/Los_Angeles": { lat: 34.05, lon: -118.24 },
  "Europe/Lisbon": { lat: 38.72, lon: -9.14 },
  "Europe/London": { lat: 51.51, lon: -0.13 },
  "Europe/Madrid": { lat: 40.42, lon: -3.7 },
  "Europe/Paris": { lat: 48.86, lon: 2.35 },
  "Europe/Berlin": { lat: 52.52, lon: 13.4 },
  "Europe/Rome": { lat: 41.9, lon: 12.5 },
  "Europe/Amsterdam": { lat: 52.37, lon: 4.9 },
  "Europe/Dublin": { lat: 53.35, lon: -6.26 },
  "Europe/Moscow": { lat: 55.76, lon: 37.62 },
  "America/Toronto": { lat: 43.65, lon: -79.38 },
  "America/Vancouver": { lat: 49.28, lon: -123.12 },
  "America/Caracas": { lat: 10.48, lon: -66.9 },
  "America/Asuncion": { lat: -25.26, lon: -57.58 },
  "America/La_Paz": { lat: -16.5, lon: -68.15 },
  "Africa/Johannesburg": { lat: -26.2, lon: 28.05 },
  "Africa/Lagos": { lat: 6.52, lon: 3.38 },
  "Africa/Luanda": { lat: -8.84, lon: 13.23 },
  "Africa/Maputo": { lat: -25.97, lon: 32.57 },
  "Asia/Dubai": { lat: 25.2, lon: 55.27 },
  "Asia/Kolkata": { lat: 22.57, lon: 88.36 },
  "Asia/Shanghai": { lat: 31.23, lon: 121.47 },
  "Asia/Singapore": { lat: 1.35, lon: 103.82 },
  "Asia/Tokyo": { lat: 35.68, lon: 139.69 },
  "Australia/Sydney": { lat: -33.87, lon: 151.21 },
  "Australia/Melbourne": { lat: -37.81, lon: 144.96 },
  "Australia/Perth": { lat: -31.95, lon: 115.86 },
  "Pacific/Auckland": { lat: -36.85, lon: 174.76 },
};

/** Fuso desconhecido: uma latitude típica da região (as Américas vão do Canadá à Patagônia). */
const REGIONS: Record<string, number> = { Europe: 48, Asia: 30, Australia: -30, Pacific: -15, Atlantic: 35 };

/**
 * Lugar aproximado: a cidade do fuso, se conhecida; senão a latitude típica da região (ou o
 * equador), na longitude do deslocamento padrão (minutos de UTC menos a hora local, sem o
 * horário de verão).
 */
export function placeFromTimeZone(timeZone: string | undefined, offsetMinutes: number): Place {
  const known = timeZone ? zonePlace(timeZone) : undefined;
  if (known) return known;
  const region = timeZone?.split("/")[0] ?? "";
  return { lat: REGIONS[region] ?? 0, lon: -offsetMinutes / 4 || 0 };
}

/** Nome do fuso como o navegador o devolve (o V8 dá os antigos: `Asia/Calcutta`, `America/Buenos_Aires`). */
function canonicalZone(zone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return zone;
  }
}

let canonicalZones: Map<string, Place> | null = null;

/** Cidade do fuso pelo nome atual ou por qualquer apelido dele que o navegador conheça. */
function zonePlace(zone: string): Place | undefined {
  if (ZONES[zone]) return ZONES[zone];
  canonicalZones ??= new Map(Object.entries(ZONES).map(([name, place]) => [canonicalZone(name), place]));
  return canonicalZones.get(canonicalZone(zone));
}

/** O lugar de quem visita pelo fuso do navegador (sem pedir localização). */
export function visitorPlace(): Place {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // O deslocamento padrão, sem o horário de verão (o maior dos dois do ano).
  const year = new Date().getFullYear();
  const standard = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  return placeFromTimeZone(zone, standard);
}

/** Hora sideral local (rad) num instante (ms desde 1970) e longitude (graus, leste +). */
export function siderealTime(ms: number, lon: number): number {
  const days = ms / 86_400_000 + 2440587.5 - 2451545;
  const degrees = 280.46061837 + 360.98564736629 * days + lon;
  return (((degrees % 360) + 360) % 360) * DEGREE;
}

/** Direção de uma estrela (ascensão reta e declinação em rad). */
export function equatorial(ra: number, dec: number): Vec3 {
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
}

/**
 * Base que leva direções do catálogo para a vista de quem está deitado olhando o zênite,
 * com a cabeça para o norte (o norte no alto da tela, o leste à esquerda). `pan` (rad)
 * inclina a vista para o sul.
 */
export function skyBasis(lat: number, lst: number, pan: number): Basis {
  const phi = lat * DEGREE;
  const [sinT, cosT, sinP, cosP] = [Math.sin(lst), Math.cos(lst), Math.sin(phi), Math.cos(phi)];
  const east: Vec3 = [-sinT, cosT, 0];
  const north: Vec3 = [-cosT * sinP, -sinT * sinP, cosP];
  const up: Vec3 = [cosT * cosP, sinT * cosP, sinP];
  const [s, c] = [Math.sin(pan), Math.cos(pan)];
  return [
    [-east[0], -east[1], -east[2]],
    [north[0] * c + up[0] * s, north[1] * c + up[1] * s, north[2] * c + up[2] * s],
    [up[0] * c - north[0] * s, up[1] * c - north[1] * s, up[2] * c - north[2] * s],
  ];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Na base da vista. */
export function toView(direction: Vec3, basis: Basis): Vec3 {
  return [dot(basis[0], direction), dot(basis[1], direction), dot(basis[2], direction)];
}

/** O zênite na base da vista inclinada por `pan`. */
export function zenithInView(pan: number): Vec3 {
  return [0, Math.sin(pan), Math.cos(pan)];
}

/** Seno da altura sobre o horizonte (1 no zênite, negativa abaixo do chão). */
export function altitude(direction: Vec3, basis: Basis, pan = 0): number {
  return dot(toView(direction, basis), zenithInView(pan));
}

/** Projeção estereográfica a partir do centro da vista: px (y para cima) com `scale` px por unidade. */
export function project(direction: Vec3, basis: Basis, scale: number): { x: number; y: number } {
  const [x, y, z] = toView(direction, basis);
  const k = (2 * scale) / Math.max(1 + z, 1e-6);
  return { x: x * k, y: y * k };
}


const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Um corpo redondo no céu visto de frente (a Lua), no ponto `body` (direção no catálogo).
 * Devolve a luz de `sun` no quadro do disco na tela (x direita, y cima, z para quem olha) e as
 * linhas que levam esse quadro ao do corpo (x para a Terra, y leste, z norte, com o norte pela
 * direção `pole`). Direita e cima na tela são as direções que a projeção estereográfica leva
 * para lá (ela conserva ângulos). O leste sai do produto vetorial no catálogo: a base da vista
 * é espelhada (o céu é visto por dentro) e trocaria o lado.
 */
export function discFrame(body: Vec3, sun: Vec3, pole: Vec3, basis: Basis): { light: Vec3; rows: Basis } {
  const m = toView(body, basis);
  const k = 1 / Math.max(1 + m[2], 1e-6);
  const [ux, uy] = [m[0] * k, m[1] * k];
  const d = 1 + ux * ux + uy * uy;
  const right: Vec3 = [(d - 2 * ux * ux) / d, (-2 * ux * uy) / d, (-2 * ux) / d];
  const up: Vec3 = [(-2 * ux * uy) / d, (d - 2 * uy * uy) / d, (-2 * uy) / d];
  const s = toView(sun, basis);
  const light: Vec3 = [dot(right, s), dot(up, s), -dot(m, s)];
  const along = dot(pole, body);
  const raw: Vec3 = [pole[0] - along * body[0], pole[1] - along * body[1], pole[2] - along * body[2]];
  const length = Math.hypot(...raw) || 1;
  const northSky: Vec3 = [raw[0] / length, raw[1] / length, raw[2] / length];
  const north = toView(northSky, basis);
  const east = toView(cross(body, northSky), basis);
  return {
    light,
    rows: [
      [0, 0, 1],
      [dot(right, east), dot(up, east), 0],
      [dot(right, north), dot(up, north), 0],
    ],
  };
}
