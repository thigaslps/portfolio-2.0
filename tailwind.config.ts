import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/view/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        serif: ["var(--font-instrument)", "Georgia", "serif"],
        // Só na versão leve (/leve): a Anton do portfólio antigo, carregada na página dela.
        display: ["var(--font-anton)", "Impact", "sans-serif"],
      },
      colors: {
        ink: {
          DEFAULT: "#0B0B0A",
          2: "#131312",
          3: "#1C1B19",
        },
        paper: "#EDEAE3",
        muted: "#9A968D",
        line: "#2A2926",
        signal: "#FF5A1F",
        // Versão leve: o âmbar e o escuro do portfólio antigo, mais fundos e quentes.
        lite: {
          night: "#100F0D",
          "night-2": "#191714",
          "night-3": "#23201B",
          sand: "#F3EEE4",
          dust: "#A9A296",
          amber: "#F5A623",
          seam: "#2D2A24",
        },
      },
      transitionTimingFunction: {
        brand: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;
