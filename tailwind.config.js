/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#F0FAFF",
          100: "#DDF2FF",
          200: "#BCE7FF",
          300: "#8AD8FF",
          400: "#3FBEFF",
          500: "#00AAFF",
          600: "#008CFF",
          700: "#0070CC",
          800: "#005CAB",
        },
        ink: "#17212D",
        mist: "#EEF3FA",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Poppins", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
