import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "clamp(1rem, 3vw, 1.5rem)", screens: { "2xl": "1248px" } },
    extend: {
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        primary: { DEFAULT: token("primary"), foreground: token("primary-foreground"), deep: token("primary-deep") },
        secondary: { DEFAULT: token("secondary"), foreground: token("secondary-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        // One colour per kind of moment on the day line.
        line: {
          day: token("primary"),
          meal: token("line-meal"),
          nap: token("line-nap"),
          bathroom: token("line-bathroom"),
          photo: token("line-photo"),
          note: token("line-note"),
          incident: token("destructive"),
        },
      },
      // Radius says what a thing is: full = a choice, control = a button or field, panel = a floating surface.
      borderRadius: { control: "0.625rem", media: "0.75rem", panel: "1.25rem" },
      boxShadow: { panel: "0 1px 2px hsl(180 15% 13% / 0.06), 0 28px 64px -20px hsl(180 25% 20% / 0.28)" },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      spacing: { header: "4.5rem" },
      keyframes: { draw: { from: { strokeDashoffset: "1" }, to: { strokeDashoffset: "0" } } },
      animation: { draw: "draw 900ms cubic-bezier(0.3, 0, 0.2, 1) both" },
    },
  },
  plugins: [animate],
} satisfies Config;
