/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          primary: '#F8FAFC',   // Clean soft light slate dashboard background
          sidebar: '#FFFFFF',   // Crisp white sidebar
          card: '#FFFFFF',      // Pure white card background
          elevated: '#F1F5F9',  // Subtle light grey/blue elevation
          hover: '#E2E8F0',     // Gentle hover state
        },
        border: {
          DEFAULT: '#E2E8F0',   // Light border
          subtle: '#F1F5F9',
          accent: '#2563EB',    // Soft professional blue
        },
        accent: {
          cyan: '#0284C7',      // Accessible sky/blue
          'cyan-dark': '#0369A1',
          green: '#059669',     // Emerald 600
          amber: '#D97706',     // Amber 600
          red: '#DC2626',       // Red 600
          blue: '#2563EB',      // Royal Blue 600
        },
        text: {
          primary: '#0F172A',   // Slate 900 - dark navy / charcoal for high readability
          secondary: '#475569', // Slate 600 - readable secondary text
          muted: '#94A3B8',     // Slate 400 - subtle text
        },
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        DEFAULT: '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.08)',
        md: '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.08)',
        lg: '0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.08)',
        glow: '0 4px 14px 0 rgba(37, 99, 235, 0.15)',
        'glow-green': '0 4px 14px 0 rgba(16, 185, 129, 0.15)',
        'glow-red': '0 4px 14px 0 rgba(239, 68, 68, 0.15)',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
