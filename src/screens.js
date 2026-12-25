// The 15 screens every page is checked on: ten upright, five sideways. Sizes are CSS pixels.
export const SCREENS = [
  { name: 'iPhone SE (1st gen)', width: 320, height: 568 },
  { name: 'Galaxy Z Fold, closed', width: 344, height: 882 },
  { name: 'Common Android', width: 360, height: 800 },
  { name: 'iPhone SE (3rd gen)', width: 375, height: 667 },
  { name: 'iPhone 16e', width: 390, height: 844 },
  { name: 'iPhone 17', width: 402, height: 874 },
  { name: 'Large Android', width: 412, height: 915 },
  { name: 'iPhone 18 Pro Max', width: 440, height: 956 },
  { name: 'iPhone Duo, closed', width: 466, height: 678 },
  { name: 'Foldable, open', width: 669, height: 890 },
  { name: 'iPhone SE (1st gen), sideways', width: 568, height: 320 },
  { name: 'iPhone SE (3rd gen), sideways', width: 667, height: 375 },
  { name: 'Common Android, sideways', width: 800, height: 360 },
  { name: 'iPhone 17, sideways', width: 874, height: 402 },
  { name: 'iPhone Duo, open', width: 890, height: 626 },
];

// Added with --tablets.
export const TABLETS = [
  { name: 'iPad mini', width: 744, height: 1133, tablet: true },
  { name: 'Android tablet', width: 800, height: 1280, tablet: true },
  { name: 'iPad', width: 820, height: 1180, tablet: true },
  { name: 'iPad Pro 13-inch', width: 1032, height: 1376, tablet: true },
  { name: 'iPad mini, sideways', width: 1133, height: 744, tablet: true },
  { name: 'iPad Pro 13-inch, sideways', width: 1376, height: 1032, tablet: true },
];

/** Turns "320x568,375x667" into screens, using the built-in name when the size is a known one. */
export function parseScreens(text) {
  return text.split(',').map((part) => {
    const match = /^\s*(\d{2,4})x(\d{2,4})\s*$/i.exec(part);
    if (!match) throw new Error(`"${part.trim()}" is not a screen size. Write sizes like 320x568,375x667.`);
    const width = Number(match[1]);
    const height = Number(match[2]);
    return [...SCREENS, ...TABLETS].find((s) => s.width === width && s.height === height) ?? { name: `${width} × ${height}`, width, height };
  });
}
