import { ImageResponse } from "next/og";

export const alt = "Thiago Souza, desenvolvedor full stack";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#0B0B0A";
const PAPER = "#EDEAE3";
const MUTED = "#9A968D";
const SIGNAL = "#FF5A1F";

// Pontos espalhados lembram as partículas do site; posições fixas, imagem estável.
const DOTS = Array.from({ length: 140 }, (_, i) => ({
  x: 640 + ((i * 137) % 520),
  y: 40 + ((i * 89) % 540),
  r: 2 + (i % 3),
  accent: i % 17 === 0,
}));

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: INK,
          color: PAPER,
          position: "relative",
        }}
      >
        {DOTS.map((dot, index) => (
          <div
            key={index}
            style={{
              position: "absolute",
              left: dot.x,
              top: dot.y,
              width: dot.r,
              height: dot.r,
              borderRadius: dot.r,
              background: dot.accent ? SIGNAL : PAPER,
              opacity: dot.accent ? 0.9 : 0.35,
            }}
          />
        ))}
        <div style={{ display: "flex", fontSize: 26, color: MUTED, letterSpacing: 4 }}>
          THIGASDEV.VERCEL.APP
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 132, fontWeight: 700, letterSpacing: -6, lineHeight: 0.95 }}>
            Thiago Souza
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 40, color: SIGNAL }}>
            Desenvolvedor full stack
          </div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 28, color: MUTED }}>
            Next.js · React · NestJS · Spring Boot · MySQL · PostgreSQL
          </div>
        </div>
      </div>
    ),
    size,
  );
}
