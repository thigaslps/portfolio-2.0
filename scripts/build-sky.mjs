/**
 * Gera `public/sky/sky.json`: as estrelas reais do céu de fundo e as constelações.
 *
 * Fonte: Yale Bright Star Catalogue, 5ª edição revisada (Hoffleit e Warren, 1991), de
 * domínio público: http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz (descompactado).
 * As figuras das constelações abaixo são nossas, pelos nomes de Bayer das estrelas.
 *
 * Uso: node scripts/build-sky.mjs caminho/para/bsc5.dat
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Estrelas até esta magnitude visual (as das figuras entram sempre). */
const MAX_MAGNITUDE = 5;

/** Nome em português e traços, cada um entre duas estrelas ("Alp Ori", "Alp1 Cru"). */
const FIGURES = [
  {
    name: "Órion",
    lines: [
      ["Lam Ori", "Alp Ori"], ["Lam Ori", "Gam Ori"], ["Alp Ori", "Gam Ori"], ["Alp Ori", "Zet Ori"],
      ["Gam Ori", "Del Ori"], ["Del Ori", "Eps Ori"], ["Eps Ori", "Zet Ori"], ["Zet Ori", "Kap Ori"],
      ["Del Ori", "Bet Ori"],
    ],
  },
  { name: "Cruzeiro do Sul", lines: [["Alp1 Cru", "Gam Cru"], ["Bet Cru", "Del Cru"]] },
  {
    name: "Escorpião",
    lines: [
      ["Pi Sco", "Del Sco"], ["Del Sco", "Bet1 Sco"], ["Del Sco", "Sig Sco"], ["Sig Sco", "Alp Sco"],
      ["Alp Sco", "Tau Sco"], ["Tau Sco", "Eps Sco"], ["Eps Sco", "Mu1 Sco"], ["Mu1 Sco", "Zet2 Sco"],
      ["Zet2 Sco", "Eta Sco"], ["Eta Sco", "The Sco"], ["The Sco", "Iot1 Sco"], ["Iot1 Sco", "Kap Sco"],
      ["Kap Sco", "Lam Sco"], ["Lam Sco", "Ups Sco"],
    ],
  },
  {
    name: "Ursa Maior",
    lines: [
      ["Alp UMa", "Bet UMa"], ["Bet UMa", "Gam UMa"], ["Gam UMa", "Del UMa"], ["Del UMa", "Alp UMa"],
      ["Del UMa", "Eps UMa"], ["Eps UMa", "Zet UMa"], ["Zet UMa", "Eta UMa"],
    ],
  },
  {
    name: "Ursa Menor",
    lines: [
      ["Alp UMi", "Del UMi"], ["Del UMi", "Eps UMi"], ["Eps UMi", "Zet UMi"], ["Zet UMi", "Bet UMi"],
      ["Bet UMi", "Gam UMi"], ["Gam UMi", "Eta UMi"], ["Eta UMi", "Zet UMi"],
    ],
  },
  { name: "Cassiopeia", lines: [["Bet Cas", "Alp Cas"], ["Alp Cas", "Gam Cas"], ["Gam Cas", "Del Cas"], ["Del Cas", "Eps Cas"]] },
  {
    name: "Cisne",
    lines: [["Alp Cyg", "Gam Cyg"], ["Gam Cyg", "Eta Cyg"], ["Eta Cyg", "Bet1 Cyg"], ["Del Cyg", "Gam Cyg"], ["Gam Cyg", "Eps Cyg"]],
  },
  {
    name: "Lira",
    lines: [["Alp Lyr", "Zet1 Lyr"], ["Zet1 Lyr", "Del2 Lyr"], ["Del2 Lyr", "Gam Lyr"], ["Gam Lyr", "Bet Lyr"], ["Bet Lyr", "Zet1 Lyr"]],
  },
  {
    name: "Leão",
    lines: [
      ["Alp Leo", "Eta Leo"], ["Eta Leo", "Gam1 Leo"], ["Gam1 Leo", "Zet Leo"], ["Zet Leo", "Mu Leo"],
      ["Mu Leo", "Eps Leo"], ["Gam1 Leo", "Del Leo"], ["Del Leo", "Bet Leo"], ["Bet Leo", "The Leo"],
      ["The Leo", "Alp Leo"],
    ],
  },
  {
    name: "Touro",
    lines: [["Gam Tau", "Alp Tau"], ["Alp Tau", "Zet Tau"], ["Gam Tau", "Del1 Tau"], ["Del1 Tau", "Eps Tau"], ["Eps Tau", "Bet Tau"]],
  },
  {
    name: "Gêmeos",
    lines: [
      ["Alp Gem", "Bet Gem"], ["Alp Gem", "Tau Gem"], ["Tau Gem", "Eps Gem"], ["Eps Gem", "Mu Gem"],
      ["Bet Gem", "Del Gem"], ["Del Gem", "Zet Gem"], ["Zet Gem", "Gam Gem"],
    ],
  },
  {
    name: "Sagitário",
    lines: [
      ["Gam2 Sgr", "Eps Sgr"], ["Eps Sgr", "Del Sgr"], ["Del Sgr", "Gam2 Sgr"], ["Del Sgr", "Lam Sgr"],
      ["Lam Sgr", "Phi Sgr"], ["Phi Sgr", "Del Sgr"], ["Phi Sgr", "Sig Sgr"], ["Sig Sgr", "Tau Sgr"],
      ["Tau Sgr", "Zet Sgr"], ["Zet Sgr", "Phi Sgr"], ["Zet Sgr", "Eps Sgr"],
    ],
  },
  { name: "Águia", lines: [["Gam Aql", "Alp Aql"], ["Alp Aql", "Bet Aql"], ["Alp Aql", "Del Aql"], ["Del Aql", "Lam Aql"], ["Del Aql", "Zet Aql"]] },
  { name: "Cão Maior", lines: [["Alp CMa", "Bet CMa"], ["Alp CMa", "Del CMa"], ["Del CMa", "Eps CMa"], ["Del CMa", "Eta CMa"]] },
];

