/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: {
          950: "#050b16",
          900: "#071120",
          850: "#0a1628",
          800: "#0c1b30",
          750: "#10223a",
          700: "#152b47",
          600: "#1d3a5c",
        },
        accent: {
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Cascadia Code", "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "0 18px 40px -24px rgba(0, 0, 0, 0.9), 0 1px 0 rgba(255,255,255,0.03) inset",
        glow: "0 0 24px rgba(34, 211, 238, 0.18)",
      },
      gridTemplateColumns: {
        dashboard: "280px minmax(0, 1fr)",
      },
      keyframes: {
        pulseSoft: {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        pulseSoft: "pulseSoft 2.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
