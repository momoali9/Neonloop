// src/scenes/GameOverScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import Save from "../systems/Save";
import { themeForLevel } from "../systems/Theme";
import { SFX } from "../systems/Audio";
import { addToWallet } from "../systems/Skins";

export default class GameOverScene extends Phaser.Scene {
  constructor(){ super("over"); }

  private __stopSent = false;       // <- add this
  // keep the data so we can rebuild cleanly on resize
  private __lastData?: {
    score: number; level: number; completed: boolean;
    hits?: number; misses?: number; maxStreak?: number; coins?: number;
  };

  private __onResize = () => {
    // Restart with the same payload to recompute everything for the new size
    if (this.__lastData) this.scene.restart(this.__lastData);
  };

  create(data: {
    score: number;
    level: number;
    completed: boolean;
    hits?: number;
    misses?: number;
    maxStreak?: number;
    coins?: number;
  }){
    const crazy = (window as any)?.CrazyGames?.SDK;
    if (!this.__stopSent) {
      crazy?.game?.gameplayStop?.();
      console.log("[CrazyGames] gameplayStop()");
      this.__stopSent = true;
    }
    // Remember payload so a resize can rebuild this screen
    this.__lastData = {
      score: data.score ?? 0,
      level: data.level ?? 1,
      completed: !!data.completed,
      hits: data.hits ?? 0,
      misses: data.misses ?? 0,
      maxStreak: data.maxStreak ?? 0,
      coins: (data.coins ?? Math.floor((data.score ?? 0) / 10)),
    };

    const levelIndex = this.__lastData.level;
    const t = themeForLevel(levelIndex);
    this.cameras.main.setBackgroundColor(t.bg);


    // Always use live canvas size (RESIZE mode).
    const vw = Math.floor(this.scale.width);
    const vh = Math.floor(this.scale.height);

    // Subtle concentric rings – centered to canvas size.
    this.drawRings(vw, vh);

    // --- Data ---
    const score = data.score ?? 0;
    const completed = !!data.completed;
    const best = Save.get<number>("best", 0);
    const isNewBest = score > best;

    const hits = data.hits ?? 0;
    const misses = data.misses ?? 0;
    const maxStreak = data.maxStreak ?? 0;

    const coins = data.coins ?? Math.floor(score / 10);
    addToWallet(coins); // <-- deposit points to wallet

    // --- Responsive block sizing ---
    const titleH            = 52;
    const gapTitleToScore   = 16;
    const scoreBlockH       = 46;   // score + best line
    const gapScoreToCard    = 24;
    const cardW             = Phaser.Math.Clamp(Math.floor(vw * 0.8), 360, 560);
    const cardH             = 140;
    const gapCardToButtons  = 36;
    const buttonsBlockH     = 46 * 3;

    const totalH = titleH + gapTitleToScore + scoreBlockH + gapScoreToCard + cardH + gapCardToButtons + buttonsBlockH;
    const startY = Math.max(32, Math.floor((vh - totalH) / 2));

    // Use a root container centered on X so everything stays centered.
    const root = this.add.container(vw / 2, startY);

    // --- Title ---
    const titleText = completed ? "LEVEL COMPLETE!" : "RUN FAILED";
    const title = this.add.text(0, 0, titleText, {
      fontFamily: "sans-serif",
      fontSize: "44px",
      color: t.text
    }).setOrigin(0.5, 0);
    root.add(title);

    // --- Score + Best ---
    const scoreY = titleH + gapTitleToScore;
    const scoreLine = this.add.text(0, scoreY, `Score: ${score}`, {
      fontFamily: "sans-serif",
      fontSize: "26px",
      color: t.text
    }).setOrigin(0.5, 0);
    root.add(scoreLine);

    const bestLine = this.add.text(0, scoreY + 28, `Best: ${Math.max(best, score)}`, {
      fontFamily: "sans-serif",
      fontSize: "18px",
      color: t.text,
      alpha: 0.9
    }).setOrigin(0.5, 0);
    root.add(bestLine);

    if (isNewBest) {
      const badge = this.add.text(bestLine.width / 2 + 12, bestLine.y + bestLine.height / 2, "NEW BEST!", {
        fontFamily: "sans-serif",
        fontSize: "16px",
        color: "#2ee6a8"
      }).setOrigin(0, 0.5);
      root.add(badge);
      this.tweens.add({
        targets: badge,
        y: badge.y - 6,
        yoyo: true,
        duration: 450,
        repeat: 3,
        ease: "Sine.easeInOut"
      });
    }

    // --- Recap card ---
    const cardTop = scoreY + 28 + gapScoreToCard;
    const cardLeft = -cardW / 2;

    const g = this.add.graphics();
    g.fillStyle(0x0f141b, 0.92);
    g.fillRoundedRect(cardLeft, cardTop, cardW, cardH, 14);
    g.lineStyle(2, 0xffffff, 0.12);
    g.strokeRoundedRect(cardLeft, cardTop, cardW, cardH, 14);
    root.add(g);

    const lineStyle = { fontFamily: "sans-serif", fontSize: "18px", color: t.text };

    const l1 = this.add.text(0, cardTop + 18, `Hits: ${hits}   •   Misses: ${misses}`, lineStyle).setOrigin(0.5, 0);
    const l2 = this.add.text(0, cardTop + 48, `Max Streak: ${maxStreak}`, lineStyle).setOrigin(0.5, 0);
    const l3 = this.add.text(0, cardTop + 78, `Coins Earned: ${coins}`, lineStyle).setOrigin(0.5, 0);
    root.add([l1, l2, l3]);

    // --- Buttons (centered) ---
    const buttonsTop = cardTop + cardH + gapCardToButtons;

    if (completed) {
      const nextLv = Math.min(levelIndex + 1, 10);
      const nextLabel = nextLv > levelIndex ? "▶ NEXT LEVEL" : "▶ PLAY AGAIN";
      const nextBtn = new Button(this, 0, buttonsTop, nextLabel, t.text)
        .on("pointerup", () => { SFX.play("ui_click"); this.scene.start("game", { level: nextLv }); });
      root.add(nextBtn);
    } else {
      const retryBtn = new Button(this, 0, buttonsTop, "▶ TRY AGAIN", t.text)
        .on("pointerup", () => { SFX.play("ui_click"); this.scene.start("game", { level: levelIndex }); });
      root.add(retryBtn);
    }

    const menuBtn = new Button(this, 0, buttonsTop + 46, "🏠 MAIN MENU", t.text)
      .on("pointerup", () => { SFX.play("ui_click"); this.scene.start("title"); });
    root.add(menuBtn);

    const copyBtn = new Button(this, 0, buttonsTop + 92, "Copy score", t.text)
      .on("pointerup", async () => {
        try {
          await navigator.clipboard.writeText(`I scored ${score} in Neon Loop!`);
          SFX.play("ui_click");
          copyBtn.setText("Copied!");
        } catch {
          copyBtn.setText("Copy failed");
        }
      });
    root.add(copyBtn);

    // Footer stays centered at the bottom
    this.add.text(vw / 2, vh - 12, "Press ENTER to try again • ESC for menu", {
      fontFamily: "sans-serif",
      fontSize: "14px",
      color: t.text,
      alpha: 0.7
    }).setOrigin(0.5, 1);

    // Keyboard shortcuts
    const onEnter = () => {
      SFX.play("ui_click");
      if (completed) {
        const nextLv = Math.min(levelIndex + 1, 10);
        this.scene.start("game", { level: nextLv });
      } else {
        this.scene.start("game", { level: levelIndex });
      }
    };
    const onEsc = () => { SFX.play("ui_click"); this.scene.start("title"); };

    this.input.keyboard?.once("keydown-ENTER", onEnter);
    this.input.keyboard?.once("keydown-ESC", onEsc);

    // Rebuild on any iframe/canvas size change
    this.scale.off(Phaser.Scale.Events.RESIZE, this.__onResize, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.__onResize, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off("keydown-ENTER", onEnter);
      this.input.keyboard?.off("keydown-ESC", onEsc);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.__onResize, this);
    });
  }

  private drawRings(vw: number, vh: number){
    const g = this.add.graphics();
    const cx = vw / 2;
    const cy = vh / 2;
    const base = Math.min(vw, vh) * 0.42;
    const rings = [0, 120, 240, 360, 480];
    rings.forEach((off, i) => {
      g.lineStyle(1.5, 0xffffff, 0.06 + i * 0.01);
      g.strokeCircle(cx, cy, base + off);
    });
    this.tweens.add({
      targets: g,
      alpha: { from: 0.85, to: 0.65 },
      duration: 3200,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut"
    });
  }
}
