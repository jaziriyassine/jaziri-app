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
    text: '#EFFAF8',
    tint: '#35D6B5',

    // Core surfaces
    background: '#05131A',
    foreground: '#EFFAF8',

    // Cards / elevated surfaces
    card: '#0C212B',
    cardForeground: '#EFFAF8',

    // Primary action color (buttons, links, active states)
    primary: '#35D6B5',
    primaryForeground: '#032019',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#143140',
    secondaryForeground: '#EFFAF8',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#102A36',
    mutedForeground: '#8FB0B8',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#35D6B5',
    accentForeground: '#032019',

    // Destructive actions (delete, error states)
    destructive: '#FF647C',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#1D4050',
    input: '#1D4050',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 16,
};

export default colors;
