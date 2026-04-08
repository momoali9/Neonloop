// src/scenes/LevelBriefScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import { themeForLevel, themeNameForLevel } from "../systems/Theme";
import { getLevelConfig } from "../systems/LevelSystem";
import { SFX } from "../systems/Audio";

export default class LevelBriefScene extends Phaser.Scene {
  constructor(){ super("brief"); }
  preload(){}

  create(data: { level: number }) {
    const levelIndex = data.level ?? 1;
    const level = getLevelConfig(levelIndex);
    const t = themeForLevel(levelIndex);

    SFX.play("level_start");
    this.cameras.main.setBackgroundColor(t.bg);

    let transitioning = false;
    const goStart = () => {
      if (transitioning) return;
      transitioning = true;
      SFX.play("ui_click");
      try { (window as any)?.crazygames?.analytics?.event("brief_start", { level: levelIndex }); } catch {}
      this.input.enabled = false;
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start("game", { level: levelIndex });
      });
      this.cameras.main.fadeOut(220, 0, 0, 0);
    };
    const goBack = () => {
      if (transitioning) return;
      transitioning = true;
      SFX.play("ui_back");
      try { (window as any)?.crazygames?.analytics?.event("brief_back", { level: levelIndex }); } catch {}
      this.input.enabled = false;
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start("title");
      });
      this.cameras.main.fadeOut(200, 0, 0, 0);
    };

    // ---- Build everything based on current viewport; call again on resize ----
    const build = () => {
      // Nuke previous children (safe because button/graphics belong to this scene)
      this.children.removeAll(true);

      const vw = this.scale.width;
      const vh = this.scale.height;
      const cx = vw / 2;
      const cy = vh / 2;

      const dp = Phaser.Math.Clamp(vw / 480, 0.85, 1.6);

      // Background rings
      const rings = this.add.graphics({ x: cx, y: cy }).setAlpha(0.4);
      const drawRings = () => {
        rings.clear();
        const maxR = Math.hypot(vw, vh) * 0.6;
        const step = 120 * dp;
        rings.lineStyle(2, 0xffffff, 0.07);
        for (let r = step * 0.8; r <= maxR; r += step) rings.strokeCircle(0, 0, r);
      };
      drawRings();
      this.tweens.add({
        targets: rings,
        alpha: { from: 0.35, to: 0.55 },
        duration: 2600,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      // Copy
      const bullets: string[] = [
        `Theme: ${themeNameForLevel(levelIndex)}`,
        `Target Score: ${level.targetScore}`,
      ];
      if (levelIndex === 1) bullets.push("Tap / Space when the pointer is inside the colored zone. Inner guide lines show Good / Great / Perfect.");
      if (levelIndex === 2) bullets.push("New: Warps. Zones can jump to a new spot. Watch for a pulse and '!'.");
      if (levelIndex === 4) bullets.push("New: GREEN bonus arc may appear outside the ring. Tap it for +1 LIFE. Tapping it never counts as a miss.");
      if (levelIndex === 7) bullets.push("New: Occasional pointer reversals. Watch direction changes.");
      bullets.push("Buffs (every 10-streak you EARN one; ACTIVATE later)");
      bullets.push("10: Shield — Press Q to ignore your next miss.");
      bullets.push("20: Hyper (x2 score, 5s) — Press E to activate.");
      bullets.push("30: +Life — Press T to add a heart when you need it.");
      bullets.push("40: Slow (3s) — Press R to temporarily slow the pointer. Then it cycles.");

      // Title
      const titleSize = Math.round(34 * dp);
      const title = this.add.text(cx, 0, level.name, {
        fontFamily: "sans-serif",
        fontSize: `${titleSize}px`,
        color: t.text,
      }).setOrigin(0.5, 0);

      // Card autosize
      const contentW = Math.min(Math.floor(vw * 0.68), 700);
      const sidePad  = Math.round(18 * dp);
      const lineGap  = Math.round(10 * dp);

      const measureHeight = (fs: number) => {
        let y = 0;
        const style: Phaser.Types.GameObjects.Text.TextStyle = {
          fontFamily: "sans-serif",
          fontSize: `${fs}px`,
          color: t.text,
          wordWrap: { width: contentW - sidePad * 2, useAdvancedWrap: true } as any,
        };
        const tmp: Phaser.GameObjects.Text[] = [];
        for (const b of bullets) {
          const t1 = this.add.text(0, 0, (b.startsWith("•") ? b : "• " + b), style).setVisible(false);
          tmp.push(t1);
          y += t1.height + lineGap;
        }
        tmp.forEach(o => o.destroy());
        return y + Math.round(24 * dp) * 2;
      };

      const trySizes = [Math.round(18 * dp), Math.round(16 * dp), Math.round(14 * dp)];
      let bodySize = trySizes[0], bodyH = 0;
      for (const fs of trySizes) {
        const h = measureHeight(fs);
        if (h <= vh * 0.48) { bodySize = fs; bodyH = h; break; }
      }
      if (bodyH === 0) { bodySize = trySizes.at(-1)!; bodyH = Math.min(vh * 0.52, measureHeight(bodySize)); }

      const blockGapTop    = Math.round(16 * dp);
      const blockGapBottom = Math.round(26 * dp);

      const btnH = Math.round(46 * dp);
      const totalH = title.height + blockGapTop + bodyH + blockGapBottom + btnH * 2;
      const startY = Math.max(14, Math.floor((vh - totalH) / 2));

      title.setY(startY);

      const cardX = Math.floor(cx - contentW / 2);
      const cardY = title.y + title.height + blockGapTop;
      const card  = this.add.graphics();
      const radius = Math.max(12, Math.round(12 * dp));
      card.fillStyle(0x0f141b, 0.9);
      card.fillRoundedRect(cardX, cardY, contentW, bodyH, radius);
      card.lineStyle(2, 0xffffff, 0.12);
      card.strokeRoundedRect(cardX, cardY, contentW, bodyH, radius);

      const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
        fontFamily: "sans-serif",
        fontSize: `${bodySize}px`,
        color: t.text,
        wordWrap: { width: contentW - sidePad * 2, useAdvancedWrap: true } as any,
      };

      let y = cardY + Math.round(18 * dp);
      const left = cardX + sidePad;
      for (const b of bullets) {
        const line = this.add.text(left, y, (b.startsWith("•") ? b : "• " + b), textStyle);
        y += line.height + lineGap;
        if (y > cardY + bodyH - Math.round(18 * dp)) break;
      }

      // Buttons
      const buttonsTop = cardY + bodyH + blockGapBottom;
      const startBtn = new Button(this, cx, buttonsTop, "▶ START", t.text);
      const backBtn  = new Button(this, cx, buttonsTop + btnH, "⬅ Back", t.text);
      startBtn.on("pointerup", goStart);
      backBtn.on("pointerup", goBack);

      // Optional hint (only when text had to shrink a lot)
      if (bodySize <= 14) {
        this.add.text(cx, backBtn.y + Math.round(40 * dp), "Tip: Press Q/E/T/R to use earned buffs", {
          fontFamily: "sans-serif",
          fontSize: `${Math.round(12 * dp)}px`,
          color: t.text,
          alpha: 0.7,
        }).setOrigin(0.5, 0);
      }
    };

    build();
    this.scale.on(Phaser.Scale.Events.RESIZE, build, this);

    // Keyboard (register ONCE — not inside build)
    const kb = this.input.keyboard;
    const onEnter = () => goStart();
    const onSpace = () => goStart();
    const onEsc   = () => goBack();
    kb?.on("keydown-ENTER", onEnter);
    kb?.on("keydown-SPACE", onSpace);
    kb?.on("keydown-ESC", onEsc);
    kb?.on("keydown-BACKSPACE", onEsc);

    try { (window as any)?.crazygames?.analytics?.event("brief_view", { level: levelIndex }); } catch {}

    // Cleanup
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb?.off("keydown-ENTER", onEnter);
      kb?.off("keydown-SPACE", onSpace);
      kb?.off("keydown-ESC", onEsc);
      kb?.off("keydown-BACKSPACE", onEsc);
      this.scale.off(Phaser.Scale.Events.RESIZE, build, this);
    });
  }
}
