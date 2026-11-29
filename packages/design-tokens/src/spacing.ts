export const spacing = {
  0: '0',
  1: '0.25rem',  // 4px
  2: '0.5rem',   // 8px
  3: '0.75rem',  // 12px
  4: '1rem',     // 16px
  5: '1.25rem',  // 20px
  6: '1.5rem',   // 24px
  8: '2rem',     // 32px
  10: '2.5rem',  // 40px
  12: '3rem',    // 48px
  16: '4rem',    // 64px
  20: '5rem',    // 80px
  24: '6rem',    // 96px
} as const;

export const radii = {
  none: '0',
  sm: '0.25rem',  // 4px
  md: '0.375rem', // 6px
  lg: '0.5rem',   // 8px
  xl: '0.75rem',  // 12px
  '2xl': '1rem',  // 16px
  full: '9999px',
} as const;

export const shadows = {
  sm: '0 1px 2px 0 rgb(22 24 29 / 0.04)',
  md: '0 4px 12px -2px rgb(22 24 29 / 0.07), 0 2px 4px -2px rgb(22 24 29 / 0.04)',
  lg: '0 12px 28px -4px rgb(22 24 29 / 0.09), 0 4px 8px -4px rgb(22 24 29 / 0.04)',
  xl: '0 24px 40px -8px rgb(22 24 29 / 0.12), 0 8px 12px -6px rgb(22 24 29 / 0.05)',
} as const;

export const motion = {
  fast: '150ms',
  normal: '240ms',
  slow: '380ms',
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
} as const;

export const iconSizes = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;

export const glass = {
  nav: 'rgba(250, 248, 245, 0.85)',
  float: 'rgba(255, 255, 255, 0.82)',
  dark: 'rgba(15, 23, 42, 0.45)',
} as const;
