/* GENERATO da scripts/build-tokens.mjs a partire da design-tokens/tokens.json. Non modificare a mano. */

export const colors = {
  "primary": "#005823",
  "on-primary": "#ffffff",
  "primary-container": "#137333",
  "on-primary-container": "#9bf5a6",
  "primary-fixed": "#9cf7a7",
  "primary-fixed-dim": "#81da8d",
  "inverse-primary": "#81da8d",
  "surface-tint": "#076d2e",
  "secondary": "#006e2c",
  "on-secondary": "#ffffff",
  "secondary-container": "#86f898",
  "on-secondary-container": "#00722f",
  "tertiary": "#00499d",
  "on-tertiary": "#ffffff",
  "tertiary-container": "#0060ca",
  "on-tertiary-container": "#d5e1ff",
  "error": "#ba1a1a",
  "on-error": "#ffffff",
  "error-container": "#ffdad6",
  "on-error-container": "#93000a",
  "background": "#f7f9ff",
  "on-background": "#181c20",
  "surface": "#f7f9ff",
  "surface-dim": "#d7dae0",
  "surface-bright": "#f7f9ff",
  "surface-container-lowest": "#ffffff",
  "surface-container-low": "#f1f4fa",
  "surface-container": "#ebeef4",
  "surface-container-high": "#e5e8ee",
  "surface-container-highest": "#dfe3e8",
  "surface-variant": "#dfe3e8",
  "on-surface": "#181c20",
  "on-surface-variant": "#3f493f",
  "outline": "#6f7a6e",
  "outline-variant": "#bfcabb",
  "inverse-surface": "#2d3135",
  "inverse-on-surface": "#eef1f7",
  "brand-forest": "#137333",
  "brand-emerald": "#34a853",
  "brand-mint-wash": "#e6f4ea",
  "brand-sky-wash": "#e8f0fe",
  "brand-info": "#1a73e8",
  "brand-neutral": "#5f6368",
  "brand-canvas": "#f8faf8",
  "status-submitted": "#1a73e8",
  "status-verified": "#0060ca",
  "status-in-progress": "#b26a00",
  "status-cleaned": "#137333",
  "status-closed": "#5f6368",
  "status-rejected": "#ba1a1a",
  "waste-plastic": "#f2b800",
  "waste-paper": "#1a73e8",
  "waste-glass": "#1e8e3e",
  "waste-metal": "#80868b",
  "waste-organic": "#8d6e63",
  "waste-residual": "#5f6368",
  "waste-bulky": "#7b1fa2",
  "waste-weee": "#00838f",
  "waste-tyres": "#37474f",
  "waste-construction": "#a1887f",
  "waste-hazardous": "#d93025",
  "waste-mixed": "#ef6c00",
  "waste-unknown": "#9aa0a6",
} as const;

/** Solo i colori del sistema Material (senza brand/status/waste). */
export const systemColors = {
  "primary": "#005823",
  "on-primary": "#ffffff",
  "primary-container": "#137333",
  "on-primary-container": "#9bf5a6",
  "primary-fixed": "#9cf7a7",
  "primary-fixed-dim": "#81da8d",
  "inverse-primary": "#81da8d",
  "surface-tint": "#076d2e",
  "secondary": "#006e2c",
  "on-secondary": "#ffffff",
  "secondary-container": "#86f898",
  "on-secondary-container": "#00722f",
  "tertiary": "#00499d",
  "on-tertiary": "#ffffff",
  "tertiary-container": "#0060ca",
  "on-tertiary-container": "#d5e1ff",
  "error": "#ba1a1a",
  "on-error": "#ffffff",
  "error-container": "#ffdad6",
  "on-error-container": "#93000a",
  "background": "#f7f9ff",
  "on-background": "#181c20",
  "surface": "#f7f9ff",
  "surface-dim": "#d7dae0",
  "surface-bright": "#f7f9ff",
  "surface-container-lowest": "#ffffff",
  "surface-container-low": "#f1f4fa",
  "surface-container": "#ebeef4",
  "surface-container-high": "#e5e8ee",
  "surface-container-highest": "#dfe3e8",
  "surface-variant": "#dfe3e8",
  "on-surface": "#181c20",
  "on-surface-variant": "#3f493f",
  "outline": "#6f7a6e",
  "outline-variant": "#bfcabb",
  "inverse-surface": "#2d3135",
  "inverse-on-surface": "#eef1f7",
} as const;

/** Colori per categoria di rifiuto (stessi valori di --color-waste-*). */
export const wasteColors = {
  "plastic": "#f2b800",
  "paper": "#1a73e8",
  "glass": "#1e8e3e",
  "metal": "#80868b",
  "organic": "#8d6e63",
  "residual": "#5f6368",
  "bulky": "#7b1fa2",
  "weee": "#00838f",
  "tyres": "#37474f",
  "construction": "#a1887f",
  "hazardous": "#d93025",
  "mixed": "#ef6c00",
  "unknown": "#9aa0a6",
} as const;

