// src/systems/Audio.ts
import { Howl } from "howler";

export const MARKERS = {
  // Core hits
  hit_good: "click1",
  hit_great: "click3",
  hit_perfect: "click4",
  miss: "impactMetal_heavy_001",

  // Level/system
  level_start: "threeTone1",
  win: "powerUp12",
  fail: "impactBell_heavy_002",

  // UI
  ui_click: "click2",
  ui_back: "click2",

  // Mechanics
  warp_warn: "phaseJump3",
  reverse: "switch14",
  bonus_spawn: "powerUp1",
  bonus_collect: "powerUp2",

  // Buffs
  shield_ready: "phaserUp3",
  shield_on: "powerUp5",
  shield_absorb: "impactMetal_medium_002",

  hyper_ready: "highUp",
  hyper_on: "phaseJump3",
  hyper_end: "highDown",

  slow_ready: "lowThreeTone",
  slow_on: "phaserDown2",
  slow_end: "lowDown",
} as const;

type MarkerName = keyof typeof MARKERS;

// 💡 Use a RELATIVE path (no leading slash) so it works inside CrazyGames iframe.
const SFX_DIR = "assets/audio/sfx/";

// If you later add mp3 files next to each .ogg, change this to ["ogg","mp3"].
const EXTENSIONS: Array<"ogg" | "mp3"> = ["ogg", "mp3"];

// Optional filename overrides (no need if your filenames match ids)
const FILE_OVERRIDES: Partial<Record<string, string>> = {};

class AudioManager {
  private howls = new Map<string, Howl>();
  private volume = 1.0;

  async init(preload: (MarkerName | string)[] = []): Promise<void> {
    const ids = Array.from(
      new Set(
        preload
          .map((k) => this.resolveId(k))
          .filter((id): id is string => !!id)
      )
    );
    await Promise.all(ids.map((id) => this.ensureHowl(id, /*prewarm*/ true)));
  }

  has(name: MarkerName | string): boolean {
    return !!this.resolveId(name);
  }

  play(name: MarkerName | string): void {
    const id = this.resolveId(name);
    if (!id) {
      console.warn(`[SFX] Missing or invalid sound key:`, name);
      return;
    }
    try {
      const howl = this.ensureHowl(id);
      howl.play();
    } catch (e) {
      console.warn(`[SFX] Failed to play '${id}'`, e);
    }
  }

  tryPlay(name: MarkerName | string): boolean {
    const id = this.resolveId(name);
    if (!id) {
      console.warn(`[SFX] Missing or invalid sound key:`, name);
      return false;
    }
    try {
      const howl = this.ensureHowl(id);
      howl.play();
      return true;
    } catch (e) {
      console.warn(`[SFX] Failed to play '${id}'`, e);
      return false;
    }
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    for (const h of this.howls.values()) h.volume(this.volume);
  }

  stopAll() {
    for (const h of this.howls.values()) h.stop();
  }

  // --- internals ---

  private resolveId(name: MarkerName | string | undefined | null): string | null {
    if (!name) return null;
    if (name in MARKERS) return MARKERS[name as MarkerName];
    const raw = String(name).trim();
    if (!raw || raw === "undefined") return null;
    return raw;
  }

  private ensureHowl(id: string, prewarm = false): Howl {
    const cached = this.howls.get(id);
    if (cached) return cached;

    const override = FILE_OVERRIDES[id];
    const base = override ?? id;

    // Build src list using the extensions we actually ship
    const src = EXTENSIONS.map((ext) => `${SFX_DIR}${base}.${ext}`);

    const howl = new Howl({
      src,
      volume: this.volume,
      onloaderror: (_soundId, err) => {
        console.warn(`SFX load error for "${id}" from: ${src.join(", ")}`, err);
      },
      onplayerror: (_soundId, err) => {
        console.warn(`SFX play error for "${id}"`, err);
      },
    });

    this.howls.set(id, howl);
    return howl;
  }
}

const SFX = new AudioManager();
export { SFX };
