/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        hyundai: {
          navy: "#002C5F",
          deep: "#001E42",
          sky: "#00AAD2",
          ice: "#E6F4FA",
          sand: "#F6F3F2",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};
