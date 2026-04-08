// src/scenes/GameScene.ts
import Phaser from "phaser";
import Save from "../systems/Save";
import { themeForLevel } from "../systems/Theme";
import { LEVELS, getLevelConfig } from "../systems/LevelSystem";
import type { LevelConfig } from "../systems/LevelSystem";
import { getActiveSkin } from "../systems/Skins";
import type { SkinId } from "../systems/Skins";
import { SFX } from "../systems/Audio";
import Button from "../ui/Button";
import AdManager from "../systems/AdManager";

type HitGrade = "perfect" | "great" | "good" | "miss";
type BuffId = "shield" | "hyper" | "life" | "slow";

type ReviveState = {
  score: number; streak: number; multiplier: number; speed: number;
  R: number; pointerDeg: number; pointerDir: 1 | -1;
  zoneStartBase: number; zoneSize: number;
  challengeMsLeft: number; zoneScale: number; oscPhase: number; nextReverseCheckMsLeft: number;
  nextWarpMsLeft: number; warpWarnMsLeft: number; warpWarnActive: boolean; warpPostponedOnce: boolean;
  bonusActive: boolean; bonusStartDeg: number; bonusSizeDeg: number; bonusMsLeft: number; bonusCooldownMsLeft: number;
  ownedBuffs: BuffId[]; activeShield: boolean; hyperMsLeft: number; slowMsLeft: number;
  activeSkin: SkinId;
};

// ---- NEW: minimal per-skin gameplay tweaks (kept in this file only) ----
type SkinTweaks = {
  speedMul?: number;         // multiplies pointer speed
  zoneForgiveness?: number;  // adds degrees to good/great thresholds (visuals match)
  perfectBonus?: number;     // extra points on a perfect
  missForgive?: number;      // chance to turn a miss into a "good"
  shrinkMul?: number;        // scales how much the zone shrinks per hit
};
function getTweaksForSkin(id: SkinId): Required<SkinTweaks> {
  switch (id) {
    case "lightning_bolt": return { speedMul: 1.08, zoneForgiveness: 0,    perfectBonus: 0, missForgive: 0.00, shrinkMul: 1.00 };
    case "pixel_spark":    return { speedMul: 1.00, zoneForgiveness: 2.0,  perfectBonus: 0, missForgive: 0.00, shrinkMul: 1.00 };
    case "cyber_shard":    return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 0, missForgive: 0.15, shrinkMul: 1.00 };
    case "starburst":      return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 3, missForgive: 0.00, shrinkMul: 1.00 };
    case "vortex_ring":    return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 0, missForgive: 0.00, shrinkMul: 0.80 };
    case "plasma_flame":   return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 1, missForgive: 0.00, shrinkMul: 1.00 };
    case "void_glitch":    return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 0, missForgive: 0.10, shrinkMul: 1.00 };
    case "chroma_dragon":  return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 5, missForgive: 0.00, shrinkMul: 1.00 };
    case "legendary_halo": return { speedMul: 1.00, zoneForgiveness: 2.0,  perfectBonus: 7, missForgive: 0.00, shrinkMul: 1.00 };
    case "classic":
    default:               return { speedMul: 1.00, zoneForgiveness: 0,    perfectBonus: 0, missForgive: 0.00, shrinkMul: 1.00 };
  }
}

export default class GameScene extends Phaser.Scene {
  constructor(){ super("game"); }

  // Theme & level
  private t = themeForLevel(1);
  private level!: LevelConfig;
  private levelIndex = 1;

  // Core ring & motion
  private R = 170;
  private pointerDeg = 180;
  private pointerDir: 1 | -1 = 1;
  private zoneStartBase = 320;
  private zoneSize  = 42;
  private speed     = 130;

  // Game state
  private score = 0;
  private streak = 0;
  private multiplier = 1;
  private lives = 3;
  private running = true;

  // Dynamics
  private challengeUntil = 0;
  private zoneScale = 1;
  private oscPhase = 0;
  private nextReverseCheck = 0;

  // Warp system
  private nextWarpAt = Number.POSITIVE_INFINITY;
  private warpWarnAt = Number.POSITIVE_INFINITY;
  private warpWarnActive = false;
  private warpPostponedOnce = false;
  private warnText?: Phaser.GameObjects.Text;

  // Bonus life
  private bonusActive = false;
  private bonusStartDeg = 0;
  private bonusSizeDeg = 22;
  private bonusExpireAt = 0;
  private bonusCooldownUntil = 0;

  // Draw + HUD refs
  private g!: Phaser.GameObjects.Graphics;
  private gBg!: Phaser.GameObjects.Graphics;
  private uiRoot?: Phaser.GameObjects.Container;
  private scoreText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private multText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private msgText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private buffHudTitle!: Phaser.GameObjects.Text;
  private buffHudLine!: Phaser.GameObjects.Text;
  private buffIconRow?: Phaser.GameObjects.Container;
  private leftPlate!: Phaser.GameObjects.Graphics;
  private rightPlate!: Phaser.GameObjects.Graphics;
  private topPlate!: Phaser.GameObjects.Graphics;
  private hudRightAnchorX = 0;
  private hudIconRowY = 0;
  private centerFeedback?: Phaser.GameObjects.Text;

  // Particles
  private dotKey = "fx_dot";
  private bgEmitter?: Phaser.GameObjects.Particles.ParticleEmitterManager;
  private burstEmitter?: Phaser.GameObjects.Particles.ParticleEmitterManager;

  // Cosmetics
  private activeSkin: SkinId = "classic";
  private lastPointerWorld = { x: 0, y: 0 };
  private nextScoreMilestone = 50; // more frequent legendary confetti

  // NEW: active skin tweaks (derived once per run)
  private skinTweaks: Required<SkinTweaks> = getTweaksForSkin("classic");

  // Buffs
  private readonly buffOrder: BuffId[] = ["shield", "slow", "life", "hyper"];
  private ownedBuffs: Set<BuffId> = new Set();
  private activeShield = false;
  private hyperUntil = 0;
  private slowUntil = 0;

  // Audio opts
  private sfxVolume = 1.0;
  private muted = false;

  // Pause overlay
  private pauseLayer?: Phaser.GameObjects.Container;
  private sliderTrack?: Phaser.GameObjects.Rectangle;
  private sliderThumb?: Phaser.GameObjects.Ellipse;
  private dragHandler?: (p:any, obj:any, dragX:number, dragY:number)=>void;

  // Recap
  private hits = 0;
  private misses = 0;
  private maxStreak = 0;

  // Revive
  private reviveUsed = false;
  private reviveSnapshot?: ReviveState;

  // ---- Responsive helpers ----
  private get vw(){ return this.scale.width; }
  private get vh(){ return this.scale.height; }
  private get dp(){ return this.vh / 800; }
  private get margin(){ return Phaser.Math.Clamp(22 * this.dp, 16, 32); }
  private get centerX(){ return this.vw / 2; }
  private get centerY(){ return this.vh / 2; }

  preload(){}

