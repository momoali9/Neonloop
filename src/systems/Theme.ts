export type Theme = {
  name: string;
  bg: number; ring: number; zone: number; pointer: number; good: number; bad: number; text: string;
};

// 10 fixed neon palettes, one per level (order matters)
const THEMES: Theme[] = [
  // 1. Monochrome
  { name:"Mono",    bg:0x0b0f12, ring:0xffffff, zone:0x00d1ff, pointer:0xffffff, good:0xb9ff39, bad:0xff5b5b, text:"#F2F2F2" },
  // 2. Violet
  { name:"Violet",  bg:0x0d0716, ring:0x8a7dff, zone:0xffdc5e, pointer:0xffffff, good:0x7dffb6, bad:0xff6d6d, text:"#E5D6FF" },
  // 3. Sunset
  { name:"Sunset",  bg:0x160b0b, ring:0xffb86c, zone:0xff1744, pointer:0xffffff, good:0x6cffcb, bad:0xff6a6a, text:"#FFD8AA" },
  // 4. Matrix
  { name:"Matrix",  bg:0x06100b, ring:0x5bff95, zone:0x00f6ff, pointer:0xffffff, good:0xaeff6c, bad:0xff6a6a, text:"#B7FFDA" },
  // 5. Citrus
  { name:"Citrus",  bg:0x0f0a04, ring:0xb9ff39, zone:0xff7e29, pointer:0xffffff, good:0xb9ff39, bad:0xff5b5b, text:"#FFE8B8" },
  // 6. Glacier
  { name:"Glacier", bg:0x070d19, ring:0x6cd4ff, zone:0xb56cff, pointer:0xffffff, good:0x9cffea, bad:0xff6a6a, text:"#D5F2FF" },
  // 7. Fuchsia
  { name:"Fuchsia", bg:0x120716, ring:0xff4fd8, zone:0x24ffd5, pointer:0xffffff, good:0xaef9e3, bad:0xff6a9f, text:"#FFD6F5" },
  // 8. Ember
  { name:"Ember",   bg:0x150909, ring:0xff6e3d, zone:0x44e9ff, pointer:0xffffff, good:0xffd36c, bad:0xff6a6a, text:"#FFD7C6" },
  // 9. Aurora
  { name:"Aurora",  bg:0x061417, ring:0x6cffb2, zone:0xbf63ff, pointer:0xffffff, good:0xd5ffea, bad:0xff6a6a, text:"#D8FFF2" },
  // 10. Aqua
  { name:"Aqua",    bg:0x0b0f12, ring:0x14e3e6, zone:0xff2dac, pointer:0xffffff, good:0x2ee6a8, bad:0xff5b5b, text:"#CFF8F8" },
];

export function themeForLevel(levelIndex: number): Theme {
  const i = Math.max(1, Math.min(levelIndex, THEMES.length));
  return THEMES[i - 1];
}

export function themeNameForLevel(levelIndex: number): string {
  return themeForLevel(levelIndex).name;
}
