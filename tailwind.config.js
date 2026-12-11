/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./public/index.html", "./public/app.js", "./public/data.js"],
  theme: {
    extend: {
      colors: {
        background: "#471D1F",
        foreground: "#32191D",
        surface: "#D7C6B4",
        "surface-hover": "#CBB6A1",
        border: "#B09D8F",
        "border-strong": "#6E534F",
        muted: "#471D1F",
        subtle: "#6E534F",
        primary: "#471D1F",
        "primary-foreground": "#EEE2D4"
      }
    }
  },
  plugins: []
};
