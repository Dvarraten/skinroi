const colors = require('tailwindcss/colors');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  // No safelist: every class is written out in full somewhere in src (themes.js
  // included), so Tailwind finds it. A pattern safelist also generates each
  // colour in every opacity, which once made this file 1 MB.
  theme: {
    extend: {
      colors: {
        // The UI is neutral grey: every `slate-*` class resolves to zinc, so
        // older components match the monochrome themes without edits.
        slate: colors.zinc,
        bg: {
          base: '#09090b',
          card: '#111113',
          panel: '#0d0d0f',
          input: '#151518',
          hover: '#1b1b1f',
        },
        border: { DEFAULT: '#1f1f23', subtle: '#17171a' },
        accent: '#fafafa',
        profit: '#22c55e',
        loss: '#ef4444',
        warn: '#f59e0b',
      },
      // Corners and fonts differ per theme: the values are in index.css.
      borderRadius: {
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      // Strong ease-out for UI feedback; `transition` without a duration
      // class gets 160ms on this curve instead of Tailwind's softer default.
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.23, 1, 0.32, 1)',
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
      },
      transitionDuration: { DEFAULT: '160ms' },
      fontFamily: {
        sans: ['var(--font-ui)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-numbers)', 'monospace'],
      },
    },
  },
  plugins: [],
};
