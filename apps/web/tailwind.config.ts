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
          DEFAULT: '#6B4A35',
          light: '#8C6244',
          muted: '#A88972',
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
          border: '#DDD5C7',
        },
      },
      fontFamily: {
        serif: ['Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        editorial: '0 10px 30px -10px rgba(22, 20, 18, 0.12)',
        elevated: '0 20px 45px -15px rgba(46, 31, 24, 0.22)',
      },
    },
  },
  plugins: [],
};
