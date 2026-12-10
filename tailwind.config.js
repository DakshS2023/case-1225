/** @type {import('tailwindcss').Config} */
// Token names are kept from v1 so existing screens re-skin automatically;
// the values are now a Christmas-evening palette.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0F2119', // night pine (page background)
        navy: '#173024', // card
        navy2: '#1F3B2D', // raised card
        line: '#3D5440', // hairlines
        signal: '#DDBF7E', // champagne gold (primary accent)
        steel: '#BCB29C', // muted warm text
        paper: '#F8F2E6', // warm cream text
        amber: '#E8C66E', // candle gold
        crit: '#C8505E', // berry red (readable on green)
        berry: '#7C1D2B', // burgundy fills
        cream: '#F6EEDC', // stationery card
        pine: '#1B3326', // dark text on cream
        snow: '#FBFAF6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
