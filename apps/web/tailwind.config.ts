/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#161412',
        espresso: {
          DEFAULT: '#2E1F18',
          deep: '#211611',
          soft: '#3B281E',
        },
        umber: {
          DEFAULT: '#4A3325',
          light: '#6B4A35',
          muted: '#5C4030',
        },
        olive: {
          DEFAULT: '#4F5D3A',
          deep: '#394429',
          light: '#6D7D54',
          tint: '#E8ECE0',
        },
        sand: {
          DEFAULT: '#F7F4EE',
          warm: '#EFE9DE',
          border: '#CFC4B2',
        },
      },
      fontFamily: {
        serif: ['Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        editorial: '0 8px 24px -8px rgba(22, 20, 18, 0.12)',
        elevated: '0 18px 40px -12px rgba(46, 31, 24, 0.22)',
      },
    },
  },
  plugins: [],
};
