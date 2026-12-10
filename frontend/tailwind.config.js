/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050A18",
          900: "#0B132B",
          850: "#0F1A36",
          800: "#152242",
          700: "#1F3260",
          600: "#2D4785"
        },
        detective: {
          blue: "#3B82F6",
          bright: "#60A5FA",
          cyan: "#38BDF8",
          emerald: "#10B981",
          amber: "#F59E0B",
          rose: "#F43F5E"
        }
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"]
      },
      boxShadow: {
        glow: "0 0 32px -8px rgba(59, 130, 246, 0.35)",
        card: "0 12px 30px -12px rgba(2, 6, 23, 0.7)"
      }
    }
  },
  plugins: []
};
