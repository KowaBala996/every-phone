// Every size here is the whole screen in CSS pixels, upright, at the maker's default display size.
// It is not the number of physical pixels, and a visitor can change it: larger text or zoom makes it smaller.
// A model is listed only when one of these says its size. Sites that work it out from physical pixels often disagree.
export const SOURCES = {
  apple: 'Pixel sizes published by Apple, divided by the 2x or 3x scale of the screen. https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications',
  google: 'Device lists made by Google, in Android Studio and Chrome DevTools. Chrome rounds up, so 411.4 is 412. https://developer.chrome.com/docs/devtools/device-mode',
  measured: 'What browsers on these phones reported most often in real traffic, May 2026. https://deviceatlas.com/blog/viewport-resolution-diagonal-screen-size-and-dpi-most-popular-smartphones',
};

/**
 * One entry for each size, whatever the number of phones that have it. `dpr` is a fact about the device: pages are
 * always drawn at 2, because the layout does not depend on it and pictures at 3.75 would take much longer.
 * A size within 1 px in width and 8 px in height of another is left out (360 × 804 and 360 × 806 next to 360 × 800).
 */
export const DEVICES = [
  // Phones
  { name: 'iPhone SE (1st gen)', width: 320, height: 568, dpr: 2, source: 'apple', models: { apple: ['iPhone SE (1st gen)'] } },
  { name: 'Galaxy S24', width: 360, height: 780, dpr: 3, source: 'measured', models: { samsung: ['Galaxy S24'] } },
  { name: 'Common Android', width: 360, height: 800, dpr: 2, source: 'measured', models: { android: ['realme Note 50'] } },
  { name: 'Redmi 14C', width: 360, height: 820, dpr: 2, source: 'measured', models: { android: ['Redmi 14C'] } },
  { name: 'iPhone SE (3rd gen)', width: 375, height: 667, dpr: 2, source: 'apple', models: { apple: ['iPhone SE (2nd and 3rd gen)', 'iPhone 8', 'iPhone 7'] } },
  { name: 'iPhone 13 mini', width: 375, height: 812, dpr: 3, source: 'apple', models: { apple: ['iPhone 13 mini', 'iPhone 12 mini', 'iPhone 11 Pro', 'iPhone XS', 'iPhone X'] } },
  { name: 'Galaxy S25 Ultra', width: 384, height: 832, dpr: 2.8125, source: 'measured', models: { samsung: ['Galaxy S25 Ultra', 'Galaxy S24 Ultra', 'Galaxy A54'] } },
  { name: 'Galaxy A12', width: 385, height: 854, dpr: 1.875, source: 'measured', models: { samsung: ['Galaxy A12'] } },
  { name: 'iPhone 16e', width: 390, height: 844, dpr: 3, source: 'apple', models: { apple: ['iPhone 17e', 'iPhone 16e', 'iPhone 14', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 12', 'iPhone 12 Pro'] } },
  { name: 'iPhone 16', width: 393, height: 852, dpr: 3, source: 'apple', models: { apple: ['iPhone 16', 'iPhone 15', 'iPhone 15 Pro', 'iPhone 14 Pro'] } },
  { name: 'Redmi Note 13', width: 393, height: 873, dpr: 2.75, source: 'measured', models: { android: ['Redmi Note 13', 'Xiaomi Mi 11i', 'OPPO Reno7 Pro', 'realme C67'] } },
  { name: 'iPhone 17', width: 402, height: 874, dpr: 3, source: 'apple', models: { apple: ['iPhone 18 Pro', 'iPhone 17', 'iPhone 17 Pro', 'iPhone 16 Pro'] } },
  { name: 'Xiaomi 14T', width: 407, height: 905, dpr: 3, source: 'measured', models: { android: ['Xiaomi 14T', 'POCO X6 Pro'] } },
  { name: 'Pixel 7 Pro', width: 412, height: 892, dpr: 3.5, source: 'google', models: { google: ['Pixel 7 Pro', 'Pixel 6 Pro'] } },
  { name: 'Large Android', width: 412, height: 915, dpr: 2.625, source: 'google', models: { google: ['Pixel 8', 'Pixel 8a', 'Pixel 7', 'Pixel 7a', 'Pixel 6', 'Pixel 6a'], samsung: ['Galaxy S20 Ultra'], android: ['Moto G Play (2024)'] } },
  { name: 'Pixel 10', width: 412, height: 924, dpr: 2.625, source: 'google', models: { google: ['Pixel 10', 'Pixel 9', 'Pixel 9a'] } },
  { name: 'iPhone 11', width: 414, height: 896, dpr: 2, source: 'apple', models: { apple: ['iPhone 11', 'iPhone XR', 'iPhone 11 Pro Max', 'iPhone XS Max'] } },
  { name: 'iPhone Air', width: 420, height: 912, dpr: 3, source: 'apple', models: { apple: ['iPhone Air'] } },
  { name: 'Pixel 9 Pro', width: 427, height: 952, dpr: 3, source: 'google', models: { google: ['Pixel 9 Pro'] } },
  { name: 'iPhone 14 Plus', width: 428, height: 926, dpr: 3, source: 'apple', models: { apple: ['iPhone 14 Plus', 'iPhone 13 Pro Max', 'iPhone 12 Pro Max'] } },
  { name: 'iPhone 16 Plus', width: 430, height: 932, dpr: 3, source: 'apple', models: { apple: ['iPhone 16 Plus', 'iPhone 15 Plus', 'iPhone 15 Pro Max', 'iPhone 14 Pro Max'] } },
  { name: 'Moto G Stylus 5G (2024)', width: 432, height: 960, dpr: 2.5, source: 'measured', models: { android: ['Moto G Stylus 5G (2024)'] } },
  { name: 'iPhone 18 Pro Max', width: 440, height: 956, dpr: 3, source: 'apple', models: { apple: ['iPhone 18 Pro Max', 'iPhone 17 Pro Max', 'iPhone 16 Pro Max'] } },
  { name: 'Moto G Power (2025)', width: 444, height: 980, dpr: 2.4375, source: 'measured', models: { android: ['Moto G Power (2025)'] } },
  { name: 'Pixel 9 Pro XL', width: 448, height: 998, dpr: 3, source: 'measured', models: { google: ['Pixel 9 Pro XL', 'Pixel 8 Pro'] } },
  // Foldables
  { name: 'Galaxy Z Fold, closed', width: 344, height: 882, dpr: 2.625, source: 'google', fold: 'closed', models: { samsung: ['Galaxy Z Fold5'] } },
  { name: 'Pixel Fold, closed', width: 412, height: 797, dpr: 2.625, source: 'google', fold: 'closed', models: { google: ['Pixel Fold'] } },
  { name: 'iPhone Duo, closed', width: 466, height: 678, dpr: 3, source: 'apple', fold: 'closed', models: { apple: ['iPhone Duo'] } },
  { name: 'iPhone Duo, open', width: 669, height: 951, dpr: 3, source: 'apple', fold: 'open', models: { apple: ['iPhone Duo'] } },
  { name: 'Galaxy Z Fold, open', width: 690, height: 829, dpr: 2.625, source: 'google', fold: 'open', models: { samsung: ['Galaxy Z Fold5'] } },
  { name: 'Pixel Fold, open', width: 701, height: 842, dpr: 2.625, source: 'google', fold: 'open', models: { google: ['Pixel Fold'] } },
  // Tablets
  { name: 'Galaxy Tab S4', width: 712, height: 1138, dpr: 2.25, source: 'google', tablet: true, models: { samsung: ['Galaxy Tab S4'] } },
  { name: 'iPad mini', width: 744, height: 1133, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad mini (6th gen)', 'iPad mini (A17 Pro)'] } },
  { name: 'iPad mini (A20 Pro)', width: 756, height: 1158, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad mini (A20 Pro)'] } },
  { name: 'iPad (6th gen)', width: 768, height: 1024, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad (5th and 6th gen)', 'iPad mini (5th gen)'] } },
  { name: 'Android tablet', width: 800, height: 1280, dpr: 2, source: 'google', tablet: true, models: { google: ['Pixel Tablet'] } },
  { name: 'iPad (9th gen)', width: 810, height: 1080, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad (7th, 8th and 9th gen)'] } },
  { name: 'iPad', width: 820, height: 1180, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad (A16)', 'iPad (10th gen)', 'iPad Air 11-inch'] } },
  { name: 'iPad Pro 11-inch', width: 834, height: 1210, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad Pro 11-inch (M4, M5)'] } },
  { name: 'iPad Air 13-inch', width: 1024, height: 1366, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad Air 13-inch', 'iPad Pro 12.9-inch'] } },
  { name: 'iPad Pro 13-inch', width: 1032, height: 1376, dpr: 2, source: 'apple', tablet: true, models: { apple: ['iPad Pro 13-inch (M4, M5)'] } },
];

export const sizeOf = (screen) => `${screen.width}x${screen.height}`;
const upright = ({ name, width, height, tablet }) => ({ name, width, height, ...(tablet && { tablet }) });
const sideways = (device) => ({ ...upright(device), name: `${device.name}, sideways`, width: device.height, height: device.width });
const bothWays = (devices) => [...devices.map(upright), ...devices.map(sideways)];
const EVERY = bothWays(DEVICES);
const APPLE = new Set(bothWays(DEVICES.filter((d) => d.models.apple)).map(sizeOf));
const named = (sizes) => sizes.split(' ').map((size) => EVERY.find((s) => sizeOf(s) === size));

// The 15 screens every page is checked on: ten upright, five sideways. Few enough to be fast, and spread over every width.
export const SCREENS = named('320x568 344x882 360x800 375x667 390x844 402x874 412x915 440x956 466x678 669x951 568x320 667x375 800x360 874x402 951x669');

const phone = (...brands) => (d) => !d.tablet && brands.some((brand) => d.models[brand]);
/** The groups a command can ask for. Each one is checked upright and sideways. */
export const GROUPS = {
  apple: phone('apple'),
  samsung: phone('samsung'),
  google: phone('google'),
  android: phone('samsung', 'google', 'android'),
  foldables: (d) => !!d.fold,
  tablets: (d) => !!d.tablet,
  'all-devices': () => true,
};
export const screensOf = (group) => bothWays(DEVICES.filter(GROUPS[group]));
export const TABLETS = screensOf('tablets');

/**
 * The screens for the options of a command. Tablets are added to the 15; any other group is checked instead of them.
 * WebKit is the engine of Safari, so it gets only the sizes that Apple makes, unless sizes are asked for.
 */
export function chooseScreens({ screens, webkit, ...options } = {}) {
  const groups = Object.keys(GROUPS).filter((group) => options[group]);
  const other = webkit && groups.find((group) => ['samsung', 'google', 'android'].includes(group));
  if (other) throw new Error(`--webkit is for iPhones and iPads, so it does not go together with --${other}.`);
  const byApple = (list) => (webkit ? list.filter((s) => APPLE.has(sizeOf(s))) : list);
  const start = screens ? parseScreens(screens) : groups.some((group) => group !== 'tablets') ? [] : byApple(SCREENS);
  return [...new Map([...start, ...byApple(groups.flatMap(screensOf))].map((s) => [sizeOf(s), s])).values()];
}

/** Turns "320x568,375x667" into screens, using the built-in name when the size is a known one. */
export function parseScreens(text) {
  return text.split(',').map((part) => {
    const match = /^\s*(\d{2,4})x(\d{2,4})\s*$/i.exec(part);
    if (!match) throw new Error(`"${part.trim()}" is not a screen size. Write sizes like 320x568,375x667.`);
    const width = Number(match[1]);
    const height = Number(match[2]);
    return EVERY.find((s) => s.width === width && s.height === height) ?? { name: `${width} × ${height}`, width, height };
  });
}
