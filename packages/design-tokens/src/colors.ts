export const colors = {
  // Brand palette (Botanical Forest)
  brand: {
    50: '#EAF5F0',
    100: '#D1EBDF',
    200: '#A4D7C0',
    300: '#6EBE9C',
    400: '#3D9F78',
    500: '#147A58',
    600: '#0F5C43', // Primary Roamly Botanical Forest
    700: '#0B4633',
    800: '#083527',
    900: '#06261C',
    950: '#031711',
  },
  // Accent palette (Sunlit Terracotta / Ochre)
  accent: {
    50: '#FBF1EB',
    100: '#F6DFD2',
    200: '#EDC0A7',
    300: '#E29C76',
    400: '#D58053',
    500: '#C86D3B',
    600: '#B0572A',
    700: '#8F421F',
    800: '#72351B',
    900: '#5C2C18',
  },
  // Warm editorial canvas & hairline tokens
  canvas: {
    bg: '#FAF8F5',
    paper: '#FFFFFF',
    sand: '#F3EFE9',
    hairline: '#E8E4DD',
    ink: '#16181D',
    mutedInk: '#5C616B',
    terracotta: '#C86D3B',
    terracottaSoft: '#FBF1EB',
  },
  // Neutrals / Slate
  neutral: {
    50: '#F8FAFC',
    100: '#F1F5F9',
    200: '#E2E8F0',
    300: '#CBD5E1',
    400: '#94A3B8',
    500: '#64748B',
    600: '#475569',
    700: '#334155',
    800: '#1E293B',
    900: '#0F172A',
    950: '#020617',
  },
  // Semantic status
  semantic: {
    success: '#16A34A',
    warning: '#D97706',
    error: '#DC2626',
    info: '#2563EB',
  },
  // Surface and text tokens
  light: {
    background: '#FFFFFF',
    foreground: '#0F172A',
    surface: '#F8FAFC',
    surfaceRaised: '#FFFFFF',
    border: '#E2E8F0',
    mutedText: '#64748B',
  },
  dark: {
    background: '#0E1114',
    foreground: '#F3EFE9',
    surface: '#181C21',
    surfaceRaised: '#232932',
    border: '#2A303A',
    mutedText: '#A3ABB8',
  },
} as const;
