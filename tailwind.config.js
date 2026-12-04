/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff8ff',
          100: '#dbeefe',
          200: '#bfe3fe',
          300: '#93d2fd',
          400: '#60b8fa',
          500: '#3b9df6',
          600: '#208aef',
          700: '#1a6fdc',
          800: '#1c5ab2',
          900: '#1d4e8c',
          950: '#16305a',
        },
      },
    },
  },
  plugins: [],
};
