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
    text: '#FFFFFF',
    tint: '#FF2D3D',

    // Core surfaces
    background: '#0B0E24',
    foreground: '#FFFFFF',

    // Cards / elevated surfaces
    card: '#151A3A',
    cardForeground: '#FFFFFF',

    // Primary action color (buttons, links, active states)
    primary: '#FF2D3D',
    primaryForeground: '#FFFFFF',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#222850',
    secondaryForeground: '#FFFFFF',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#1B2044',
    mutedForeground: '#AEB4C8',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#FF2D3D',
    accentForeground: '#FFFFFF',

    // Destructive actions (delete, error states)
    destructive: '#FF647C',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#2A3052',
    input: '#2A3052',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 16,
};

export default colors;
