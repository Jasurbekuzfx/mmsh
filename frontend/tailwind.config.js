/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#6335F5',
          deep: '#4820D8',
          lavender: '#F2EFFF',
          bg: '#F8F8FF',
          mint: '#20D997',
          dark: '#17143D',
          secondary: '#77749A',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        venus: '0 10px 30px -10px rgba(99, 53, 245, 0.12), 0 4px 12px -4px rgba(23, 20, 61, 0.05)',
        'venus-lg': '0 20px 45px -15px rgba(99, 53, 245, 0.18), 0 8px 20px -8px rgba(23, 20, 61, 0.06)',
        'purple-glow': '0 10px 25px -5px rgba(99, 53, 245, 0.42)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
