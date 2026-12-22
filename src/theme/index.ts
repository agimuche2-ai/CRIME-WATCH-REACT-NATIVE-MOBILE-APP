// Core tactical dark safety palette — ported 1:1 from Android Color.kt / Theme.kt / Type.kt

export const Colors = {
  midnightNavy: '#0B1320',
  deepSlate: '#111C2D',
  elevatedSlate: '#18263B',
  slateBorder: '#263850',
  outlineSubtle: '#1E2E45',
  slateMuted: '#64748B',
  slateSubtle: '#94A3B8',
  offWhite: '#F1F5F9',
  pureWhite: '#FFFFFF',

  emeraldSafe: '#10B981',
  emeraldDeep: '#059669',
  emeraldContainer: '#0B2E26',
  emeraldBright: '#34D399',

  amberWarning: '#F59E0B',
  amberContainer: '#332208',
  amberBright: '#FBBF24',

  sosCrimson: '#EF4444',
  sosDeep: '#B91C1C',
  sosContainer: '#381216',
  sosBright: '#F87171',

  discreetSurface: '#05080D',
  discreetOnSurface: '#475569',
  infoBlue: '#38BDF8',
  infoContainer: '#0C2A3E',
} as const;

export const Fonts = {
  spaceGrotesk: 'SpaceGrotesk',
  inter: 'Inter',
  jetbrainsMono: 'JetBrainsMono',
} as const;

export const Radii = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const Typography = {
  displayLarge: {
    fontFamily: Fonts.spaceGrotesk,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
  },
  displaySmall: {
    fontFamily: Fonts.spaceGrotesk,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700' as const,
    letterSpacing: -0.25,
  },
  headlineMedium: {
    fontFamily: Fonts.spaceGrotesk,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600' as const,
  },
  headlineSmall: {
    fontFamily: Fonts.spaceGrotesk,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600' as const,
  },
  titleMedium: {
    fontFamily: Fonts.inter,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: 0.1,
  },
  titleSmall: {
    fontFamily: Fonts.inter,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as const,
    letterSpacing: 0.1,
  },
  bodyLarge: {
    fontFamily: Fonts.inter,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400' as const,
  },
  bodyMedium: {
    fontFamily: Fonts.inter,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  bodySmall: {
    fontFamily: Fonts.inter,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '400' as const,
  },
  labelLarge: {
    fontFamily: Fonts.inter,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as const,
    letterSpacing: 0.1,
  },
  labelMedium: {
    fontFamily: Fonts.jetbrainsMono,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500' as const,
    letterSpacing: 0.3,
  },
  labelSmall: {
    fontFamily: Fonts.jetbrainsMono,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500' as const,
    letterSpacing: 0.4,
  },
} as const;
