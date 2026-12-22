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
    text: '#F2F7FC',
    tint: '#43D8EA',

    // Core surfaces
    background: '#0A101C',
    foreground: '#F2F7FC',

    // Cards / elevated surfaces
    card: '#182334',
    cardForeground: '#F2F7FC',

    // Primary action color (buttons, links, active states)
    primary: '#43D8EA',
    primaryForeground: '#06131B',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#202D40',
    secondaryForeground: '#F2F7FC',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#253247',
    mutedForeground: '#9AAABD',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#43D8EA',
    accentForeground: '#06131B',

    // Destructive actions (delete, error states)
    destructive: '#FF647C',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#35445A',
    input: '#35445A',
  },

  dark: {
    text: '#F2F7FC', tint: '#43D8EA', background: '#0A101C', foreground: '#F2F7FC',
    card: '#182334', cardForeground: '#F2F7FC', primary: '#43D8EA', primaryForeground: '#06131B',
    secondary: '#202D40', secondaryForeground: '#F2F7FC', muted: '#253247', mutedForeground: '#9AAABD',
    accent: '#43D8EA', accentForeground: '#06131B', destructive: '#FF647C', destructiveForeground: '#FFFFFF',
    border: '#35445A', input: '#35445A',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 12,
};

export default colors;