/** Colori per stato della segnalazione (stessi valori di --color-status-*). */
export const statusColors = {
  "submitted": "#1a73e8",
  "verified": "#0060ca",
  "in-progress": "#b26a00",
  "cleaned": "#137333",
  "closed": "#5f6368",
  "rejected": "#ba1a1a",
} as const;

export const brandColors = {
  "forest": "#137333",
  "emerald": "#34a853",
  "mint-wash": "#e6f4ea",
  "sky-wash": "#e8f0fe",
  "info": "#1a73e8",
  "neutral": "#5f6368",
  "canvas": "#f8faf8",
} as const;

export const fontFamilies = {
  "display": [
    "Bricolage Grotesque",
    "system-ui",
    "sans-serif"
  ],
  "body": [
    "Atkinson Hyperlegible Next",
    "system-ui",
    "sans-serif"
  ]
} as const;

export const typography = {
  "display-lg": {
    "fontFamily": "Bricolage Grotesque",
    "fontSizePx": 44,
    "lineHeightPx": 52,
    "fontWeight": 700,
    "letterSpacing": "-0.025em"
  },
  "headline-lg": {
    "fontFamily": "Bricolage Grotesque",
    "fontSizePx": 32,
    "lineHeightPx": 40,
    "fontWeight": 700,
    "letterSpacing": "-0.02em"
  },
  "headline-lg-mobile": {
    "fontFamily": "Bricolage Grotesque",
    "fontSizePx": 26,
    "lineHeightPx": 34,
    "fontWeight": 700,
    "letterSpacing": "-0.02em"
  },
  "headline-md": {
    "fontFamily": "Bricolage Grotesque",
    "fontSizePx": 24,
    "lineHeightPx": 32,
    "fontWeight": 600,
    "letterSpacing": "-0.015em"
  },
  "headline-sm": {
    "fontFamily": "Bricolage Grotesque",
    "fontSizePx": 20,
    "lineHeightPx": 28,
    "fontWeight": 600,
    "letterSpacing": "-0.01em"
  },
  "title-md": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 17,
    "lineHeightPx": 26,
    "fontWeight": 600,
    "letterSpacing": "-0.005em"
  },
  "title-sm": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 15,
    "lineHeightPx": 22,
    "fontWeight": 600,
    "letterSpacing": "-0.005em"
  },
  "body-lg": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 17,
    "lineHeightPx": 26,
    "fontWeight": 400,
    "letterSpacing": "-0.01em"
  },
  "body-md": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 15,
    "lineHeightPx": 22,
    "fontWeight": 400,
    "letterSpacing": "-0.01em"
  },
  "body-sm": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 13,
    "lineHeightPx": 18,
    "fontWeight": 400,
    "letterSpacing": "-0.005em"
  },
  "label-lg": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 15,
    "lineHeightPx": 20,
    "fontWeight": 600,
    "letterSpacing": "0"
  },
  "label-md": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 13,
    "lineHeightPx": 16,
    "fontWeight": 500,
    "letterSpacing": "0"
  },
  "label-sm": {
    "fontFamily": "Atkinson Hyperlegible Next",
    "fontSizePx": 12,
    "lineHeightPx": 16,
    "fontWeight": 600,
    "letterSpacing": "0"
  }
} as const;

export const spacing = {
  "space-xs": "0.25rem",
  "space-sm": "0.5rem",
  "space-md": "1rem",
  "space-lg": "1.5rem",
  "space-xl": "2rem",
  "margin": "1rem",
  "gutter": "1rem",
  "margin-tablet": "2rem",
  "gutter-tablet": "1.5rem",
  "margin-desktop": "3rem",
  "touch-target": "48px",
} as const;

export const radius = {
  "xs": "0.25rem",
  "sm": "0.5rem",
  "md": "1rem",
  "lg": "2rem",
  "xl": "3rem",
  "full": "9999px",
} as const;

export const glass = {
  "level-1": {
    "background": "rgba(255,255,255,0.65)",
    "blur": "12px",
    "stroke": "rgba(255,255,255,0.8)",
    "shadow": "0 4px 20px -2px rgba(19,115,51,0.04)"
  },
  "level-2": {
    "background": "rgba(255,255,255,0.85)",
    "blur": "20px",
    "stroke": "rgba(255,255,255,0.95)",
    "shadow": "0 8px 32px -4px rgba(15,81,50,0.08)"
  },
  "level-3": {
    "background": "rgba(255,255,255,0.92)",
    "blur": "28px",
    "stroke": "rgba(255,255,255,0.95)",
    "shadow": "0 16px 48px -8px rgba(11,21,14,0.12)"
  }
} as const;

export const motion = {
  "duration": {
    "fast": "150ms",
    "base": "250ms",
    "slow": "400ms"
  },
  "easing": {
    "standard": "cubic-bezier(0.2, 0, 0, 1)",
    "emphasized": "cubic-bezier(0.3, 0, 0, 1)"
  }
} as const;

export const breakpoints = {
  "tablet": "600px",
  "desktop": "1024px",
  "container-max": "1280px",
} as const;

export type ColorToken = keyof typeof colors;
export type WasteColorToken = keyof typeof wasteColors;
export type StatusColorToken = keyof typeof statusColors;