  private ensureDotTexture(){
    if (this.textures.exists(this.dotKey)) return;
    const g = this.make.graphics({ x:0, y:0, add:false });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 8);
    g.generateTexture(this.dotKey, 16, 16);
    g.destroy();
  }

  private initLevel(levelIndex: number){
    this.levelIndex = Phaser.Math.Clamp(levelIndex, 1, LEVELS.length);
    this.level = getLevelConfig(this.levelIndex);
    this.t = themeForLevel(this.level.themeIndex);
  }

  private resetState(){
    this.R = 170;
    this.pointerDeg = 180;
    this.pointerDir = 1;
    this.zoneStartBase = 320;
    this.zoneSize  = 42;
    this.speed     = this.level.baseSpeed;

    this.score = 0; this.streak = 0; this.multiplier = 1; this.lives = 3;
    this.challengeUntil = 0;
    this.zoneScale = 1;
    this.oscPhase = 0;
    this.nextReverseCheck = 0;

    if (this.levelIndex >= 2) {
      this.scheduleNextWarp();
      this.warpWarnActive = false;
      this.warpPostponedOnce = false;
      this.warnText?.destroy(); this.warnText = undefined;
    } else {
      this.nextWarpAt = Number.POSITIVE_INFINITY;
      this.warpWarnAt = Number.POSITIVE_INFINITY;
      this.warpWarnActive = false;
      this.warpPostponedOnce = false;
      this.warnText?.destroy(); this.warnText = undefined;
    }

    this.bonusActive = false;
    this.bonusExpireAt = 0;
    this.bonusCooldownUntil = this.time.now + 6000;

    this.activeSkin = getActiveSkin();
    this.skinTweaks = getTweaksForSkin(this.activeSkin); // NEW: cache tweaks
    this.running = true;

    this.ownedBuffs.clear();
    this.activeShield = false;
    this.hyperUntil = 0;
    this.slowUntil = 0;

    this.hits = 0; this.misses = 0; this.maxStreak = 0;
    this.reviveUsed = false;
    this.reviveSnapshot = undefined;

    this.nextScoreMilestone = 50;
  }

  private scheduleNextWarp(){
    const now = this.time.now;
    const delay = Phaser.Math.Between(3500, 6000);
    this.nextWarpAt = now + delay;
    this.warpWarnAt = this.nextWarpAt - 700;
  }

  create(data: { level?: number }){
    const startLevel = data?.level ?? Save.get<number>("unlockedLevel", 1);
    this.initLevel(startLevel);
    this.resetState();

    this.ensureDotTexture();
    SFX.play("level_start");

    // CrazyGames: mark gameplay as started
    try { (window as any)?.CrazyGames?.SDK?.gameplayStart(); } catch {}

    // Background
    this.gBg = this.add.graphics();
    this.gBg.setDepth(-1000);
    this.cameras.main.setBackgroundColor(this.t.bg);

    // BG particles
    this.bgEmitter?.destroy();
    this.bgEmitter = this.add.particles(0, 0, this.dotKey, {
      x: { min: 0, max: () => this.vw },
      y: { min: 0, max: () => this.vh },
      speedX: { min: -8, max: 8 },
      speedY: { min: -12, max: -6 },
      lifespan: 6000,
      alpha: { start: 0.12, end: 0 },
      scale: { start: 0.5, end: 0 },
      tint: [ this.t.ring, this.t.zone, 0xffffff ],
      blendMode: "ADD",
      quantity: 1,
      frequency: 120
    });
    this.bgEmitter.setDepth(-900);

    // Main draw layer
    this.g = this.add.graphics();
    this.g.setPosition(this.centerX, this.centerY);

    // Build HUD & layout
    this.buildHud();
    this.relayout();

    // Inputs
    this.input.removeAllListeners();
    this.input.keyboard?.removeAllListeners();
    this.input.on("pointerdown", ()=> this.tryHit());
    this.input.keyboard!.on("keydown-SPACE", ()=> this.tryHit());

    // Pause
    this.input.keyboard!.on("keydown-ESC", ()=> this.togglePause());
    this.input.keyboard!.on("keydown-P",   ()=> this.togglePause());

    // Buff hotkeys
    this.input.keyboard!.on("keydown-Q", () => { if (this.running) this.tryActivateBuff("shield"); });
    this.input.keyboard!.on("keydown-E", () => { if (this.running) this.tryActivateBuff("hyper"); });
    this.input.keyboard!.on("keydown-T", () => { if (this.running) this.tryActivateBuff("life"); });
    this.input.keyboard!.on("keydown-R", () => { if (this.running) this.tryActivateBuff("slow"); });

    // Volume
    this.input.keyboard!.on("keydown-M", ()=> {
      this.muted = !this.muted;
      SFX.setVolume(this.muted ? 0 : this.sfxVolume);
      this.refreshPauseHudIfOpen();
    });
    this.input.keyboard!.on("keydown-OPEN_BRACKET", ()=> { // [
      this.sfxVolume = Phaser.Math.Clamp(this.sfxVolume - 0.1, 0, 1);
      if (!this.muted) SFX.setVolume(this.sfxVolume);
      this.refreshPauseHudIfOpen();
    });
    this.input.keyboard!.on("keydown-CLOSE_BRACKET", ()=> { // ]
      this.sfxVolume = Phaser.Math.Clamp(this.sfxVolume + 0.1, 0, 1);
      if (!this.muted) SFX.setVolume(this.sfxVolume);
      this.refreshPauseHudIfOpen();
    });

    // Hints
    const isTouch = this.sys.game.device?.input?.touch || this.sys.game.device?.os?.iOS || this.sys.game.device?.os?.android;
    this.msgText = (!isTouch)
      ? this.add.text(this.centerX, this.vh - this.margin * 0.5, "Press ESC or P to Pause", { fontFamily: "sans-serif", fontSize: "14px", color: this.t.text, alpha: 0.7 }).setOrigin(0.5, 1)
      : this.add.text(this.centerX, this.vh - this.margin * 0.5, "Tap when the pointer is between the guide lines!", { fontFamily:"sans-serif", fontSize:"16px", color:this.t.text, alpha: 0.85 }).setOrigin(0.5, 1);

    // Resize
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);

    // Fade-in
    this.cameras.main.fadeIn(220, 0, 0, 0);

    this.events.once("shutdown", () => {
      this.time.removeAllEvents();
      this.warnText?.destroy(); this.warnText = undefined;
      this.uiRoot?.destroy(true);
      this.input.removeAllListeners();
      this.input.keyboard?.removeAllListeners();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.bgEmitter?.destroy();
      this.burstEmitter?.destroy();
    });
  }

  private onResize(){
    this.relayout();
    this.drawFrame();
    if (this.pauseLayer) {
      const wasRunning = this.running;
      this.closePauseOverlay();
      this.openPauseOverlay();
      this.running = wasRunning && false;
    }
  }

  private makePlate(gfx: Phaser.GameObjects.Graphics, x:number, y:number, w:number, h:number, r=12){
    gfx.clear();
    gfx.fillStyle(0x0f141b, 0.86);
    gfx.fillRoundedRect(x, y, w, h, r);
    gfx.lineStyle(2, 0xffffff, 0.12);
    gfx.strokeRoundedRect(x, y, w, h, r);
  }

  private buildHud(){
    this.uiRoot?.destroy(true);
    this.uiRoot = this.add.container(0, 0);

    this.leftPlate  = this.add.graphics();
    this.rightPlate = this.add.graphics();
    this.topPlate   = this.add.graphics();

    this.scoreText  = this.add.text(0, 0, "0",  { fontFamily:"sans-serif", fontSize:"36px", color:this.t.text }).setShadow(0,0,this.t.text,8,true,true);
    this.streakText = this.add.text(0, 0, "Streak 0", { fontFamily:"sans-serif", fontSize:"22px", color:this.t.text }).setShadow(0,0,this.t.text,6,true,true);
    this.multText   = this.add.text(0, 0, "x1",       { fontFamily:"sans-serif", fontSize:"18px", color:this.t.text, alpha:0.9 }).setShadow(0,0,this.t.text,4,true,true);
    this.livesText  = this.add.text(0, 0, "♥♥♥",      { fontFamily:"sans-serif", fontSize:"24px", color:this.t.text }).setShadow(0,0,this.t.text,4,true,true);

    this.levelText  = this.add.text(0, 0, "", { fontFamily:"sans-serif", fontSize:"20px", color:this.t.text }).setShadow(0,0,this.t.text,6,true,true);
    this.targetText = this.add.text(0, 0, "", { fontFamily:"sans-serif", fontSize:"16px", color:this.t.text, alpha:0.9 });

    this.buffHudTitle = this.add.text(0, 0, "Buffs", { fontFamily:"sans-serif", fontSize:"14px", color:this.t.text, alpha:0.92 });
    this.buffHudLine  = this.add.text(0, 0, "",      { fontFamily:"sans-serif", fontSize:"14px", color:this.t.text, alpha:0.9 });

    this.buffIconRow = this.add.container(0, 0);

    this.uiRoot.add([
      this.leftPlate, this.rightPlate, this.topPlate,
      this.scoreText, this.livesText,
      this.streakText, this.multText,
      this.levelText, this.targetText,
      this.buffHudTitle, this.buffHudLine,
      this.buffIconRow
    ]);

    this.buildPauseButton();
  }

    // Center feedback text
    private showCenterHit = (msg: string, tint: number) => {
      this.centerFeedback?.destroy();
      const t = this.add.text(this.centerX, this.centerY, msg, {
        fontFamily: "sans-serif",
        fontSize: Math.round(34 * this.dp) + "px",
        fontStyle: "bold",
        color: "#ffffff",
      }).setOrigin(0.5);
      (t as any).setTint?.(tint);
      t.setScale(0.6);
      this.centerFeedback = t;

      this.tweens.add({
        targets: t,
        scale: 1.2,
        alpha: 0,
        duration: 700,
        ease: "Cubic.easeOut",
        onComplete: () => { t.destroy(); this.centerFeedback = undefined; }
      });
    };

  private buildPauseButton(){
    const old = this.uiRoot?.list.find(o => (o as any).__pauseBtn);
    if (old) (old as Phaser.GameObjects.GameObject).destroy();

    const R = Math.max(20 * this.dp, 16);
    const x = this.margin + R;
    const y = this.vh - this.margin - R;

    const group = this.add.container(0,0) as Phaser.GameObjects.Container & { __pauseBtn?: true };
    (group as any).__pauseBtn = true;

    const btnGfx = this.add.graphics({ x, y }).setDepth(10000);
    const draw = (hover = false) => {
      btnGfx.clear();
      btnGfx.fillStyle(hover ? 0xffffff : 0x0f141b, hover ? 0.18 : 0.85);
      btnGfx.fillCircle(0, 0, R);
      btnGfx.lineStyle(2, 0xffffff, hover ? 0.35 : 0.25);
      btnGfx.strokeCircle(0, 0, R);
      btnGfx.fillStyle(0xffffff, hover ? 0.95 : 0.9);
      const barH = Math.max(18 * this.dp, 14);
      btnGfx.fillRect(-5, -barH/2, 3, barH);
      btnGfx.fillRect( 2, -barH/2, 3, barH);
    };
    draw();

    const hitRadius = R + 24;
    const hit = this.add.circle(x + 21, y + 21, hitRadius, 0x000000, 0.001)
      .setDepth(10001)
      .setInteractive({
        hitArea: new Phaser.Geom.Circle(0, 0, hitRadius),
        hitAreaCallback: Phaser.Geom.Circle.Contains,
        useHandCursor: true,
      });

    hit.on("pointerdown", (_p, _lx, _ly, ev: any) => { ev?.stopPropagation(); draw(true); });
    hit.on("pointerup",   (_p, _lx, _ly, ev: any) => { ev?.stopPropagation(); this.togglePause(); draw(false); });
    hit.on("pointerover", () => draw(true));
    hit.on("pointerout",  () => draw(false));

    group.add([btnGfx, hit]);
    this.uiRoot!.add(group);
  }

  private relayout(){
    this.g.setPosition(this.centerX, this.centerY);

    const minSide = Math.min(this.vw, this.vh);
    this.R = Phaser.Math.Clamp(minSide * 0.34, 140, 360);

    const m = this.margin;

    const lPadX = Math.max(12 * this.dp, 10);
    const lPadY = Math.max(8 * this.dp, 6);

    const innerW = Math.max(this.scoreText.width, this.livesText.width);
    const innerH = this.scoreText.height + (6 * this.dp) + this.livesText.height;

    const minLeftW = Math.max(120 * this.dp, 100);
    const leftW = Math.max(innerW + lPadX * 2, minLeftW);
    const leftH = innerH + lPadY * 2;

    const lPlateX = m;
    const lPlateY = m;
    this.makePlate(this.leftPlate, lPlateX, lPlateY, leftW, leftH, 12);

    this.scoreText.setPosition(lPlateX + lPadX, lPlateY + lPadY);
    this.livesText.setPosition(lPlateX + lPadX, this.scoreText.y + this.scoreText.height + 6 * this.dp);

    const padX = Math.max(12 * this.dp, 10);
    const padY = Math.max(10 * this.dp, 8);
    const innerRight = this.vw - m - 6;

    this.streakText.setPosition(innerRight, m + 0).setOrigin(1, 0);
    this.multText.setPosition(innerRight, this.streakText.y + this.streakText.height + 8 * this.dp).setOrigin(1, 0);

    const iconY = this.multText.y + this.multText.height + 18 * this.dp;
    const { rowWidth, rowHeight } = this.renderBuffIcons(innerRight, iconY);

    this.hudRightAnchorX = innerRight;
    this.hudIconRowY = iconY;

    this.buffHudTitle.setPosition(innerRight, iconY + rowHeight + 10 * this.dp).setOrigin(1, 0);
    this.buffHudLine.setPosition(innerRight, this.buffHudTitle.y + this.buffHudTitle.height + 6 * this.dp).setOrigin(1, 0);

    const contentMaxW = Math.max(
      this.streakText.width,
      this.multText.width,
      rowWidth,
      Math.max(this.buffHudTitle.width, this.buffHudLine.width)
    );
    const contentTop = this.streakText.y;
    const contentBottom = this.buffHudLine.y + this.buffHudLine.height;

    const plateW = contentMaxW + padX * 2;
    const plateH = (contentBottom - contentTop) + padY * 2;
    const plateX = innerRight - plateW;
    const plateY = contentTop - padY;
    this.makePlate(this.rightPlate, plateX, plateY, plateW, plateH, 12);

    const plateCenterX = plateX + plateW / 2;
    this.streakText.setOrigin(0.5, 0).setX(plateCenterX);
    this.multText.setOrigin(0.5, 0).setX(plateCenterX);

    const topW = Math.max(300 * this.dp, 260);
    const topH = 64 * this.dp;
    this.makePlate(this.topPlate, this.centerX - topW/2, m - 10, topW, topH, 12);

    this.levelText.setFontSize(Math.round(22 * this.dp) + "px");
    this.targetText.setFontSize(Math.round(18 * this.dp) + "px");

    this.levelText.setPosition(this.centerX, m - 2).setOrigin(0.5, 0);
    this.targetText.setPosition(this.centerX, this.levelText.y + this.levelText.height + 2 * this.dp).setOrigin(0.5, 0);

    if (this.msgText) this.msgText.setPosition(this.centerX, this.vh - m * 0.5);
    this.buildPauseButton();

    this.levelText.setText(`${this.level.name}`);
    this.targetText.setText(`Target: ${this.level.targetScore}`);
    if (this.warnText) this.warnText.setPosition(this.centerX, this.centerY - this.R - 42);
  }

  private drawAnimatedBackground(){
    const t = this.t;
    this.gBg.clear();
    const a = 0.12 + 0.10 * (Math.sin(this.time.now * 0.0018) * 0.5 + 0.5);
    this.gBg.lineStyle(60, t.ring, a);
    this.gBg.strokeCircle(this.centerX, this.centerY, this.R + 46);
    this.gBg.fillStyle(0x000000, 0.35);
    this.gBg.fillRect(0, 0, this.vw, 20);
    this.gBg.fillRect(0, this.vh - 20, this.vw, 20);
  }

  update(_time: number, delta: number){
    const dt = delta || 16;
    if(!this.running){ this.drawFrame(); return; }

    const now = this.time.now;

    // Warps
    if (this.levelIndex >= 2) {
      if (!this.warpWarnActive && now >= this.warpWarnAt) {
        this.warpWarnActive = true;
        this.cameras.main.zoomTo(1.03, 120, "Sine.easeOut");
        this.time.delayedCall(140, () => this.cameras.main.zoomTo(1.0, 140, "Sine.easeIn"));
        if (!this.warnText) {
          this.warnText = this.add.text(this.centerX, this.centerY - this.R - 30, "!", {
            fontFamily:"sans-serif", fontSize:"20px", color:"#ffffff"
          }).setOrigin(0.5);
          this.tweens.add({ targets: this.warnText, y: this.centerY - this.R - 42, alpha: 0.0, duration: 360, onComplete: () => { this.warnText?.destroy(); this.warnText = undefined; } });
          SFX.play("warp_warn");
        }
      }

      if (now >= this.nextWarpAt) {
        const startNow = this.getZoneStartNow();
        const center = startNow + (this.zoneSize * this.zoneScale)/2;
        const diff   = Math.abs(Phaser.Math.Angle.WrapDegrees(this.pointerDeg - center));
        const nearHit = diff <= 10;
        if (nearHit && !this.warpPostponedOnce) {
          this.warpPostponedOnce = true;
          this.nextWarpAt = now + 400;
          this.warpWarnAt = this.nextWarpAt - 700;
          this.warnText?.destroy(); this.warnText = undefined;
          this.warpWarnActive = false;
        } else {
          this.performWarp();
          this.scheduleNextWarp();
          this.warpWarnActive = false;
          this.warpPostponedOnce = false;
          this.warnText?.destroy(); this.warnText = undefined;
        }
      }
    } else {
      this.warpWarnActive = false;
    }

    // Buff timers
    const wasHyper = this.isHyperActive();
    const wasSlow  = this.isSlowActive();
    if (this.hyperUntil && now >= this.hyperUntil) { this.hyperUntil = 0; if (wasHyper) SFX.play("hyper_end"); }
    if (this.slowUntil  && now >= this.slowUntil)  { this.slowUntil  = 0; if (wasSlow)  SFX.play("slow_end"); }
    if (wasHyper !== this.isHyperActive() || wasSlow !== this.isSlowActive()) this.updateBuffHud();

    const activeBurst = now < this.challengeUntil;
    this.zoneScale = activeBurst ? 0.7 : 1;

    if (this.level.zoneMotion !== "static") this.oscPhase += this.level.oscSpeed * (dt/1000);

    // Pointer move (NEW: apply skin speed mul)
    const speedMul = (this.isSlowActive() ? 0.6 : 1.0) * (this.skinTweaks.speedMul ?? 1.0);
    this.pointerDeg = (this.pointerDeg + this.pointerDir * ((this.speed * speedMul) * dt)/1000) % 360;

    // Speed ramp
    if (this.level.speedMode === "time") {
      const inc = (this.level.timeRampPerMs ?? 0.02) * dt;
      this.speed = Math.min(this.level.maxSpeed, this.speed + (activeBurst ? inc*2.5 : inc));
    }

    // Reverse checks
    if (this.level.zoneMotion === "oscillateReverse" && now >= this.nextReverseCheck) {
      this.nextReverseCheck = now + 2000;
      if (Math.random() < this.level.reverseChance) {
        this.pointerDir *= -1;
        this.cameras.main.flash(90, 255, 255, 255, false);
        SFX.play("reverse");
      }
    }

    // Bonus life
    if (this.levelIndex >= 4 && !this.bonusActive && now >= this.bonusCooldownUntil) {
      if (Math.random() < 0.02) {
        this.spawnBonusLife(now);
        SFX.play("bonus_spawn");
      }
    }

    // Level complete
    if (this.score >= this.level.targetScore) {
      const best = Save.get<number>("best", 0);
      if (this.score > best) Save.set("best", this.score);

      const prevUnlocked = Save.get<number>("unlockedLevel", 1);
      if (this.levelIndex >= prevUnlocked && this.levelIndex < LEVELS.length) {
        Save.set("unlockedLevel", this.levelIndex + 1);
      }
      this.endRun(true);
      return;
    }

    this.drawFrame();
  }

  private endRun(completed: boolean){
    try { (window as any)?.CrazyGames?.SDK?.gameplayStop(); } catch {}
    this.running = false;
    this.time.delayedCall(150, ()=> { SFX.play(completed ? "win" : "fail"); });

    this.time.delayedCall(600, async ()=> {
      if (completed) {
        try { await AdManager.showInterstitial(this); } catch {}
      }

      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        // If we just beat the final level, go to the Completion screen.
        if (completed && this.levelIndex >= LEVELS.length) {
          this.scene.start("completion", {
            stats: {
              score: this.score,
              maxCombo: this.maxStreak,
              misses: this.misses,
              // timeSec is optional; omit if you don't track run time.
            }
          });
        } else {
          // Normal flow (game over / next-level recap)
          this.scene.start("over", {
            score: this.score, level: this.levelIndex, completed,
            hits: this.hits, misses: this.misses, maxStreak: this.maxStreak,
            coins: Math.floor(this.score / 10)
          });
        }
      });

      this.cameras.main.fadeOut(220, 0, 0, 0);
    });
  }

  // ===== Pause Overlay =====
  private togglePause(){
    if (this.pauseLayer) this.closePauseOverlay();
    else this.openPauseOverlay();
  }

  private openPauseOverlay(){
    if (this.pauseLayer) return;
    this.running = false;
    try { (window as any)?.CrazyGames?.SDK?.gameplayStop(); } catch {}

    const vw = this.vw, vh = this.vh, dp = this.dp;

    // FIX: create container layer
    const layer = this.add.container(0, 0);

    const dim = this.add.rectangle(vw/2, vh/2, vw, vh, 0x000000, 0.65).setInteractive();
    layer.add(dim);

    const title = this.add.text(vw/2, vh/2 - 160*dp, "PAUSED", {
      fontFamily:"sans-serif", fontSize: Math.round(36*dp)+"px", color:this.t.text
    }).setOrigin(0.5);
    layer.add(title);

    const yBase = vh/2 - 30*dp;
    const resumeBtn  = new Button(this, vw/2, yBase +   0, "▶ RESUME", this.t.text).on("pointerup", ()=> { SFX.play("ui_click"); this.closePauseOverlay(); });
    const restartBtn = new Button(this, vw/2, yBase +  46*dp, "↻ RESTART", this.t.text).on("pointerup", ()=> { SFX.play("ui_click"); this.scene.restart({ level: this.levelIndex }); });
    const quitBtn    = new Button(this, vw/2, yBase +  92*dp, "🏠 QUIT TO TITLE", this.t.text).on("pointerup", ()=> { SFX.play("ui_click"); this.scene.start("title"); });
    layer.add(resumeBtn); layer.add(restartBtn); layer.add(quitBtn);

    // Volume slab
    const volCardW = 260*dp, volCardH = 64*dp, volCardX = vw/2, volCardY = (yBase + 92*dp) + 70*dp;
    const volCard = this.add.rectangle(volCardX, volCardY, volCardW, volCardH, 0x0b0f12, 0.98)
      .setStrokeStyle(2, 0xffffff, 0.12).setOrigin(0.5);
    layer.add(volCard);

    const volLabel = this.add.text(volCardX, volCardY - (volCardH/2) + 8*dp, "Volume", {
      fontFamily:"sans-serif", fontSize: Math.round(14*dp)+"px", color:this.t.text, alpha:0.9
    }).setOrigin(0.5, 0);
    layer.add(volLabel);

    const trackW = volCardW - 80*dp;
    const trackY = volCardY + 14*dp;
    const track  = this.add.rectangle(volCardX, trackY, trackW, 5*dp, 0xffffff, 0.22).setOrigin(0.5).setInteractive();
    layer.add(track);
    this.sliderTrack = track;

    const clamp = (v:number,min:number,max:number)=> Math.max(min, Math.min(max, v));
    const leftEdge = track.x - trackW/2;

    const thumbX = leftEdge + (clamp(this.sfxVolume, 0, 1) * trackW);
    const thumb  = this.add.ellipse(thumbX, trackY, 14*dp, 14*dp, 0xffffff, 0.95).setInteractive({ useHandCursor: true });
    layer.add(thumb);
    this.sliderThumb = thumb;

    this.input.setDraggable(thumb);
    const updateFromPointer = (px:number) => {
      const v = clamp((px - leftEdge) / trackW, 0, 1);
      this.sfxVolume = v;
      if (!this.muted) SFX.setVolume(this.sfxVolume);
      thumb.x = leftEdge + v * trackW;
    };
    track.on("pointerdown", (p: Phaser.Input.Pointer) => { updateFromPointer(p.x); SFX.play("ui_click"); });

    this.dragHandler = (_p: any, obj: any, dragX: number) => { if (obj === thumb) updateFromPointer(dragX); };
    this.input.on("drag", this.dragHandler);

    this.pauseLayer = layer;
  }

  private closePauseOverlay(){
    if (!this.pauseLayer) return;
    if (this.dragHandler) { this.input.off("drag", this.dragHandler); this.dragHandler = undefined; }
    this.pauseLayer.destroy(); this.pauseLayer = undefined;
    this.sliderTrack = undefined; this.sliderThumb = undefined;
    this.running = true;
    try { (window as any)?.CrazyGames?.SDK?.gameplayStart(); } catch {}
    this.msgText.setText("Tap when the pointer is between the guide lines!");
    this.relayout();
  }

  private refreshPauseHudIfOpen(){
    if (this.pauseLayer && this.sliderTrack && this.sliderThumb) {
      const trackW = this.sliderTrack.width;
      const left = (this.sliderTrack.x - trackW/2);
      this.sliderThumb.x = left + this.sfxVolume * trackW;
    }
  }

  private performWarp(){
    this.zoneStartBase = Phaser.Math.Wrap(this.zoneStartBase + Phaser.Math.Between(70, 160), 0, 360);
    this.cameras.main.flash(70, 255, 255, 255, false);
  }

  private spawnBonusLife(now: number){
    this.bonusActive = true;
    this.bonusStartDeg = Phaser.Math.Between(0, 359);
    this.bonusSizeDeg = Phaser.Math.Between(18, 26);
    this.bonusExpireAt = now + Phaser.Math.Between(2200, 3200);
  }

  private getZoneStartNow(): number {
    const base = this.zoneStartBase;
    if (this.level.zoneMotion === "static") return base;
    const amp = this.level.oscAmplitudeDeg;
    const offset = Math.sin(this.oscPhase) * amp;
    return Phaser.Math.Wrap(base + offset, 0, 360);
  }

  // NEW: thresholds helper so visuals & scoring share the same windows
  private getHitThresholds() {
    const f = this.skinTweaks.zoneForgiveness ?? 0;
    return {
      good: 14 + f,
      great: 9 + f,
      perfect: 4, // don’t inflate “perfect” windows—keep that skillful
    };
  }

  private drawFrame(){
    const t = this.t, g = this.g;
    g.clear();

    // Thicker main ring for readability
    g.lineStyle(12, t.ring, 1);
    g.strokeCircle(0, 0, this.R);

    // Hyper halo
    if (this.isHyperActive()) {
      const pulse = (Math.sin(this.time.now * 0.008) + 1) / 2;
      g.lineStyle(26, t.ring, 0.16 + pulse * 0.16);
      g.strokeCircle(0, 0, this.R + 6);
    }

    // Combo glow tiers
    const tier = Math.floor(this.streak / 10);
    if (tier > 0) {
      const strength = tier >= 3 ? 1.0 : tier === 2 ? 0.6 : 0.3;
      const pulse = (Math.sin(this.time.now * 0.006) + 1) / 2;
      const alpha = 0.16 + 0.34 * strength * pulse;
      g.lineStyle(18, t.ring, alpha * 0.9); g.strokeCircle(0, 0, this.R + 6);
      g.lineStyle(22, t.ring, alpha * 0.6); g.strokeCircle(0, 0, this.R + 14);
    }

    // Zone arc thicker
    const startNow = this.getZoneStartNow();
    const sizeNow = this.zoneSize * this.zoneScale;
    g.lineStyle(14, t.zone, 1);
    g.beginPath();
    g.arc(0, 0, this.R, Phaser.Math.DegToRad(startNow), Phaser.Math.DegToRad(startNow + sizeNow));
    g.strokePath();

    // Guide ticks — match thresholds w/ forgiveness
    const { good, great, perfect } = this.getHitThresholds();
    const half = sizeNow / 2;
    const centerDeg = startNow + half;
    const tickIfInside = (offset: number, color: number, alpha=0.8) => {
      if (Math.abs(offset) <= half) this.drawGuideTick(centerDeg + offset, color, alpha);
    };
    tickIfInside(-good,  0xffdc5e, 0.8);
    tickIfInside(-great, 0xffa64d, 0.85);
    tickIfInside(+great, 0xffa64d, 0.85);
    tickIfInside(+good,  0xffdc5e, 0.8);
    tickIfInside(0, this.t.good, 0.98);
    // (perfect marker remains center)

    // Warp warn ring
    if (this.levelIndex >= 2 && this.warpWarnActive) {
      g.lineStyle(4, 0xffffff, 0.35);
      g.strokeCircle(0, 0, this.R + 16);
    }

    // Bonus life arc
    const now = this.time.now;
    if (this.bonusActive) {
      if (now < this.bonusExpireAt) {
        g.lineStyle(10, 0x39ff14, 1);
        g.beginPath();
        g.arc(0, 0, this.R + 22, Phaser.Math.DegToRad(this.bonusStartDeg), Phaser.Math.DegToRad(this.bonusStartDeg + this.bonusSizeDeg));
        g.strokePath();
      } else {
        this.bonusActive = false;
        this.bonusCooldownUntil = now + Phaser.Math.Between(7000, 11000);
      }
    }

    // Pointer + skin FX
    const a = Phaser.Math.DegToRad(this.pointerDeg);
    const px = this.centerX + Math.cos(a)*this.R;
    const py = this.centerY + Math.sin(a)*this.R;
    this.drawPointerSkin(this.activeSkin, Math.cos(a)*this.R, Math.sin(a)*this.R); // local coords

    // keep classic clean (no gimmick visuals)
    if (this.activeSkin !== "classic") {
      this.updateSkinTrail(this.activeSkin, px, py);
      this.drawPointerAura(this.activeSkin, px, py);
    }

    // HUD refresh
    this.scoreText.setText(String(this.score));
    this.streakText.setText("Streak " + this.streak);
    this.multText.setText("x" + this.multiplier);
    this.livesText.setText("♥".repeat(this.lives).padEnd(3," "));
    this.updateBuffHud();

    // Legendary milestone confetti
    if (this.activeSkin === "legendary_halo" && this.score >= this.nextScoreMilestone) {
      this.microConfetti(px, py);
      this.nextScoreMilestone += 50;
    }
  }

  private drawPointerSkin(id: SkinId, x: number, y: number){
    const g = this.g;
    const whiteCore = (r: number) => { g.lineStyle(2, 0xffffff, 1); g.strokeCircle(x, y, r); };
    switch(id){
      case "classic":
        g.fillStyle(this.t.pointer, 1); g.fillCircle(x, y, 14); whiteCore(14); break;

      case "lightning_bolt":
        g.fillStyle(0x35e3ff,1);
        g.beginPath(); g.moveTo(x+11, y-16); g.lineTo(x-3, y); g.lineTo(x+9, y);
        g.lineTo(x-8, y+16); g.lineTo(x+3, y-3); g.lineTo(x-8, y-3); g.closePath(); g.fillPath();
        whiteCore(19);
        break;

      case "pixel_spark":
        g.fillStyle(0xff66cc,1); g.fillRect(x-10,y-10,20,20);
        g.lineStyle(2, 0xffffff, 1); g.strokeRect(x-10,y-10,20,20);
        break;

      case "cyber_shard":
        g.fillStyle(0x2ee6a8,1);
        g.beginPath(); g.moveTo(x,y-16); g.lineTo(x+12,y); g.lineTo(x,y+16); g.lineTo(x-12,y); g.closePath(); g.fillPath();
        whiteCore(19);
        break;

      case "starburst":
        g.fillStyle(0xffdc5e,1); g.fillRect(x-4,y-18,8,36); g.fillRect(x-18,y-4,36,8);
        whiteCore(19);
        break;

      case "vortex_ring":
        g.lineStyle(5,0x9b6eff,1); g.strokeCircle(x,y,16);
        whiteCore(19);
        break;

      case "plasma_flame":
        g.fillStyle(0xff6a6a,1);
        g.beginPath(); g.moveTo(x, y-18); g.lineTo(x+14, y); g.lineTo(x, y+18); g.lineTo(x-14, y); g.closePath(); g.fillPath();
        whiteCore(19);
        break;

      case "void_glitch":
        g.lineStyle(3,0x00ffea,1); g.strokeRect(x-16,y-16,32,32);
        g.lineStyle(2,0xff00aa,1); g.strokeRect(x-12,y-12,24,24);
        whiteCore(19);
        break;

      case "chroma_dragon":
        g.fillStyle(0x00ffd5,1);
        g.beginPath(); g.moveTo(x,y-18); g.lineTo(x+18,y); g.lineTo(x,y+18); g.lineTo(x-18,y); g.closePath(); g.fillPath();
        g.lineStyle(2,0xff33cc,1); g.strokeCircle(x,y,12);
        whiteCore(19);
        break;

      case "legendary_halo":
        g.lineStyle(5,0xf1c40f,1); g.strokeCircle(x,y,16);
        g.lineStyle(2,0xffffff,1); g.strokeCircle(x,y,12);
        break;
    }
  }

  // Continuous aura layers for certain skins
  private drawPointerAura(id: SkinId, wx: number, wy: number) {
    const addRing = (r: number, color: number, alpha: number, width = 3) => {
      const g = this.add.graphics({ x: wx, y: wy });
      g.setBlendMode(Phaser.BlendModes.ADD);
      g.lineStyle(width, color, alpha);
      g.strokeCircle(0, 0, r);
      this.time.delayedCall(16, () => g.destroy());
    };

    if (id === "vortex_ring") {
      const pulse = (Math.sin(this.time.now * 0.012) + 1) / 2;
      addRing(22, 0x9b6eff, 0.45 + pulse * 0.25, 4);
      addRing(28, 0x9b6eff, 0.35 + pulse * 0.2, 3);
    } else if (id === "legendary_halo") {
      const pulse = (Math.sin(this.time.now * 0.010) + 1) / 2;
      addRing(24, 0xf1c40f, 0.55 + pulse * 0.25, 4);
      addRing(34, 0xf1c40f, 0.35 + pulse * 0.2, 3);
      addRing(14, 0xffffff, 0.8, 1.5);
    }
  }

  // Movement trail (denser)
  private updateSkinTrail(id: SkinId, wx: number, wy: number) {
    if (id === "classic") return; // classic stays clean

    const dx = wx - this.lastPointerWorld.x;
    const dy = wy - this.lastPointerWorld.y;
    const dist2 = dx*dx + dy*dy;
    this.lastPointerWorld = { x: wx, y: wy };

    if (dist2 <= 9) return;

    const spawn = (offset = 0) => {
      const dot = this.add.graphics({ x: wx + Phaser.Math.Between(-offset, offset), y: wy + Phaser.Math.Between(-offset, offset) });
      let color = 0xffffff;
      let shape: "circle" | "diamond" | "square" = "circle";

      switch (id) {
        case "legendary_halo":  color = 0xf1c40f; shape = "circle"; break;
        case "lightning_bolt": color = 0x35e3ff; shape = "circle"; break;
        case "cyber_shard":    color = 0x2ee6a8; shape = "diamond"; break;
        case "pixel_spark":    color = 0xff66cc; shape = "square"; break;
        case "plasma_flame":   color = 0xff6a6a; shape = "circle"; break;
        default: color = 0xffffff; shape = "circle"; break;
      }

      const size = 7;
      dot.setBlendMode(Phaser.BlendModes.ADD);
      if (shape === "circle") { dot.fillStyle(color, 1); dot.fillCircle(0, 0, size); }
      if (shape === "square") { dot.fillStyle(color, 1); dot.fillRect(-size, -size, size*2, size*2); }
      if (shape === "diamond") {
        dot.fillStyle(color, 1);
        dot.beginPath(); dot.moveTo(0, -size); dot.lineTo(size, 0); dot.lineTo(0, size); dot.lineTo(-size, 0); dot.closePath(); dot.fillPath();
      }

      this.tweens.add({
        targets: dot,
        alpha: { from: 1, to: 0 },
        y: wy + 2,
        duration: 650,
        ease: "Cubic.easeOut",
        onComplete: () => dot.destroy(),
      });
    };

    spawn(2);
    spawn(4);
  }

  private drawGuideTick(deg: number, color: number, alpha=0.95){
    const g = this.g;
    const a = Phaser.Math.DegToRad(deg);
    const r1 = this.R - 6, r2 = this.R + 6;
    const x1 = Math.cos(a)*r1, y1 = Math.sin(a)*r1;
    const x2 = Math.cos(a)*r2, y2 = Math.sin(a)*r2;
    g.lineStyle(3, color, alpha);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokePath();
  }

  private pointerInArc(_pointerDeg: number, startDeg: number, sizeDeg: number){
    const center = startDeg + sizeDeg/2;
    const diff   = Math.abs(Phaser.Math.Angle.WrapDegrees(this.pointerDeg - center));
    return diff <= sizeDeg/2;
  }

  private basePointsFor(level: number, grade: HitGrade): number {
    const base: Record<Exclude<HitGrade,"miss">, number> = { perfect:15, great:10, good:6 };
    const bonus = level >= 7 ? 6 : level >= 4 ? 4 : 0;
    const key = grade === "perfect" ? "perfect" : grade === "great" ? "great" : "good";
    let pts = base[key] + bonus;

    // NEW: perfect bonus per skin
    if (grade === "perfect") pts += (this.skinTweaks.perfectBonus ?? 0);

    return pts;
  }

  // ===== Buffs =====
  private grantStreakBuffIfAny(){
    if (this.streak > 0 && this.streak % 10 === 0) {
      const idx = (Math.floor(this.streak / 10) - 1) % this.buffOrder.length;
      const id = this.buffOrder[idx];
      this.grantBuff(id);
      this.emitRingSpark();
    }
  }

  private grantBuff(id: BuffId){
    this.ownedBuffs.add(id);
    this.cameras.main.flash(120, 50, 255, 180);
    this.time.delayedCall(140, () => this.cameras.main.flash(100, 50, 255, 180));
    this.cameras.main.shake(120, 0.008);

    if (id === "shield") SFX.play("shield_ready");
    if (id === "hyper")  SFX.play("hyper_ready");
    if (id === "life")   SFX.play("bonus_collect");
    if (id === "slow")   SFX.play("slow_ready");

    const label = this.buffLabel(id), key = this.buffKey(id);
    const px = this.centerX, py = this.targetText.y + this.targetText.height + 6;
    const popup = this.add.text(px, py, `${label} READY (${key})`, {
      fontFamily: "sans-serif", fontSize: "22px", fontStyle: "bold", color: "#ffffff"
    }).setOrigin(0.5, 0);
    (popup as any).setTint?.(this.t.good);
    popup.setScale(0.6);
    this.tweens.add({ targets: popup, scale: 1.2, duration: 150, yoyo: true, onComplete: () => {
      this.tweens.add({ targets: popup, y: popup.y - 34, alpha: 0, duration: 900, onComplete: () => popup.destroy() });
    }});

    this.updateBuffHud();
  }

  private tryActivateBuff(id: BuffId){
    if (!this.ownedBuffs.has(id)) return;

    if (id === "shield") {
      this.activeShield = true;
      this.ownedBuffs.delete("shield");
      this.flashBuffOn("Shield ACTIVE");
      SFX.play("shield_on");
      this.updateBuffHud();
      return;
    }

    if (id === "life") {
      if (this.lives < 3) {
        this.lives++;
        this.ownedBuffs.delete("life");
        this.flashBuffOn("+1 Life");
        SFX.play("bonus_collect");
        this.updateBuffHud();
      } else {
        this.quickPopupNearScore("Life full — save it for later");
      }
      return;
    }

    const now = this.time.now;
    if (id === "hyper") {
      this.hyperUntil = now + 10000;
      this.ownedBuffs.delete("hyper");
      this.flashBuffOn("HYPER x2 (10s)");
      SFX.play("hyper_on");
      this.updateBuffHud();
      return;
    }

    if (id === "slow") {
      this.slowUntil = now + 10000;
      this.ownedBuffs.delete("slow");
      this.flashBuffOn("SLOW (10s)");
      SFX.play("slow_on");
      this.updateBuffHud();
      return;
    }
  }

  private isHyperActive(){ return this.time.now < this.hyperUntil; }
  private isSlowActive(){  return this.time.now < this.slowUntil; }

  private flashBuffOn(msg: string){
    this.cameras.main.flash(100, 20, 255, 200);
    const px = this.centerX, py = this.targetText.y + this.targetText.height + 6;
    const t = this.add.text(px, py, msg, { fontFamily:"sans-serif", fontSize:"20px", color:"#ffffff" }).setOrigin(0.5, 0);
    (t as any).setTint?.(this.t.good);
    this.tweens.add({ targets:t, y: t.y - 24, alpha: 0, duration: 800, onComplete: ()=> t.destroy() });
  }

  private quickPopupNearScore(msg: string){
    const px = this.centerX, py = this.targetText.y + this.targetText.height + 6;
    const t = this.add.text(px, py, msg, { fontFamily:"sans-serif", fontSize:"16px", color:"#ffffff" }).setOrigin(0.5, 0).setAlpha(0.95);
    (t as any).setTint?.(0xffdc5e);
    this.tweens.add({ targets: t, y: t.y - 18, alpha: 0, duration: 700, onComplete: ()=> t.destroy() });
  }

  private buffLabel(id: BuffId){ switch(id){ case "shield": return "SHIELD"; case "hyper": return "HYPER"; case "life": return "+LIFE"; case "slow": return "SLOW"; } }
  private buffKey(id: BuffId){   switch(id){ case "shield": return "Q"; case "hyper": return "E"; case "life": return "T"; case "slow": return "R"; } }

  private updateBuffHud(){
    this.renderBuffIcons(this.hudRightAnchorX, this.hudIconRowY);
    const ready = ["shield","hyper","life","slow"]
      .filter(id => this.ownedBuffs.has(id as BuffId))
      .map(id => `[${this.buffKey(id as BuffId)}] ${this.buffLabel(id as BuffId)}`);

    const activeBits: string[] = [];
    if (this.activeShield) activeBits.push("Shield ACTIVE");
    if (this.isHyperActive()) activeBits.push(`Hyper ${Math.ceil((this.hyperUntil - this.time.now)/1000)}s`);
    if (this.isSlowActive())  activeBits.push(`Slow ${Math.ceil((this.slowUntil  - this.time.now)/1000)}s`);

    this.buffHudLine.setText(
      (ready.length ? ready.join("  ") : "—") +
      (activeBits.length ? `   |   ${activeBits.join("  ")}` : "")
    );
  }

  // ===== Core hit/miss =====
  private tryHit(){
    if(!this.running) return;

    const startNow = this.getZoneStartNow();
    const sizeNow = this.zoneSize * this.zoneScale;
    const center = startNow + sizeNow/2;
    const diff   = Math.abs(Phaser.Math.Angle.WrapDegrees(this.pointerDeg - center));

    const th = this.getHitThresholds();
    let grade: HitGrade = diff<=th.perfect?"perfect": diff<=th.great?"great": diff<=th.good?"good":"miss";

    // Miss forgiveness (per skin)
    if (grade === "miss" && (this.skinTweaks.missForgive ?? 0) > 0 && Math.random() < this.skinTweaks.missForgive) {
      grade = "good";
      this.quickPopupNearScore("Saved!");
    }

    // Bonus life arc
    if (this.bonusActive && this.pointerInArc(this.pointerDeg, this.bonusStartDeg, this.bonusSizeDeg)) {
      if (this.lives < 3) { this.lives++; SFX.play("bonus_collect"); }
      this.bonusActive = false;
      this.bonusCooldownUntil = this.time.now + Phaser.Math.Between(8000, 12000);
      if (grade === "miss") return;
    }

    if(grade === "miss") {
      this.onMiss();
      this.showCenterHit("MISS", this.t.bad);
      return;
    }

    // SFX
    if (grade === "perfect") SFX.play("hit_perfect");
    else if (grade === "great") SFX.play("hit_great");
    else SFX.play("hit_good");

    const base = this.basePointsFor(this.levelIndex, grade);
    this.streak++;
    if (this.streak > this.maxStreak) this.maxStreak = this.streak;
    this.multiplier = 1 + Math.floor(this.streak / 10);
    this.hits++;

    const hyperMul = this.isHyperActive() ? 2 : 1;
    this.score += base * this.multiplier * hyperMul;

    this.grantStreakBuffIfAny();
    this.cameras.main.flash(70, 20, 255, 200);

    const color =
      grade === "perfect" ? this.t.good :
      grade === "great"   ? 0xffa64d :
                            0xffdc5e;
    this.showCenterHit(grade.toUpperCase(), color);

    // Skin hit FX at pointer
    const a = Phaser.Math.DegToRad(this.pointerDeg);
    const px = this.centerX + Math.cos(a)*this.R;
    const py = this.centerY + Math.sin(a)*this.R;
    this.skinOnHit(this.activeSkin, grade, px, py);

    if (this.level.speedMode === "perHit" && this.level.perHitInc) {
      const inc = this.level.perHitInc[grade] ?? 0;
      this.speed = Math.min(this.level.maxSpeed, this.speed + inc);
    }

    this.zoneStartBase = Phaser.Math.Wrap(this.zoneStartBase + Phaser.Math.Between(24, 80), 0, 360);

    // NEW: apply shrink multiplier per skin
    const shrink = (this.level.shrinkRate) * (this.skinTweaks.shrinkMul ?? 1);
    this.zoneSize = Math.max(18, this.zoneSize - shrink);

    if (this.streak % this.level.burstEvery === 0) {
      this.challengeUntil = this.time.now + 3000;
      this.cameras.main.flash(80, 255, 255, 255, false);
    }
  }

  private async onMiss(){
    if (this.activeShield) {
      this.activeShield = false;
      this.quickPopupNearScore("Shield absorbed a miss!");
      SFX.play("shield_absorb");
      this.updateBuffHud();
      return;
    }

    const isFatal = (this.lives - 1) <= 0;
    if (isFatal && !this.reviveUsed) {
      this.reviveSnapshot = this.captureReviveState();
      this.running = false;
      const overlay = this.makeLoadingOverlay("Watch an ad to continue…");
      try {
        const result = await AdManager.showReward(this);
        overlay.destroy(true);

        if (result === "completed") {
          this.reviveUsed = true;
          this.applyReviveState(this.reviveSnapshot!, true);
          this.toast("Continue granted", this.t.good);
          SFX.play("bonus_collect");
          this.running = true;
          return;
        } else {
          this.toast("Ad canceled", 0xffdc5e);
        }
      } catch {
        overlay.destroy(true);
        this.toast("Ad failed", 0xffdc5e);
      }
      this.running = true;
    }

    SFX.play("miss");
    this.misses++;

    if (this.lives === 1) {
      this.cameras.main.flash(300, 255, 40, 40);
      this.cameras.main.shake(280, 0.025);
    } else {
      this.cameras.main.shake(160, 0.004);
    }

    this.streak = 0;
    this.multiplier = 1;

    this.lives--;
    if(this.lives <= 0){
      const best = Save.get<number>("best", 0);
      if(this.score > best) Save.set("best", this.score);
      this.endRun(false);
      return;
    }

    this.speed = Math.max(this.level.baseSpeed, this.speed * 0.9);
  }

  // ==== Revive helpers ====
  private captureReviveState(): ReviveState {
    const now = this.time.now;
    return {
      score: this.score, streak: this.streak, multiplier: this.multiplier, speed: this.speed,
      R: this.R, pointerDeg: this.pointerDeg, pointerDir: this.pointerDir,
      zoneStartBase: this.zoneStartBase, zoneSize: this.zoneSize,
      challengeMsLeft: Math.max(0, this.challengeUntil - now),
      zoneScale: this.zoneScale, oscPhase: this.oscPhase,
      nextReverseCheckMsLeft: Math.max(0, this.nextReverseCheck - now),
      nextWarpMsLeft: isFinite(this.nextWarpAt) ? Math.max(0, this.nextWarpAt - now) : Number.POSITIVE_INFINITY,
      warpWarnMsLeft: isFinite(this.warpWarnAt) ? Math.max(0, this.warpWarnAt - now) : Number.POSITIVE_INFINITY,
      warpWarnActive: this.warpWarnActive,
      warpPostponedOnce: this.warpPostponedOnce,
      bonusActive: this.bonusActive,
      bonusStartDeg: this.bonusStartDeg,
      bonusSizeDeg: this.bonusSizeDeg,
      bonusMsLeft: this.bonusActive ? Math.max(0, this.bonusExpireAt - now) : 0,
      bonusCooldownMsLeft: Math.max(0, this.bonusCooldownUntil - now),
      ownedBuffs: Array.from(this.ownedBuffs),
      activeShield: this.activeShield,
      hyperMsLeft: this.isHyperActive() ? Math.max(0, this.hyperUntil - now) : 0,
      slowMsLeft:  this.isSlowActive()  ? Math.max(0, this.slowUntil  - now) : 0,
      activeSkin: this.activeSkin,
    };
  }

  private applyReviveState(s: ReviveState, forceLivesOne = false){
    const now = this.time.now;

    this.score = s.score; this.streak = s.streak; this.multiplier = s.multiplier; this.speed = s.speed;
    this.R = s.R; this.pointerDeg = s.pointerDeg; this.pointerDir = s.pointerDir;
    this.zoneStartBase = s.zoneStartBase; this.zoneSize = s.zoneSize;

    this.challengeUntil = s.challengeMsLeft > 0 ? now + s.challengeMsLeft : 0;
    this.zoneScale = s.zoneScale; this.oscPhase = s.oscPhase;
    this.nextReverseCheck = s.nextReverseCheckMsLeft > 0 ? now + s.nextReverseCheckMsLeft : now;

    this.nextWarpAt = isFinite(s.nextWarpMsLeft) ? now + s.nextWarpMsLeft : Number.POSITIVE_INFINITY;
    this.warpWarnAt = isFinite(s.warpWarnMsLeft) ? now + s.warpWarnMsLeft : Number.POSITIVE_INFINITY;
    this.warpWarnActive = s.warpWarnActive;
    this.warpPostponedOnce = s.warpPostponedOnce;
    this.warnText?.destroy(); this.warnText = undefined;

    this.bonusActive = s.bonusActive;
    this.bonusStartDeg = s.bonusStartDeg; this.bonusSizeDeg = s.bonusSizeDeg;
    this.bonusExpireAt = s.bonusMsLeft > 0 ? now + s.bonusMsLeft : 0;
    this.bonusCooldownUntil = now + s.bonusCooldownMsLeft;

    this.ownedBuffs = new Set(s.ownedBuffs);
    this.activeShield = s.activeShield;
    this.hyperUntil = s.hyperMsLeft > 0 ? now + s.hyperMsLeft : 0;
    this.slowUntil  = s.slowMsLeft  > 0 ? now + s.slowMsLeft  : 0;

    this.activeSkin = s.activeSkin;
    this.skinTweaks = getTweaksForSkin(this.activeSkin); // ensure tweaks re-applied

    if (forceLivesOne) this.lives = 1;
    this.running = true;
    this.relayout();
  }

  private makeLoadingOverlay(msg: string){
    const layer = this.add.container(0, 0);
    const dim = this.add.rectangle(this.centerX, this.centerY, this.vw, this.vh, 0x000000, 0.6).setOrigin(0.5).setInteractive();
    const card = this.add.rectangle(this.centerX, this.centerY, 320, 120, 0x0b0f12, 0.98).setStrokeStyle(2, 0xffffff, 0.12).setOrigin(0.5);
    const label = this.add.text(this.centerX, this.centerY, msg, { fontFamily:"sans-serif", fontSize:"18px", color:this.t.text }).setOrigin(0.5);
    layer.add([dim, card, label]);
    return layer;
  }

  private toast(msg: string, tint: number){
    const t = this.add.text(this.centerX, this.centerY + 160, msg, { fontFamily:"sans-serif", fontSize:"18px", color:"#ffffff" }).setOrigin(0.5).setAlpha(0.95);
    (t as any).setTint?.(tint);
    this.tweens.add({ targets:t, y:t.y-24, alpha:0, duration:800, onComplete: ()=> t.destroy() });
  }

  private floatingText(msg: string, color: number){
    const t = this.add.text(this.centerX, this.centerY + 210, msg, { fontFamily:"sans-serif", fontSize:"26px", color:"#ffffff" }).setOrigin(0.5);
    (t as any).setTint?.(color);
    this.tweens.add({ targets:t, y:t.y-30, alpha:0, duration:600, onComplete: ()=> t.destroy() });
  }

  // Buff icons row (returns size for layout)
  private renderBuffIcons(anchorRightX: number, y: number): { rowWidth: number; rowHeight: number } {
    if (!this.buffIconRow) return { rowWidth: 0, rowHeight: 0 };

    this.buffIconRow.removeAll(true);

    const size = Math.max(18 * this.dp, 14);
    const cellW = Math.max(34 * this.dp, size + 14);
    const cellH = size + 10 * this.dp;
    const gap   = Math.max(12 * this.dp, 10);
    const rowHeight = cellH;

    const makeIcon = (label: string, tint: number, ready: boolean, active: boolean) => {
      const g = this.add.graphics();
      const rx = cellW, ry = cellH, r = 10;
      const baseAlpha = active ? 1 : ready ? 0.95 : 0.35;

      g.fillStyle(0x0f141b, 0.92);
      g.fillRoundedRect(-rx/2, -ry/2, rx, ry, r);
      g.lineStyle(2, 0xffffff, 0.12);
      g.strokeRoundedRect(-rx/2, -ry/2, rx, ry, r);

      if (ready) {
        g.lineStyle(active ? 3 : 2.5, tint, active ? 0.95 : 0.7);
        g.strokeRoundedRect(-rx/2, -ry/2, rx, ry, r);
      }

      g.fillStyle(tint, baseAlpha);
      g.fillCircle(0, 0, (size * 0.58));
      g.lineStyle(1.5, 0x000000, baseAlpha * 0.35);
      g.strokeCircle(0, 0, (size * 0.58));

      const t = this.add.text(0, 0, label, {
        fontFamily: "sans-serif",
        fontSize: Math.round(13 * this.dp) + "px",
        fontStyle: ready ? "bold" : "normal",
        color: "#ffffff",
        alpha: baseAlpha
      }).setOrigin(0.5).setShadow(0, 0, "#000", 6, true, true);

      const c = this.add.container(0, 0, [g, t]);

      if (active) {
        this.tweens.add({ targets: c, scale: 1.12, yoyo: true, repeat: -1, duration: 600, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: g, alpha: 1, yoyo: true, repeat: -1, duration: 600, ease: "Sine.easeInOut" });
      }
      return c;
    };

    const entries = [
      { id: "shield", label: "Q", tint: 0x2ee6a8, ready: this.ownedBuffs.has("shield"), active: this.activeShield },
      { id: "hyper",  label: "E", tint: 0xffdc5e, ready: this.ownedBuffs.has("hyper"),  active: this.isHyperActive() },
      { id: "life",   label: "T", tint: 0x39ff14, ready: this.ownedBuffs.has("life"),   active: false },
      { id: "slow",   label: "R", tint: 0x9b6eff, ready: this.ownedBuffs.has("slow"),   active: this.isSlowActive() },
    ];

    let x = anchorRightX;
    const toAdd: Phaser.GameObjects.Container[] = [];
    for (const e of entries) {
      const icon = makeIcon(e.label, e.tint, e.ready, e.active);
      icon.setPosition(x - cellW/2, y);
      x -= (cellW + gap);
      toAdd.push(icon);
    }
    this.buffIconRow.add(toAdd);

    const rowWidth = entries.length * cellW + (entries.length - 1) * gap;
    return { rowWidth, rowHeight };
  }

  // ===== Particle helpers =====
  private emitPointerBurst(x: number, y: number){
    this.burstEmitter?.destroy();
    this.burstEmitter = this.add.particles(x, y, this.dotKey, {
      speed: { min: 120, max: 260 },
      angle: { min: 0, max: 360 },
      gravityY: 0,
      lifespan: 520,
      quantity: 28,
      scale: { start: 1.0, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [ this.t.good, this.t.ring, 0xffffff ],
      blendMode: "ADD"
    });
    this.burstEmitter.setDepth(100);
    this.time.delayedCall(560, () => { this.burstEmitter?.destroy(); this.burstEmitter = undefined; });
  }

  private emitRingSpark(){
    const mgr = this.add.particles(0, 0, this.dotKey, {
      emitZone: { type: "edge", source: new Phaser.Geom.Circle(this.centerX, this.centerY, this.R), quantity: 48 },
      speed: { min: 60, max: 160 },
      lifespan: 520,
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [ this.t.ring, this.t.zone ],
      blendMode: "ADD"
    });
    mgr.setDepth(-100);
    this.time.delayedCall(560, () => mgr.destroy());
  }

  // ===== Skin FX helpers =====
  private ringPulseAt(x: number, y: number, colorA: number, colorB?: number, radius = 30) {
    const g = this.add.graphics({ x, y });
    g.setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(5, colorA, 0.95);
    g.strokeCircle(0, 0, radius);
    if (colorB !== undefined) {
      g.lineStyle(3, colorB, 0.85);
      g.strokeCircle(0, 0, radius * 0.65);
    }
    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0 },
      scale: { from: 1, to: 1.6 },
      duration: 700,
      ease: "Cubic.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  private emberBurstAt(x: number, y: number) {
    for (let i = 0; i < 14; i++) {
      const s = this.add.graphics({ x, y });
      s.setBlendMode(Phaser.BlendModes.ADD);
      s.fillStyle(0xff6a6a, 1);
      s.fillCircle(0, 0, Phaser.Math.Between(3,4));
      const ang = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
      const d = Phaser.Math.Between(60, 100);
      this.tweens.add({
        targets: s,
        x: x + Math.cos(ang) * d,
        y: y + Math.sin(ang) * d,
        alpha: { from: 1, to: 0 },
        duration: 700,
        ease: "Cubic.easeOut",
        onComplete: () => s.destroy(),
      });
    }
  }

  private glitchSquaresAt(x: number, y: number) {
    const g = this.add.graphics({ x, y });
    g.setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(3, 0x00ffea, 1); g.strokeRect(-14, -14, 28, 28);
    g.lineStyle(2, 0xff00aa, 1); g.strokeRect(-11, -11, 22, 22);
    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0 },
      x: x + Phaser.Math.Between(-10, 10),
      y: y + Phaser.Math.Between(-10, 10),
      rotation: Phaser.Math.FloatBetween(-0.2, 0.2),
      duration: 380,
      ease: "Sine.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  private microConfetti(x: number, y: number) {
    for (let i = 0; i < 24; i++) {
      const g = this.add.graphics({ x, y });
      const c = Phaser.Display.Color.HSVColorWheel()[Phaser.Math.Between(0, 359)].color;
      g.setBlendMode(Phaser.BlendModes.ADD);
      g.fillStyle(c, 1); g.fillRect(-1, -1, 2, 2);
      const dx = Phaser.Math.Between(-90, 90);
      const dy = Phaser.Math.Between(-140, -60);
      this.tweens.add({
        targets: g,
        x: x + dx, y: y + dy,
        alpha: { from: 1, to: 0 },
        duration: Phaser.Math.Between(420, 640),
        ease: "Cubic.easeOut",
        onComplete: () => g.destroy(),
      });
    }
  }

  private skinOnHit(id: SkinId, grade: HitGrade, x: number, y: number) {
    if (id === "pixel_spark") {
      this.ringPulseAt(x, y, 0xff66cc, undefined, 30);
    } else if (id === "starburst") {
      this.ringPulseAt(x, y, 0xffdc5e, 0xffa64d, 32);
    } else if (id === "plasma_flame") {
      if (grade === "great" || grade === "perfect") this.emberBurstAt(x, y);
    } else if (id === "void_glitch") {
      this.glitchSquaresAt(x, y);
    } else if (id === "chroma_dragon") {
      this.ringPulseAt(x, y, 0x00ffd5, 0xff33cc, 34);
    } else if (id === "legendary_halo") {
      if (grade === "perfect") this.microConfetti(x, y);
    }

    if (grade === "perfect") this.emitPointerBurst(x, y);
  }
}
