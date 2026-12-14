module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{html,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["SFMono-Regular", "Menlo", "mono"],
      },
    },
  },
  plugins: [],
}