const HOUR = Math.PI / 12;
const DEGREE = Math.PI / 180;
const round = (value, digits) => Number(value.toFixed(digits));

/** Uma linha do catálogo (colunas fixas) ou `null` sem posição ou brilho. */
function parse(row) {
  if (row.length < 110 || !row.slice(75, 77).trim()) return null;
  const magnitude = Number.parseFloat(row.slice(102, 107));
  if (Number.isNaN(magnitude)) return null;
  const ra = (Number(row.slice(75, 77)) + Number(row.slice(77, 79)) / 60 + Number(row.slice(79, 83)) / 3600) * HOUR;
  const sign = row[83] === "-" ? -1 : 1;
  const dec = sign * (Number(row.slice(84, 86)) + Number(row.slice(86, 88)) / 60 + Number(row.slice(88, 90)) / 3600) * DEGREE;
  const color = Number.parseFloat(row.slice(109, 114));
  const bayer = row.slice(7, 10).trim();
  const index = row.slice(10, 11).trim();
  const constellation = row.slice(11, 14).trim();
  return {
    ra,
    dec,
    magnitude,
    color: Number.isNaN(color) ? 0.6 : color,
    key: bayer && constellation ? `${bayer}${index} ${constellation}` : null,
  };
}

const source = process.argv[2];
if (!source) {
  console.error("Uso: node scripts/build-sky.mjs caminho/para/bsc5.dat");
  process.exit(1);
}
const catalog = readFileSync(source, "latin1").split("\n").map(parse).filter(Boolean);
// Nome repetido (estrela dupla): fica a mais brilhante.
const byKey = new Map();
for (const star of catalog) {
  if (star.key && !(byKey.get(star.key)?.magnitude <= star.magnitude)) byKey.set(star.key, star);
}

const wanted = new Set(FIGURES.flatMap((figure) => figure.lines.flat()));
for (const key of wanted) {
  if (!byKey.has(key)) throw new Error(`Estrela da figura fora do catálogo: ${key}`);
}
const stars = catalog
  .filter((star) => star.magnitude <= MAX_MAGNITUDE || (star.key && wanted.has(star.key)))
  .sort((a, b) => a.magnitude - b.magnitude);
const indexOf = new Map(stars.map((star, index) => [star, index]));

const sky = {
  source: "Yale Bright Star Catalogue, 5ª ed. revisada (domínio público)",
  /** Por estrela: ascensão reta e declinação (rad, J2000), magnitude e índice de cor B-V. */
  stars: stars.flatMap((star) => [round(star.ra, 4), round(star.dec, 4), round(star.magnitude, 2), round(star.color, 2)]),
  figures: FIGURES.map((figure) => ({
    name: figure.name,
    lines: figure.lines.flat().map((key) => indexOf.get(byKey.get(key))),
  })),
};

const target = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sky", "sky.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(sky));
console.log(`${stars.length} estrelas e ${FIGURES.length} figuras em ${target}`);
