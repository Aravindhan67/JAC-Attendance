/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F4F4F5',       // Crisp studio alabaster background
        surface: {
          DEFAULT: '#FFFFFF',    // Pure studio card surface
          elevated: '#FAFAFA',
          muted: '#F4F4F5',      // Zinc-100 muted fill for inputs & pills
        },
        borderWarm: {
          DEFAULT: '#E4E4E7',    // Crisp Zinc-200 hairline border
          subtle: '#F4F4F5',
          dark: '#D4D4D8',
        },
        forest: {
          DEFAULT: '#09090B',    // Obsidian Ink (JAC MediaLand logo black)
          hover: '#18181B',
          light: '#F4F4F5',
        },
        terracotta: {
          50: '#FAFAFA',
          100: '#F4F4F5',
          DEFAULT: '#18181B',    // Studio Charcoal / Obsidian primary action
          hover: '#27272A',
          dark: '#09090B',
        },
        charcoal: {
          DEFAULT: '#09090B',    // Deep Obsidian headings
          muted: '#52525B',      // Zinc-600 body text
          faint: '#71717A',      // Zinc-500 meta labels
        },
      },
      boxShadow: {
        'warm-sm': '0 1px 2px rgba(9, 9, 11, 0.05)',
        'warm-md': '0 4px 16px rgba(9, 9, 11, 0.06), 0 1px 3px rgba(9, 9, 11, 0.04)',
        'warm-lg': '0 14px 34px -6px rgba(9, 9, 11, 0.12), 0 4px 12px -2px rgba(9, 9, 11, 0.05)',
      },
    },
  },
  plugins: [],
}
