// src/systems/LevelSystem.ts
export type SpeedMode = "perHit" | "time";
export type ZoneMotion = "static" | "oscillate" | "oscillateReverse";

export type LevelConfig = {
  index: number;
  name: string;
  themeIndex: number;
  targetScore: number;

  baseSpeed: number;          // deg/s
  maxSpeed: number;           // cap
  speedMode: SpeedMode;       // L1–5 perHit, L6+ time
  perHitInc?: Partial<Record<"good" | "great" | "perfect", number>>;
  timeRampPerMs?: number;

  zoneMotion: ZoneMotion;
  oscAmplitudeDeg: number;
  oscSpeed: number;           // rad/s
  reverseChance: number;

  shrinkRate: number;         // zone shrinks per hit (deg)
  burstEvery: number;         // streak interval for challenge burst
};

const perHit = (g = 5, gr = 7, p = 10) => ({ good: g, great: gr, perfect: p });

export const LEVELS: LevelConfig[] = [
  {
    index: 1, name: "Level 1 • Intro", themeIndex: 1, targetScore: 100,
    baseSpeed: 120, maxSpeed: 210, speedMode: "perHit", perHitInc: perHit(4,6,9),
    zoneMotion: "static", oscAmplitudeDeg: 0, oscSpeed: 0, reverseChance: 0,
    shrinkRate: 0.8, burstEvery: 8
  },
  {
    index: 2, name: "Level 2 • Warmup", themeIndex: 2, targetScore: 200,
    baseSpeed: 126, maxSpeed: 220, speedMode: "perHit", perHitInc: perHit(4,7,10),
    zoneMotion: "static", oscAmplitudeDeg: 0, oscSpeed: 0, reverseChance: 0,
    shrinkRate: 1.0, burstEvery: 8
  },
  {
    index: 3, name: "Level 3 • Groove", themeIndex: 3, targetScore: 300,
    baseSpeed: 132, maxSpeed: 230, speedMode: "perHit", perHitInc: perHit(5,8,11),
    zoneMotion: "oscillate", oscAmplitudeDeg: 6, oscSpeed: 1.2, reverseChance: 0,
    shrinkRate: 1.2, burstEvery: 7
  },
  {
    index: 4, name: "Level 4 • Bonus Life", themeIndex: 4, targetScore: 400,
    baseSpeed: 138, maxSpeed: 235, speedMode: "perHit", perHitInc: perHit(5,8,12),
    zoneMotion: "oscillate", oscAmplitudeDeg: 8, oscSpeed: 1.4, reverseChance: 0,
    shrinkRate: 1.3, burstEvery: 7
  },
  {
    index: 5, name: "Level 5 • Push", themeIndex: 5, targetScore: 500,
    baseSpeed: 144, maxSpeed: 240, speedMode: "perHit", perHitInc: perHit(6,9,12),
    zoneMotion: "oscillate", oscAmplitudeDeg: 10, oscSpeed: 1.6, reverseChance: 0,
    shrinkRate: 1.4, burstEvery: 6
  },
  // toned-down L6 (quicker than L1–5 but not endgame)
  {
    index: 6, name: "Level 6 • Pace Up", themeIndex: 6, targetScore: 600,
    baseSpeed: 152, maxSpeed: 260, speedMode: "time", timeRampPerMs: 0.016,
    zoneMotion: "oscillate", oscAmplitudeDeg: 12, oscSpeed: 1.8, reverseChance: 0,
    shrinkRate: 1.5, burstEvery: 6
  },
  // progression targets per your request:
  { // 700
    index: 7, name: "Level 7 • Mind Flip", themeIndex: 7, targetScore: 700,
    baseSpeed: 165, maxSpeed: 285, speedMode: "time", timeRampPerMs: 0.020,
    zoneMotion: "oscillateReverse", oscAmplitudeDeg: 14, oscSpeed: 2.0, reverseChance: 0.15,
    shrinkRate: 1.6, burstEvery: 6
  },
  { // 800
    index: 8, name: "Level 8 • Surge", themeIndex: 8, targetScore: 800,
    baseSpeed: 178, maxSpeed: 305, speedMode: "time", timeRampPerMs: 0.022,
    zoneMotion: "oscillateReverse", oscAmplitudeDeg: 16, oscSpeed: 2.2, reverseChance: 0.18,
    shrinkRate: 1.7, burstEvery: 5
  },
  { // 900
    index: 9, name: "Level 9 • Frenzy", themeIndex: 9, targetScore: 900,
    baseSpeed: 192, maxSpeed: 325, speedMode: "time", timeRampPerMs: 0.024,
    zoneMotion: "oscillateReverse", oscAmplitudeDeg: 18, oscSpeed: 2.4, reverseChance: 0.22,
    shrinkRate: 1.8, burstEvery: 5
  },
  { // 1000 (endgame turbo reserved here)
    index: 10, name: "Level 10 • Hyperloop", themeIndex: 10, targetScore: 1000,
    baseSpeed: 210, maxSpeed: 340, speedMode: "time", timeRampPerMs: 0.028,
    zoneMotion: "oscillateReverse", oscAmplitudeDeg: 20, oscSpeed: 2.6, reverseChance: 0.25,
    shrinkRate: 1.9, burstEvery: 5
  }
];

export function getLevelConfig(i: number): LevelConfig {
  const clamped = Math.max(1, Math.min(i, LEVELS.length));
  return LEVELS[clamped - 1];
}

// Kept for compatibility if referenced elsewhere.
export function getLevelForScore(score: number): LevelConfig {
  const idx = Math.min(LEVELS.length, Math.max(1, Math.floor(score / 200) + 1));
  return LEVELS[idx - 1];
}
