// src/main.ts
import Phaser from "phaser";
import PreloadScene from "./scenes/PreloadScene";
import TitleScene from "./scenes/TitleScene";
import LevelSelectScene from "./scenes/LevelSelectScene";
import InstructionsScene from "./scenes/InstructionsScene";
import LevelBriefScene from "./scenes/LevelBriefScene";
import GameScene from "./scenes/GameScene";
import GameOverScene from "./scenes/GameOverScene";
import ShopScene from "./scenes/ShopScene";
import CompletionScene from "./scenes/CompletionScene";

import { SaveInit } from "./systems/Save";

export const GAME_W = 480;
export const GAME_H = 800;

const DPR = Math.min(3, window.devicePixelRatio || 1);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: "game",
  width: GAME_W,
  height: GAME_H,
  backgroundColor: "#0b0f12",
  scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: {
    antialias: true,
    antialiasGL: true,
    roundPixels: true,
    pixelArt: false,
    powerPreference: "high-performance",
  },
  resolution: DPR,
  physics: { default: "arcade" },
  scene: [
    PreloadScene,
    TitleScene,
    LevelSelectScene,
    InstructionsScene,
    LevelBriefScene,
    ShopScene,
    GameScene,
    CompletionScene,
    GameOverScene,
  ],
};

// ===== CrazyGames SDK helpers (robust + debounced) =====
let sdkPromise: Promise<any> | null = null;
function getSDK(): Promise<any> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve) => {
    const attempt = () => {
      const cg = (window as any)?.CrazyGames?.SDK;
      if (!cg) { setTimeout(attempt, 50); return; }
      const initFn = cg.init as undefined | (() => Promise<void>);
      if (typeof initFn === "function") {
        initFn.call(cg)
          .then(() => { console.log("[CrazyGames] SDK initialized"); resolve(cg); })
          .catch((e: any) => { console.warn("[CrazyGames] SDK init failed (continuing anyway)", e); resolve(cg); });
      } else {
        resolve(cg);
      }
    };
    attempt();
  });
  return sdkPromise;
}

const lastCall: Record<string, number> = {};
function cgCall(
  fn: "loadingStart" | "loadingStop" | "gameplayStart" | "gameplayStop",
  label: string,
  debounceMs = 800
) {
  getSDK().then((cg) => {
    const now = performance.now();
    if ((lastCall[label] ?? 0) + debounceMs > now) return;
    lastCall[label] = now;
    try {
      cg?.game?.[fn]?.();
      console.log(`[CrazyGames] ${label}`);
    } catch (e) {
      console.warn(`[CrazyGames] ${label} FAILED`, e);
    }
  });
}

// Fire loadingStart as early as possible (after SDK is ready)
cgCall("loadingStart", "loadingStart()");

// --- Boot AFTER we’ve requested loadingStart
const SAVE_READY = SaveInit();
const game = new Phaser.Game(config);

// Make SDK globally reachable (optional convenience)
getSDK().then((cg) => { (window as any).__crazy = cg; });

// --- First-interaction hook (kept lightweight)
let booted = false;
async function onFirstInteract() {
  if (booted) return;
  booted = true;
  try { await SAVE_READY; } catch (e) { console.error("Init error (save):", e); }
  game.events.emit("user-start");
}
window.addEventListener("pointerdown", onFirstInteract, { once: true, capture: true });
window.addEventListener("keydown", (e) => {
  if (e.code === "Enter" || e.code === "Space") onFirstInteract();
}, { once: true, capture: true });

// Dev helper: jump to completion with #completion
if (typeof location !== "undefined" && location.hash.toLowerCase().includes("completion")) {
  setTimeout(() => {
    try { game.scene.start("completion"); }
    catch { setTimeout(() => game.scene.start("completion"), 50); }
  }, 0);
}

// Visibility logging (optional)
document.addEventListener("visibilitychange", () => {
  if (document.hidden) console.log("Game hidden - Phaser auto-pauses.");
  else console.log("Game visible again - Phaser auto-resumes.");
});
