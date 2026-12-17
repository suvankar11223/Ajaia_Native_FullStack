/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#FAF8F3',
        surface: '#FFFFFF',
        sidebar: '#F3F0E8',
        hover: '#EBE7DB',
        line: { DEFAULT: '#E7E2D6', strong: '#D6CFBC', dashed: '#C9C1AA' },
        ink: { DEFAULT: '#1A1A17', body: '#26241F', 2: '#3B3932' },
        muted: '#6B675E',
        placeholder: '#76726A',
        accent: { DEFAULT: '#1F4A3D', hover: '#18392F', tint: '#E1EAE4' },
        danger: { DEFAULT: '#9B2C2C', tint: '#F6E9E6' },
      },
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        sm: '6px',
        md: '8px',
        lg: '12px',
      },
    },
  },
  plugins: [],
}