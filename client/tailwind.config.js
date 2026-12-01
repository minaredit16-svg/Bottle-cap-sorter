export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: { mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"] },
      colors: { panel: "#161a20", base: "#0d0f12", edge: "#262c35" },
    },
  },
  plugins: [],
};
