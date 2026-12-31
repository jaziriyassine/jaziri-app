/** Deep Navy & Brushed Gold. Gold marks focus and selection; `live` is only for on-air state. */
const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#ECEAE4',
    tint: '#D4AF37',

    // Core surfaces
    background: '#070B14',
    foreground: '#ECEAE4',

    // Cards / elevated surfaces
    card: '#0C1322',
    cardForeground: '#ECEAE4',

    // Primary action color (buttons, links, active states)
    primary: '#D4AF37',
    primaryForeground: '#070B14',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#121B2E',
    secondaryForeground: '#ECEAE4',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#121B2E',
    mutedForeground: '#9AA5B8',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#C8A24A',
    accentForeground: '#070B14',

    // Destructive actions (delete, error states)
    live: '#D9606B',
    destructive: '#E0707A',
    destructiveForeground: '#070B14',

    // Borders and input outlines
    border: '#222D43',
    input: '#222D43',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 10,
};

export default colors;
