// src/scenes/TitleScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import Save from "../systems/Save";
import { themeForLevel, themeNameForLevel } from "../systems/Theme";
import { getLevelConfig } from "../systems/LevelSystem";
import { getWallet } from "../systems/Skins";
import { SFX } from "../systems/Audio";
import AdManager from "../systems/AdManager";

let PREROLL_SHOWN = false;

export default class TitleScene extends Phaser.Scene {
  constructor() { super("title"); }

  private uiRoot?: Phaser.GameObjects.Container;
  private ambientGroup?: Phaser.GameObjects.Container;
  private _autoStart = false;

  init(data?: { autoStart?: boolean }) {
    this._autoStart = !!data?.autoStart;
  }

  create() {

    // CrazyGames: send loadingStop once when title shows
    const cg = (window as any)?.CrazyGames?.SDK;
    if (!(window as any).__cg_loadingStopped) {
      try { cg?.game?.loadingStop?.(); console.log("[CrazyGames] loadingStop()"); } catch {}
      (window as any).__cg_loadingStopped = true;
    }

    // ---- AUDIO UNLOCK GUARD ----
    this.sound.pauseOnBlur = false;

    let unlocked = false;
    const resume = () => {
      const ctx = this.sound.context as AudioContext | undefined;
      if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
      this.sound.setMute(false);
      unlocked = true;
    };

    // Resume the WebAudio context on the first real click/tap
    this.input.once("pointerdown", resume);

    // Some browsers fire a Phaser unlock event—handle that too
    this.sound.once(Phaser.Sound.Events.UNLOCKED, resume);

    // Safety net: if the player switches tabs, resume when focus returns
    this.game.events.on(Phaser.Core.Events.FOCUS, () => {
      if (!unlocked) resume();
    });

    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t = themeForLevel(unlockedLevel);

    this.cameras.main.setBackgroundColor(t.bg);
    try { (document.body.style as any).background = t.bg; } catch {}

    this.buildAmbient(t);

    // Warm up common SFX
    SFX.init(["ui_click", "level_start", "hit_good"]);

    // Build UI initially
    this.rebuildUI();

    // Handle CrazyGames maximize/de-maximize: rebuild ambient + UI
    this.scale.on("resize", this.onResize, this);

    // If asked, skip the title immediately (useful if you ever want to auto-enter gameplay)
    if (this._autoStart) {
      this.time.delayedCall(60, () => this.beginGameFlow());
    }

    // Clean up listeners if scene is left
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
    });
  }

  // -----------------------------
  // Ambient: layered, slow pulsing rings
  // -----------------------------
  private buildAmbient(t: { bg: string; text: string }) {
    // destroy previous ambient layer on rebuild
    this.ambientGroup?.destroy(true);
    const group = this.add.container(0, 0).setDepth(-1);
    this.ambientGroup = group;

    const vw = this.scale.width;
    const vh = this.scale.height;
    const cx = vw / 2, cy = vh / 2;

    const textCol = Phaser.Display.Color.HexStringToColor(t.text);
    const baseGlow = Phaser.Display.Color.GetColor(
      Math.min(textCol.red + 10, 255),
      Math.min(textCol.green + 10, 255),
      Math.min(textCol.blue + 10, 255)
    );

    const ringSpecs = [
      { rMul: 0.42, alpha: 0.16, dur: 5200, off: 0 },
      { rMul: 0.60, alpha: 0.10, dur: 7000, off: 300 },
      { rMul: 0.80, alpha: 0.07, dur: 8600, off: 900 },
    ];

    ringSpecs.forEach(spec => {
      const g = this.add.graphics().setAlpha(spec.alpha);
      const maxR = Math.hypot(vw, vh) * spec.rMul;
      const rings = 7;
      for (let k = 0; k < rings; k++) {
        const r = (maxR * (k + 1)) / rings;
        const a = (spec.alpha * (1 - k / rings)) * 0.9;
        g.fillStyle(baseGlow, a);
        g.fillCircle(cx, cy, r);
      }
      group.add(g);

      this.time.delayedCall(spec.off, () => {
        this.tweens.add({
          targets: g,
          alpha: { from: spec.alpha * 0.7, to: spec.alpha * 1.1 },
          duration: spec.dur,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      });
    });
  }

  // -----------------------------
  // Resize handler: rebuild both ambient & UI
  // -----------------------------
  private onResize() {
    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t = themeForLevel(unlockedLevel);
    this.cameras.main.setBackgroundColor(t.bg);
    try { (document.body.style as any).background = t.bg; } catch {}
    this.buildAmbient(t);
    this.rebuildUI();
  }

  // -----------------------------
  // UI
  // -----------------------------
  private rebuildUI() {
    this.uiRoot?.destroy(true);
    this.uiRoot = undefined;

    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t      = themeForLevel(unlockedLevel);
    const level  = getLevelConfig(unlockedLevel);
    const best   = Save.get<number>("best", 0);
    const wallet = getWallet();

    const vw = this.scale.width;
    const vh = this.scale.height;
    const cx = vw / 2;

    // Responsive units
    const dp      = vh / 800;
    const padTop  = Math.max(20, vh * 0.06);
    const gapSm   = 14 * dp;
    const gapMd   = 18 * dp;
    const gapLg   = 26 * dp;

    // Content width (wide but bounded)
    const minCol   = Math.max(900, 980 * Math.max(0.8, dp));
    const maxCol   = Math.min(1500, vw - 32 * dp);
    const contentW = Math.max(minCol, Math.min(maxCol, vw * 0.86));

    const root = this.add.container(0, 0);
    this.uiRoot = root;

    // Title (neon glow)
    const title = this.add.text(cx, padTop, "NEON LOOP", {
      fontFamily: "Orbitron, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(70 * dp) + "px",
      color: t.text,
    }).setOrigin(0.5, 0);
    title.setShadow(0, 0, t.text, 18, true, true);
    root.add(title);

    const sub = this.add.text(cx, title.y + title.height + gapSm, "HACKER REFLEX", {
      fontFamily: "Orbitron, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(22 * dp) + "px",
      color: t.text,
      alpha: 0.92,
      letterSpacing: 2,
    }).setOrigin(0.5, 0);
    sub.setShadow(0, 0, t.text, 8, true, true);
    root.add(sub);

    const points = this.add.text(cx, sub.y + sub.height + gapSm * 0.7, `Points: ${wallet}`, {
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(18 * dp) + "px",
      color: t.text,
      alpha: 0.92,
    }).setOrigin(0.5, 0);
    root.add(points);

    // Level Card
    const cardY = points.y + points.height + gapLg;
    const cardH = 150 * dp;
    const cardX = cx - contentW / 2;

    const card = this.add.graphics();
    card.fillStyle(0x0b0f12, 0.95);
    card.fillRoundedRect(cardX, cardY, contentW, cardH, 16 * dp);
    card.lineStyle(2, 0xffffff, 0.2);
    card.strokeRoundedRect(cardX, cardY, contentW, cardH, 16 * dp);
    root.add(card);

    const line1 = this.add.text(cx, cardY + 26 * dp, `Best: ${best}`, {
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(22 * dp) + "px",
      color: t.text,
    }).setOrigin(0.5, 0);
    const line2 = this.add.text(cx, line1.y + line1.height + 8 * dp, `Current: ${level.name}`, {
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(22 * dp) + "px",
      color: t.text,
    }).setOrigin(0.5, 0);
    const line3 = this.add.text(
      cx,
      line2.y + line2.height + 6 * dp,
      `Theme: ${themeNameForLevel(unlockedLevel)} • Target: ${level.targetScore}`,
      {
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        fontSize: Math.round(18 * dp) + "px",
        color: t.text,
        alpha: 0.9,
      }
    ).setOrigin(0.5, 0);
    [line1, line2].forEach(txt => txt.setShadow(0, 0, t.text, 6, true, true));
    root.add(line1); root.add(line2); root.add(line3);

    // ---- Fancy button helper (glow + clipped shine + ripple + pressed) ----
    const drawButton = (
      x: number, y: number, w: number, h: number, r: number,
      label: string, onUp: () => void, primary = false
    ) => {
      const baseFill    = 0x0f141b;
      const baseAlpha   = primary ? 0.96 : 0.90;
      const strokeAlpha = primary ? 0.34 : 0.24;

      const box = this.add.graphics();
      const redraw = (hover = false) => {
        box.clear();
        box.fillStyle(baseFill, hover ? baseAlpha + 0.03 : baseAlpha);
        box.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
        box.lineStyle(2, 0xffffff, hover ? strokeAlpha + 0.22 : strokeAlpha);
        box.strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
        if (hover) {
          box.lineStyle(7, 0xffffff, 0.09);
          box.strokeRoundedRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, r + 2);
        }
      };
      redraw(false);
      this.uiRoot!.add(box);

      const btn = new Button(this, x, y, label, t.text).setInteractive({ cursor: "pointer" });
      (btn as any).setShadow?.(0, 0, t.text, 8, true, true);
      this.uiRoot!.add(btn);

      // --- Shine sweep (Phaser-safe + clipped to button) ---
      const shine = this.add.graphics().setAlpha(0).setDepth(1);

      // Invisible rounded-rect used as a mask so the shine stays inside
      const maskG = this.add.graphics();
      maskG.fillStyle(0xffffff);
      maskG.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
      maskG.setVisible(false);

      const geomMask = maskG.createGeometryMask();
      shine.setMask(geomMask);

      this.uiRoot!.add(shine);
      this.uiRoot!.add(maskG);

      const drawShine = (posX: number) => {
        shine.clear();
        const sweepW = Math.max(80, w * 0.18);
        const sweepH = h + 20;
        shine.fillStyle(0xffffff, 0.15);
        shine.fillRect(x - w / 2 + posX, y - sweepH / 2, sweepW, sweepH);
      };

      const startShine = () => {
        shine.setAlpha(1);
        const sweepW = Math.max(80, w * 0.18);
        const dummy = { posX: -sweepW }; // start fully off-left and end at right edge

        this.tweens.add({
          targets: dummy,
          posX: w,
          duration: 900,
          ease: "Quad.easeOut",
          onUpdate: () => drawShine(dummy.posX),
          onComplete: () => {
            shine.setAlpha(0);
            shine.clear();
          },
        });
      };

      // --- Click ripple ---
      const makeRipple = (px: number, py: number) => {
        const g = this.add.graphics();
        g.setDepth(0.5);
        const maxR = Math.max(w, h) * 0.65;
        g.fillStyle(0xffffff, 0.18);
        g.fillCircle(px, py, 1);
        this.uiRoot!.add(g);
        this.tweens.add({
          targets: g,
          alpha: { from: 0.18, to: 0 },
          scale: { from: 0.2, to: maxR / 20 },
          duration: 300,
          onComplete: () => g.destroy(),
        });
      };

      // Hover / press wiring
      btn.on("pointerover", () => {
        this.tweens.add({ targets: btn, scale: 1.02, duration: 140, ease: "Quad.easeOut" });
        redraw(true);
        startShine();
      });
      btn.on("pointerout", () => {
        this.tweens.add({ targets: btn, scale: 1.0, duration: 120, ease: "Quad.easeOut" });
        redraw(false);
      });
      btn.on("pointerdown", (p: Phaser.Input.Pointer) => {
        this.tweens.add({ targets: btn, scale: 0.985, duration: 70, ease: "Quad.easeOut" });
        // local point inside the button rect
        const lx = Phaser.Math.Clamp(p.x - (x - w / 2), 0, w);
        const ly = Phaser.Math.Clamp(p.y - (y - h / 2), 0, h);
        makeRipple(x - w / 2 + lx, y - h / 2 + ly);
      });
      btn.on("pointerup", () => {
        this.tweens.add({ targets: btn, scale: 1.02, duration: 90, ease: "Quad.easeOut" });
        redraw(true);
        SFX.play("ui_click");
        onUp();
      });

      return { box, btn, shine };
    };

    const cornerR = 14 * dp;
    const fullW   = contentW;
    const fullH   = Math.max(64 * dp, 54);

    // CONTINUE (primary)
    const yContinue = cardY + cardH + gapLg;
    drawButton(
      cx, yContinue, fullW, fullH, cornerR, "▶ CONTINUE",
      () => this.beginGameFlow(),
      true
    );

    // Two-column row: SHOP / INSTRUCTIONS
    const rowY   = yContinue + fullH + gapMd;
    const colGap = 18 * dp;
    const halfW  = (contentW - colGap) / 2;
    const leftX  = cx - (halfW / 2 + colGap / 2);
    const rightX = cx + (halfW / 2 + colGap / 2);

    drawButton(leftX,  rowY, halfW, fullH, cornerR, "🛒 SHOP", () => this.scene.start("shop"));
    drawButton(rightX, rowY, halfW, fullH, cornerR, "📜 INSTRUCTIONS", () => this.scene.start("howto"));

    // LEVELS
    const yLevels = rowY + fullH + gapMd;
    drawButton(cx, yLevels, fullW, fullH, cornerR, "🗂 LEVELS", () => this.scene.start("levels"));

    // Reset Best
    const yReset = yLevels + fullH + gapMd;
    drawButton(cx, yReset, fullW, fullH, cornerR, "Reset Best", () => {
      Save.set("best", 0);
      this.scene.restart();
    });
  }

  // The same flow the CONTINUE button uses
  private async beginGameFlow() {
    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const levelToStart = unlockedLevel;

    const { shouldShowBrief } = await import("../systems/Briefing").then(m => m);
    const goBrief = shouldShowBrief(levelToStart);

    await this.startGameWithPreroll(levelToStart);

    // CrazyGames: first gameplay begins now
    const crazy = (window as any)?.CrazyGames?.SDK;
    crazy?.game?.gameplayStart?.();
    console.log("[CrazyGames] gameplayStart()");

    if (goBrief) this.scene.start("brief", { level: levelToStart });
    else this.scene.start("game", { level: levelToStart });
  }

  // -----------------------------
  // Ad preroll once per session
  // -----------------------------
  private async startGameWithPreroll(_levelToStart: number) {
    if (PREROLL_SHOWN || !AdManager.isEnabled()) return;

    const vw = this.scale.width;
    const vh = this.scale.height;
    const dp = vh / 800;

    const layer = this.add.container(0, 0);
    const dim = this.add
      .rectangle(vw / 2, vh / 2, vw, vh, 0x000000, 0.6)
      .setOrigin(0.5)
      .setInteractive();
    layer.add(dim);

    const cardW = 360 * dp, cardH = 140 * dp;
    const card = this.add
      .rectangle(vw / 2, vh / 2, cardW, cardH, 0x0b0f12, 0.98)
      .setStrokeStyle(2, 0xffffff, 0.18)
      .setOrigin(0.5);
    layer.add(card);

    const label = this.add.text(vw / 2, vh / 2 - 26 * dp, "Preparing ad…", {
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(20 * dp) + "px",
      color: "#ffffff",
    }).setOrigin(0.5);
    layer.add(label);

    const sub = this.add.text(vw / 2, vh / 2 + 6 * dp, "This shows only once before your first play", {
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      fontSize: Math.round(13 * dp) + "px",
      color: "#ffffff",
      alpha: 0.85,
    }).setOrigin(0.5);
    layer.add(sub);

    // CrazyGames: stop gameplay loop before the ad
    const crazy = (window as any)?.CrazyGames?.SDK;
    crazy?.game?.gameplayStop?.();

    try {
      await AdManager.showInterstitial(this);
    } catch {
      // ignore errors
    } finally {
      // After ad closes, resume gameplay loop and clean overlay
      crazy?.game?.gameplayStart?.();
      PREROLL_SHOWN = true;
      layer.destroy(true);
    }
  }

  shutdown() {
    this.scale.off("resize", this.onResize, this);
  }
}
