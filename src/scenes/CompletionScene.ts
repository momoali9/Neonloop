// src/scenes/CompletionScene.ts
import Phaser from "phaser";
import Save from "../systems/Save";
import { themeForLevel } from "../systems/Theme";
import { addToWallet } from "../systems/Skins";
import { SFX } from "../systems/Audio";

type RunStats = {
  score?: number;
  maxCombo?: number;
  misses?: number;
  timeSec?: number;
};

export default class CompletionScene extends Phaser.Scene {
  constructor() { super("completion"); }

  private get vw(){ return this.scale.width; }
  private get vh(){ return this.scale.height; }
  private get dp(){ return Math.max(this.vh / 800, 0.6); }
  private get cx(){ return this.vw / 2; }
  private get cy(){ return this.vh / 2; }

  private dotKey = "fx_dot_small";

  private ensureDotTexture(){
    if (this.textures.exists(this.dotKey)) return;
    const g = this.make.graphics({ x:0, y:0, add:false });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(2, 2, 2);
    g.generateTexture(this.dotKey, 4, 4);
    g.destroy();
  }

  /** Start first scene whose key exists, else show toast (used for Replay only) */
  private startFirst(keys: string[], fallbackToast: string){
    for (const k of keys) {
      const idx = this.scene.getIndex(k);
      if (idx !== -1) { this.scene.start(k); return; }
    }
    this.toast(fallbackToast, 0xffdc5e);
    console.warn("Scene key not found. Tried:", keys);
  }

