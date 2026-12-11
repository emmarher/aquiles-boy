/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['Fira Code', 'JetBrains Mono', 'monospace'],
      },
      colors: {
        surface: {
          base: '#0F0F11',
          card: '#1C1C1E',
          hover: '#2C2C2E',
          active: '#3A3A3C',
        },
        accent: {
          blue: '#3B82F6',
          green: '#10B981',
          red: '#EF4444',
          coral: '#e85a4f',
        }
      },
      borderRadius: {
        'card': '1rem',
        'pill': '9999px',
      }
    },
  },
  plugins: [require("daisyui")],
  daisyui: {
    themes: [
      {
        "aquiles-dark": {
          "primary": "#3B82F6",
          "secondary": "#e85a4f",
          "accent": "#10B981",
          "neutral": "#1C1C1E",
          "base-100": "#0F0F11",
          "base-200": "#1C1C1E",
          "base-300": "#2C2C2E",
          "base-content": "#FFFFFF",
          "info": "#3B82F6",
          "success": "#10B981",
          "warning": "#F59E0B",
          "error": "#EF4444",
          "--rounded-box": "1rem",
          "--rounded-btn": "0.5rem",
          "--rounded-badge": "1.9rem",
          "--animation-btn": "0.25s",
          "--animation-input": "0.2s",
          "--btn-focus-scale": "0.95",
          "--border-btn": "1px",
          "--tab-border": "1px",
          "--tab-radius": "0.5rem",
        },
      },
      "night", "dracula", "business"
    ],
  },
};
