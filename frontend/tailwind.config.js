/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)'],
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      colors: {
        action: {
          DEFAULT: '#F05A28',
          hover: '#D94E1F',
          tint: '#FFF3EE',
        },
        darkSurface: '#2D2D3A',
        civic: {
          50: '#FFF3EE', 100: '#FFE0D4', 200: '#FFC2AD', 300: '#FF9B78', 400: '#F5764A',
          500: '#F05A28', 600: '#F05A28', 700: '#D94E1F', 800: '#B83E14', 900: '#8F2E0C',
        },
        ink: {
          0: '#FFFFFF', 10: '#F5F5F5', 20: '#E0E0E0', 30: '#C6C6C6', 40: '#9E9E9E',
          50: '#6B6B6B', 60: '#6B6B6B', 70: '#4A4A4A', 80: '#2D2D3A', 90: '#2D2D3A', 100: '#1A1A1A',
        },
        page: 'var(--bg-page)',
        surface: 'var(--bg-surface)',
        'surface-alt': 'var(--bg-surface-alt)',
        hover: 'var(--bg-hover)',
        selected: 'var(--bg-selected)',
        header: 'var(--bg-header)',
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        helper: 'var(--text-helper)',
        'on-accent': 'var(--text-on-accent)',
        'on-header': 'var(--text-on-header)',
        link: 'var(--text-link)',
        accent: { DEFAULT: 'var(--accent)', hover: 'var(--accent-hover)', active: 'var(--accent-active)', tint: 'var(--accent-tint)' },
        subtle: 'var(--border-subtle)',
        strong: 'var(--border-strong)',
        support: {
          error: 'var(--support-error)',
          success: 'var(--support-success)',
          warning: 'var(--support-warning)',
          info: 'var(--support-info)',
        },
        tag: {
          'gray-bg': '#E0E0E0',   'gray-fg': '#1A1A1A',
          'blue-bg': '#E6EFFB',   'blue-fg': '#1E40AF',
          'teal-bg': '#DFF6F4',   'teal-fg': '#0F5E59',
          'amber-bg': '#FEF3C7',  'amber-fg': '#78350F',
          'orange-bg': '#FFF3EE', 'orange-fg': '#B83E14',
          'purple-bg': '#F3E8FF', 'purple-fg': '#6B21A8',
          'green-bg': '#DCFCE7',  'green-fg': '#166534',
          'red-bg': '#FEE2E2',    'red-fg': '#991B1B',
        },
      },
      borderRadius: {
        control: 'var(--radius-control)',
        card: 'var(--radius-card)',
      },
      boxShadow: {
        float: 'var(--shadow-float)',
        overlay: 'var(--shadow-overlay)',
      },
      height: { control: 'var(--control-h)', 'control-dense': 'var(--control-h-dense)' },
      minHeight: { control: 'var(--control-h)' },
      zIndex: { sticky: '10', header: '40', dropdown: '50', drawer: '55', modal: '60', toast: '70', skip: '100' },
    },
  },
  plugins: [],
};
