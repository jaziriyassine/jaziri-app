/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#F5F1EA',
    tint: '#E9B65C',

    // Core surfaces
    background: '#09090A',
    foreground: '#F5F1EA',

    // Cards / elevated surfaces
    card: '#151416',
    cardForeground: '#F5F1EA',

    // Primary action color (buttons, links, active states)
    primary: '#E9B65C',
    primaryForeground: '#17110A',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#222024',
    secondaryForeground: '#F5F1EA',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#1B1A1D',
    mutedForeground: '#A19C94',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#E9B65C',
    accentForeground: '#17110A',

    // Destructive actions (delete, error states)
    destructive: '#FF647C',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#2C2A2F',
    input: '#2C2A2F',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 12,
};

export default colors;
