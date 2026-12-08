/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}', './public/index.html'],
  theme: {
    extend: {
      // Ivory & Cobalt, the same values as mobile/src/theme/colors.ts.
      // Every colour on the site is named here.
      colors: {
        lovli: {
          bg: '#F7F5EF',
          surface: '#FFFFFF',
          brand: '#1746D1',
          'brand-pressed': '#1235A6',
          'brand-tint': '#E5EBFF',
          text: '#111827',
          'text-secondary': '#555B66',
          border: '#DDDCD6',
        },
      },
      // Font family names live here and in src/index.css, nowhere else.
      fontFamily: {
        display: ['"Fraunces 72pt"', 'Georgia', '"Times New Roman"', 'serif'],
        sans: [
          '"Plus Jakarta Sans"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
