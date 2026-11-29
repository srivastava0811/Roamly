import type { Config } from 'tailwindcss';
import { colors } from '@roamly/design-tokens';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
      },
      colors: {
        brand: colors.brand,
        accent: colors.accent,
        neutral: colors.neutral,
        canvas: {
          DEFAULT: colors.canvas.bg,
          bg: colors.canvas.bg,
          paper: colors.canvas.paper,
          sand: colors.canvas.sand,
          stone: colors.canvas.hairline,
          ink: colors.canvas.ink,
          muted: colors.canvas.mutedInk,
          terracotta: colors.canvas.terracotta,
        },
      },
    },
  },
  plugins: [],
};

export default config;
