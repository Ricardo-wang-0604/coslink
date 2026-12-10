/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#f6f7f9',
        card: '#ffffff',
        border: '#e6e8ec',
        text: {
          primary: '#16181d',
          secondary: '#5d6470',
          muted: '#9aa1ad',
        },
        accent: '#5b5bd6',
        success: '#1a9b6b',
        warning: '#c8811a',
        danger: '#d64545',
      },
      borderRadius: {
        card: '14px',
        input: '10px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,.06)',
      },
      fontSize: {
        body: ['15px', '1.6'],
      },
    },
  },
  plugins: [],
}
