// src/scenes/PreloadScene.ts
import Phaser from "phaser";

export default class PreloadScene extends Phaser.Scene {
  constructor() { super("preload"); }

  preload() {
    // Make relative paths (works on CrazyGames + local)
    this.load.setBaseURL("./");
    this.load.setPath("assets/audio/sfx");

    // Tap to see these in DevTools Network
    const sounds = [
      "click1","click2","click3","click4",
      "highDown","highUp",
      "impactBell_heavy_002","impactMetal_heavy_001","impactMetal_medium_002",
      "lowDown","lowThreeTone",
      "phaseJump3","phaserDown2","phaserUp3",
      "powerUp1","powerUp2","powerUp5","powerUp12",
      "switch14","threeTone1","zapTwoTone2"
    ];

    // Loader diagnostics
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, (key: string, type: string) => {
      console.log(`[LOAD OK] ${type}:${key}`);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: any) => {
      console.warn("[LOAD ERROR]", file?.key, file?.src || file?.url);
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      console.log("[LOAD COMPLETE] all SFX queued above finished");
      // Quick audible proof it worked:
      if (this.cache.audio.exists("click2")) {
        this.sound.play("click2", { volume: 1 });
      }
      this.scene.start("title");
    });

    // Queue actual audio files
    for (const s of sounds) {
      // load .ogg only for now; you can add .mp3 twins later
      this.load.audio(s, `${s}.ogg`);
      // If/when you add mp3 files too, switch to:
      // this.load.audio(s, [`${s}.ogg`, `${s}.mp3`]);
    }
  }

  create() {
    // nothing; we go to title in COMPLETE above
  }
}
