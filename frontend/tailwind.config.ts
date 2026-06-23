import type { Config } from "tailwindcss";


const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        civic: {
          bg: "var(--color-app-bg)",
          sidebar: "var(--color-sidebar)",
          panel: "var(--color-panel)",
          border: "var(--color-border)",
          text: "var(--color-text)",
          muted: "var(--color-muted)",
          accent: "var(--color-accent)",
          teal: "var(--color-teal)",
          amber: "var(--color-amber)",
          red: "var(--color-red)",
          green: "var(--color-green)",
        },
      },
      boxShadow: {
        panel: "0 16px 45px rgba(18, 33, 45, 0.08)",
      },
      borderRadius: {
        panel: "24px",
      },
      fontFamily: {
        display: ["Manrope", "Segoe UI", "sans-serif"],
        body: ["Source Sans 3", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};


export default config;