  create(_data: { stats?: RunStats } = {}) {
    this.input.setTopOnly(true);
    const t = themeForLevel(10);
    this.cameras.main.setBackgroundColor(t.bg);
    try { (document.body.style as any).background = t.bg; } catch {}

    this.ensureDotTexture();

    // ---- Background
    const bg = this.add.graphics().setDepth(-1000);
    bg.fillGradientStyle(t.zone, t.zone, t.bg, t.bg, 0.24, 0.24, 1, 1);
    bg.fillRect(0, 0, this.vw, this.vh);
    this.buildVignette();

    // ===== Big hero circle =====
    const heroY = this.cy - 8 * this.dp;
    const maxR = Math.min(this.vw, this.vh) * 0.46;
    const outerR = Math.min(410 * this.dp, maxR);
    const innerR = outerR - Math.max(78 * this.dp, 60);

    // Confetti background + one-shot burst on enter
    this.spawnConfetti(t, heroY);

    const ring = this.add.graphics().setDepth(-820);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    ring.lineStyle(34 * this.dp, t.zone, 0.18);
    ring.strokeCircle(this.cx, heroY, outerR);
    ring.lineStyle(26 * this.dp, t.ring, 0.24);
    ring.strokeCircle(this.cx, heroY, innerR);

    // ===== Headline =====
    const crown = this.add.text(this.cx, heroY - 62 * this.dp, "👑", {
      fontFamily: "system-ui, sans-serif",
      fontSize: Math.round(80 * this.dp) + "px",
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    const title = this.add.text(this.cx, heroY - 6 * this.dp, "YOU DID IT!", {
      fontFamily: "sans-serif",
      fontSize: Math.round(54 * this.dp) + "px",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 6,
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    const subtitle = this.add.text(this.cx, heroY + 34 * this.dp, "All 10 levels cleared", {
      fontFamily: "sans-serif",
      fontSize: Math.round(22 * this.dp) + "px",
      color: "#cde3ff",
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    this.tweens.add({ targets: crown, alpha: 1, y: crown.y - 6*this.dp, duration: 350, ease: "Cubic.easeOut" });
    this.tweens.add({ targets: title, alpha: 1, scale: { from: 0.9, to: 1 }, duration: 420, ease: "Back.Out", delay: 120 });
    this.tweens.add({ targets: subtitle, alpha: 1, duration: 350, delay: 300 });

    // ===== +250 coins — first time only, above the crown (same spot as Coming soon!) =====
    const claimed = Save.get<boolean>("completionRewardClaimed", false);
    if (!claimed) {
      addToWallet(250);
      Save.set("completionRewardClaimed", true);
      SFX.play("bonus_collect");

      const rewardY = crown.y - 40 * this.dp; // same lane as "Coming soon!" (slightly higher)
      const reward = this.add.text(this.cx, rewardY, "+250 coins added", {
        fontFamily: "sans-serif",
        fontSize: Math.round(20 * this.dp) + "px",
        color: "#ffe58a",
      }).setOrigin(0.5).setAlpha(0).setDepth(2000);

      this.tweens.add({
        targets: reward,
        alpha: { from: 0, to: 1 },
        y: rewardY - 4*this.dp,
        duration: 240,
        ease: "Cubic.easeOut",
        onComplete: () => {
          this.tweens.add({
            targets: reward,
            alpha: 0,
            y: rewardY - 12*this.dp,
            duration: 760,
            delay: 900,
            ease: "Cubic.easeIn",
            onComplete: () => reward.destroy()
          });
        }
      });
    }

    // ===== Buttons inside the circle =====
    const btnY0 = heroY + outerR * 0.30;
    const gap = 54 * this.dp;

    // Replay → level select (unchanged)
    this.makeTextButton("↻ Replay Levels", this.cx, btnY0, () => {
      SFX.play("ui_click");
      this.startFirst(["levelSelect", "levels", "level-select"], "Level Select screen not found");
    });

    // Endless → celebration + gold "Coming soon!" above the crown (a tad higher now)
    this.makeTextButton("∞ Endless Mode", this.cx, btnY0 + gap, () => {
      SFX.play("ui_click");
      this.cameras.main.flash(120, 255, 255, 255);
      this.sparkBurst(this.cx, heroY, [t.good, t.ring, 0xffffff], 28, 720);
      this.sparkBurst(this.cx, heroY - 24*this.dp, [t.good, t.ring, 0xffffff], 18, 620);

      const msgY = crown.y - 40 * this.dp; // moved a tad higher
      const msg = this.add.text(this.cx, msgY, "Coming soon!", {
        fontFamily: "sans-serif",
        fontSize: Math.round(20 * this.dp) + "px",
        color: "#ffe58a",
      }).setOrigin(0.5).setAlpha(0).setDepth(2000);

      this.tweens.add({
        targets: msg,
        alpha: 1,
        y: msgY - 4*this.dp,
        duration: 220,
        ease: "Cubic.easeOut",
        onComplete: () => {
          this.tweens.add({
            targets: msg,
            alpha: 0,
            y: msgY - 12*this.dp,
            duration: 700,
            delay: 600,
            ease: "Cubic.easeIn",
            onComplete: () => msg.destroy(),
          });
        }
      });
    });

    // Title → go straight to YOUR TitleScene key (no celebration)
    this.makeTextButton("🏠 Title", this.cx, btnY0 + gap * 2, () => {
      SFX.play("ui_click");
      this.scene.start("title"); // ← exact key you specified
    });
  }

  // ---------- button factory (aligned hit area) ----------
  private makeTextButton(label: string, x: number, y: number, onClick: () => void){
    const dp = this.dp;
    const cont = this.add.container(x, y).setDepth(2000).setScrollFactor(0);

    // Text
    const txt = this.add.text(0, 0, label, {
      fontFamily: "sans-serif",
      fontSize: Math.round(22 * dp) + "px",
      color: "#ffffff"
    }).setOrigin(0.5);

    // Sizing
    const padX = 18 * dp, padY = 10 * dp;
    const w = txt.width + padX * 2;
    const h = txt.height + padY * 2;

    // Visual background
    const bg = this.add.graphics();
    bg.fillStyle(0x0f141b, 0.9);
    bg.fillRoundedRect(-w/2, -h/2, w, h, 12 * dp);
    bg.lineStyle(2, 0xffffff, 0.2);
    bg.strokeRoundedRect(-w/2, -h/2, w, h, 12 * dp);

    // Interactive hit rectangle (centered on text)
    const hit = this.add.rectangle(0, 0, w, h, 0x000000, 0)
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true });

    cont.add([bg, txt, hit]);

    hit.on("pointerover", () => bg.setAlpha(1));
    hit.on("pointerout",  () => bg.setAlpha(0.9));
    hit.on("pointerdown", () => SFX.play("ui_click"));
    hit.on("pointerup",   () => onClick());

    // Also allow clicking directly on the text
    txt.setInteractive({ useHandCursor: true });
    txt.on("pointerdown", () => SFX.play("ui_click"));
    txt.on("pointerup",   () => onClick());

    return cont;
  }

  // ---------- visuals ----------
  private buildVignette() {
    const g = this.add.graphics().setDepth(-900);
    const passes = 6;
    const pad = Math.max(this.vw, this.vh) * 0.08;
    for (let i = 0; i < passes; i++) {
      g.fillStyle(0x000000, 0.08);
      g.fillRoundedRect(-pad + i*2, -pad + i*2, this.vw + pad*2 - i*4, this.vh + pad*2 - i*4, 24);
    }
  }

  private spawnConfetti(t: ReturnType<typeof themeForLevel>, heroY: number) {
    const mgr = this.add.particles(0, 0, this.dotKey, {
      x: { min: -40, max: () => this.vw + 40 },
      y: -10,
      speedY: { min: 110, max: 210 },
      speedX: { min: -50, max: 50 },
      lifespan: { min: 1700, max: 2900 },
      alpha: { start: 0.95, end: 0 },
      scale: { start: 2.3, end: 0 },
      tint: [ t.ring, t.zone, t.good, 0xffffff ],
      quantity: 5,
      frequency: 24,
      blendMode: "ADD"
    });
    mgr.setDepth(-840);

    // one-time celebratory burst centered inside the circle on enter
    this.sparkBurst(this.cx, heroY, [t.good, t.ring, 0xffffff], 28, 720);
  }

  private sparkBurst(x: number, y: number, colors: number[], qty = 20, dur = 550) {
    for (let i = 0; i < qty; i++) {
      const g = this.add.graphics({ x, y });
      const c = colors[Phaser.Math.Between(0, colors.length - 1)];
      g.setBlendMode(Phaser.BlendModes.ADD);
      g.fillStyle(c, 1);
      const s = Phaser.Math.Between(2, 4);
      g.fillRect(-s/2, -s/2, s, s);
      const ang = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
      const d = Phaser.Math.Between(40, 120) * this.dp;
      this.tweens.add({
        targets: g,
        x: x + Math.cos(ang) * d,
        y: y + Math.sin(ang) * d,
        alpha: { from: 1, to: 0 },
        duration: Phaser.Math.Between(dur-120, dur+120),
        ease: "Cubic.easeOut",
        onComplete: () => g.destroy(),
      });
    }
  }

  private toast(msg: string, tint: number){
    const t = this.add.text(this.cx, this.vh - 70*this.dp, msg, {
      fontFamily:"sans-serif", fontSize: Math.round(16*this.dp) + "px", color:"#ffffff"
    }).setOrigin(0.5).setAlpha(0.98).setDepth(3000);
    (t as any).setTint?.(tint);
    this.tweens.add({ targets:t, y:t.y-18*this.dp, alpha:0, duration:900, onComplete: ()=> t.destroy() });
  }
}
