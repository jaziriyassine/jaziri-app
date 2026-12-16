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
    text: '#F4F7FB',
    tint: '#4ED7DF',

    // Core surfaces
    background: '#080B16',
    foreground: '#F4F7FB',

    // Cards / elevated surfaces
    card: '#12192B',
    cardForeground: '#F4F7FB',

    // Primary action color (buttons, links, active states)
    primary: '#4ED7DF',
    primaryForeground: '#081018',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#202A42',
    secondaryForeground: '#F4F7FB',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#182238',
    mutedForeground: '#98A6BE',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#FF7B65',
    accentForeground: '#FFFFFF',

    // Destructive actions (delete, error states)
    destructive: '#FF647C',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#263452',
    input: '#263452',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 18,
};

export default colors;
