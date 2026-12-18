/**
 * As duas faces do cartão do contato, desenhadas num canvas em canais separados que o shader
 * pinta: vermelho = texto claro, verde = texto apagado, azul = folha holográfica (a força).
 */

/** Proporção de cartão de crédito (ISO/IEC 7810 ID-1). */
export const CARD_ASPECT = 85.6 / 53.98;
export const FACE_WIDTH = 1024;
export const FACE_HEIGHT = Math.round(FACE_WIDTH / CARD_ASPECT);

export type CardFonts = { sans: string; mono: string; serif: string };

export type CardText = {
  /** Nome em duas partes: a segunda em serifa itálica (o destaque dos títulos do site). */
  first: string;
  last: string;
  role: string;
  email: string;
  /** Endereços curtos, sem protocolo. */
  links: string[];
  /** Domínio do site, em cima à esquerda e no verso. */
  site: string;
};

const PAPER = "rgb(255, 0, 0)";
const MUTED = "rgb(0, 255, 0)";
const foil = (strength: number) => `rgb(0, 0, ${Math.round(strength * 255)})`;
const MARGIN = 64;

/** "https://www.linkedin.com/in/x/" vira "linkedin.com/in/x". */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
}

/** Linhas de guilhoché (como em cédula): ondas em volta de um centro, cada uma deslocada. */
function rosette(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, lines: number, width: number) {
  context.lineWidth = width;
  // Elipses onduladas uma dentro da outra, do miolo à borda: sem anel vazio no meio (um miolo
  // sem linhas parecia um buraco no cartão).
  for (let k = 0; k < lines; k++) {
    const base = radius * (0.1 + (0.9 * k) / (lines - 1));
    context.beginPath();
    for (let i = 0; i <= 360; i++) {
      const angle = (i / 360) * Math.PI * 2;
      const r = base * (1 + 0.09 * Math.sin(angle * 7 + k * 0.85));
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r * 0.62;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }
}

/** O emblema da frente: o pulsar em folha (anéis de sinal, a estrela e o feixe). */
function emblem(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  context.strokeStyle = foil(1);
  context.fillStyle = foil(1);
  context.lineWidth = 3;
  for (const r of [0.42, 0.7, 1]) {
    context.beginPath();
    context.arc(cx, cy, radius * r, 0, Math.PI * 2);
    context.stroke();
  }
  context.beginPath();
  context.arc(cx, cy, radius * 0.16, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.translate(cx, cy);
  context.rotate(-0.5);
  context.beginPath();
  context.moveTo(-radius * 0.06, 0);
  context.lineTo(-radius * 0.22, -radius * 1.25);
  context.lineTo(radius * 0.22, -radius * 1.25);
  context.lineTo(radius * 0.06, 0);
  context.lineTo(radius * 0.22, radius * 1.25);
  context.lineTo(-radius * 0.22, radius * 1.25);
  context.closePath();
  context.globalAlpha = 0.55;
  context.fill();
  context.restore();
}

function text(context: CanvasRenderingContext2D, value: string, x: number, y: number, font: string, color: string, spacing = "0px") {
  context.font = font;
  context.fillStyle = color;
  // Sem suporte, a propriedade é ignorada.
  (context as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = spacing;
  context.fillText(value, x, y);
  (context as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";
  return context.measureText(value).width;
}

/** Frente: domínio, emblema, nome, função e contatos; um guilhoché fraco em folha por baixo. */
export function drawFront(context: CanvasRenderingContext2D, fonts: CardFonts, card: CardText) {
  const { width, height } = context.canvas;
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.textBaseline = "alphabetic";
  context.textAlign = "left";

  context.strokeStyle = foil(0.16);
  rosette(context, width * 0.78, height * 0.58, height * 0.5, 18, 1.5);

  text(context, card.site.toUpperCase(), MARGIN, MARGIN + 22, `500 24px ${fonts.mono}`, MUTED, "3px");
  emblem(context, width - MARGIN - 52, MARGIN + 52, 52);

  const nameY = height * 0.5;
  const first = text(context, card.first, MARGIN, nameY, `600 92px ${fonts.sans}`, PAPER, "-3px");
  text(context, card.last, MARGIN + first + 22, nameY, `italic 400 104px ${fonts.serif}`, PAPER);
  text(context, card.role, MARGIN, nameY + 62, `400 38px ${fonts.sans}`, MUTED);

  context.fillStyle = foil(0.9);
  context.fillRect(MARGIN, height - 172, width - MARGIN * 2, 2);

  text(context, card.email, MARGIN, height - 112, `500 30px ${fonts.mono}`, PAPER);
  text(context, card.links.join("   "), MARGIN, height - MARGIN, `400 26px ${fonts.mono}`, MUTED);
}

/** Verso: a folha inteira com o monograma vazado e o domínio embaixo. */
export function drawBack(context: CanvasRenderingContext2D, fonts: CardFonts, card: CardText) {
  const { width, height } = context.canvas;
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.fillStyle = foil(0.42);
  context.fillRect(0, 0, width, height);
  context.strokeStyle = foil(0.5);
  rosette(context, width / 2, height / 2, height * 0.62, 26, 2);

  const monogram = `${card.first[0] ?? ""}${card.last[0] ?? ""}`;
  context.font = `italic 400 340px ${fonts.serif}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  // Vazado: a folha sai onde fica o monograma (o vidro escuro aparece) e o contorno acende.
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillText(monogram, width / 2, height * 0.47);
  context.globalCompositeOperation = "lighter";
  context.strokeStyle = PAPER;
  context.lineWidth = 3;
  context.strokeText(monogram, width / 2, height * 0.47);

  context.textBaseline = "alphabetic";
  text(context, card.site.toUpperCase(), width / 2, height - MARGIN + 8, `500 24px ${fonts.mono}`, MUTED, "3px");
  context.textAlign = "left";
}
