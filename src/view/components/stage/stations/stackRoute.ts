/**
 * Caminho de uma requisição pela pilha "Do pixel ao banco", em função da rolagem
 * (`param`, 0 a 4: a camada da vez). Nasce num cartão da tela, desce ao gateway da API,
 * sai por um serviço, cai numa linha da tabela, segue a relação até a outra, desce num
 * contêiner, passa pela seta e sobe ao globo. Coordenadas no plano de cada placa (x, z).
 */
export const ROUTES: readonly (readonly [number, number])[][] = [
  // Interface: do cartão da direita até o meio da tela.
  [
    [0.2, -0.06],
    [0, -0.06],
    [0, 0],
  ],
  // API: o gateway e o serviço de baixo.
  [
    [0, 0],
    [0.02, 0.2],
  ],
  // Dados: uma linha da tabela do meio, a relação até a da esquerda.
  [
    [0.02, 0.2],
    [0.02, 0.13],
    [-0.065, 0.12],
    [-0.07, 0.12],
    [-0.07, -0.06],
    [-0.145, -0.06],
    [-0.2, -0.06],
    [-0.2, -0.02],
  ],
  // Deploy: o contêiner, a seta e a base do globo.
  [
    [-0.2, -0.02],
    [-0.2, 0],
    [-0.04, 0],
    [0.07, 0],
    [0.22, 0],
  ],
];

/** Na vez de cada placa (0 a 1): quando o pacote começa e termina de andar nela. */
const WALK_START = 0.2;
const WALK_END = 0.85;
/** Até onde, na vez da placa seguinte, a descida vai. */
const LAND = 0.15;
const DROP = 1 - WALK_END + LAND;
/**
 * No deploy a caminhada acaba antes: depois vêm a subida até a Terra, que vira para a cidade
 * de quem visita enquanto a requisição anda, e a resposta indo até lá.
 */
const DEPLOY_WALK_END = 0.6;
const FOCUS_START = 0.35;
const LIFT_END = 0.72;
const REPLY_START = 0.74;
const REPLY_END = 0.97;

export type RoutePoint = {
  /** A placa de onde o pacote sai (ou onde anda). */
  plate: number;
  /** 0 a 1: a descida até a placa seguinte, pelo furo em (x, z). */
  drop: number;
  x: number;
  z: number;
  /** 0 a 1: a subida da última placa até o globo. */
  lift: number;
  /** 0 a 1: aparece no clique e some no ar. */
  fade: number;
};

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);
const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

/** Ponto a uma fração (0 a 1) do comprimento do caminho. */
function along(route: readonly (readonly [number, number])[], t: number): [number, number] {
  const lengths = route.slice(1).map(([x, z], index) => Math.hypot(x - route[index][0], z - route[index][1]));
  let left = t * lengths.reduce((sum, length) => sum + length, 0);
  for (const [index, length] of lengths.entries()) {
    if (left <= length || index === lengths.length - 1) {
      const k = length > 0 ? Math.min(left / length, 1) : 1;
      const [ax, az] = route[index];
      const [bx, bz] = route[index + 1];
      return [ax + (bx - ax) * k, az + (bz - az) * k];
    }
    left -= length;
  }
  const [x, z] = route[route.length - 1];
  return [x, z];
}

export function routeAt(param: number): RoutePoint {
  const last = ROUTES.length - 1;
  const p = Math.min(Math.max(param, 0), ROUTES.length);
  const plate = Math.min(Math.floor(p), last);
  const u = p - plate;
  // Começo da vez desta placa: ainda descendo da anterior.
  if (u < LAND && plate > 0) {
    const [x, z] = ROUTES[plate][0];
    return { plate: plate - 1, drop: (1 - WALK_END + u) / DROP, x, z, lift: 0, fade: 1 };
  }
  // Fim da vez: descendo para a seguinte.
  if (u > WALK_END && plate < last) {
    const [x, z] = ROUTES[plate][ROUTES[plate].length - 1];
    return { plate, drop: (u - WALK_END) / DROP, x, z, lift: 0, fade: 1 };
  }
  const [x, z] = along(ROUTES[plate], smoothstep(WALK_START, plate === last ? DEPLOY_WALK_END : WALK_END, u));
  const lift = plate === last ? smoothstep(DEPLOY_WALK_END, LIFT_END, u) : 0;
  const fade =
    plate === 0
      ? smoothstep(0.02, WALK_START, u)
      : plate === last
        ? 1 - smoothstep(LIFT_END - 0.05, REPLY_START, u)
        : 1;
  return { plate, drop: 0, x, z, lift, fade };
}

/** 0 a 1: a Terra vira para mostrar a cidade de quem visita, enquanto a requisição anda no deploy. */
export function globeFocus(param: number): number {
  const deploy = ROUTES.length - 1;
  return smoothstep(deploy + FOCUS_START, deploy + DEPLOY_WALK_END, param);
}

/** 0 a 1: a resposta indo pelo arco até a cidade, depois que a requisição some na Terra. */
export function replyAt(param: number): number {
  const deploy = ROUTES.length - 1;
  return smoothstep(deploy + REPLY_START, deploy + REPLY_END, param);
}

/**
 * Quanto cada placa acende (0 a 1) pela posição da rolagem: no clique, na primeira; na
 * chegada do pacote, nas outras. Parada ali, continua acesa.
 */
export function arrivals(param: number): number[] {
  return ROUTES.map((_, plate) => {
    const at = plate === 0 ? WALK_START : plate + LAND;
    const d = param - at;
    if (d < -0.05 || d > 0.6) return 0;
    return d < 0 ? smoothstep(-0.05, 0, d) : Math.exp(-d / 0.12);
  });
}
