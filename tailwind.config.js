/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      colors: {
        app: "var(--bg-app)",
        panel: "var(--bg-panel)",
        modal: "var(--bg-modal)",
        surface: "var(--bg-surface)",
        hover: "var(--hover)",
        elevated: "var(--bg-elevated)",
        "elevated-2": "var(--bg-elevated-2)",
        subtle: "var(--border-subtle)",
        primary: "var(--text-primary)",
        muted: "var(--text-muted)",
        accent: "var(--accent)",
        "accent-soft": "var(--accent-soft)",
        "accent-ink": "var(--accent-ink)",
        "accent-strong": "var(--accent-strong)",
        danger: "var(--danger)",
      },
      // The fill accent is too pale for text, so text uses the stronger shade.
      textColor: { accent: "var(--accent-strong)" },
      borderColor: { accent: "var(--accent-strong)" },
      boxShadow: {
        soft: "0 8px 30px rgba(0,0,0,0.25)",
        dialog: "0 16px 56px rgba(0,0,0,0.32)",
      },
      borderRadius: {
        xl: "14px",
        "2xl": "20px",
      },
      keyframes: {
        "slide-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.97) translateY(4px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        shimmer: {
          "0%": { transform: "translateX(-120%) skewX(-12deg)" },
          "100%": { transform: "translateX(220%) skewX(-12deg)" },
        },
      },
      animation: {
        "slide-up": "slide-up 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both",
        "scale-in": "scale-in 140ms ease-out both",
        "fade-in": "fade-in 140ms ease-out both",
        shimmer: "shimmer 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
