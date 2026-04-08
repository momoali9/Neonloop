// src/scenes/InstructionsScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import { themeForLevel } from "../systems/Theme";
import Save from "../systems/Save";

export default class InstructionsScene extends Phaser.Scene {
  constructor() {
    super("howto");
  }

  create() {
    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t = themeForLevel(unlockedLevel);
    this.cameras.main.setBackgroundColor(t.bg);

    const rebuild = () => {
      // Clear any previous layout (e.g., after a resize)
      this.children.removeAll(true);

      const vw = this.scale.width;
      const vh = this.scale.height;

      // Density scaling (keeps proportions across sizes)
      const dp = Phaser.Math.Clamp(vw / 900, 0.9, 1.6);

      // ---------- Background rings (soft, centered) ----------
      const rings = this.add.graphics({ x: vw / 2, y: vh / 2 });
      const maxR = Math.hypot(vw, vh) * 0.55;
      const step = Phaser.Math.Clamp(Math.min(vw, vh) * 0.22, 140, 240);
      rings.lineStyle(2, 0xffffff, 0.11);
      for (let r = step; r <= maxR; r += step) rings.strokeCircle(0, 0, r);

      // ---------- Title ----------
      const title = this.add
        .text(vw / 2, 0, "HOW TO PLAY", {
          fontFamily: "sans-serif",
          fontSize: `${Math.round(40 * dp)}px`,
          color: t.text,
        })
        .setOrigin(0.5, 0.5);

      // ---------- Content bullets ----------
      const bullets = [
        // ⬇️ moved from TitleScene: the one-line hint
        "Tap in rhythm when the pulse meets the marker. Perfect = big points, Miss = lose combo.",
        "Tap / Space when the pointer is inside the colored zone.",
        "Inner guide lines show Good / Great / Perfect timing.",
        "Chain hits to build streak and multiplier.",
        "Lives: You have 3 each level. Miss = lose 1 life.",
        "Warps: Zone telegraphs with a pulse and '!' before it jumps.",
        "Level 4+: Green bonus arc appears sometimes — tap it for +1 life (no penalty).",
        "Later levels add zone motion and pointer reversals.",
      ];

      // Card sizing
      const sideMargin = Math.round(36 * dp);
      const maxTextW = Math.min(900, Math.floor(vw * 0.85));
      const cardW = Math.min(Math.floor(vw - sideMargin * 2), maxTextW);
      const padX = Math.round(26 * dp);
      const padY = Math.round(20 * dp);
      const gap = Math.round(10 * dp);

      // Pick a font size that fits (18 → 16 → 14)
      const trySizes = [Math.round(18 * dp), Math.round(16 * dp), Math.round(14 * dp)];
      const measureHeight = (fs: number) => {
        const style: Phaser.Types.GameObjects.Text.TextStyle = {
          fontFamily: "sans-serif",
          fontSize: `${fs}px`,
          color: t.text,
          wordWrap: { width: cardW - padX * 2, useAdvancedWrap: true } as any,
        };
        let h = 0;
        const temp: Phaser.GameObjects.Text[] = [];
        for (const b of bullets) {
          const line = this.add.text(0, 0, "• " + b, style).setVisible(false);
          temp.push(line);
          h += line.height + gap;
        }
        temp.forEach((o) => o.destroy());
        return h - gap; // no trailing gap
      };

      let fs = trySizes[0];
      let contentH = measureHeight(fs);
      const maxAllowedCardH = Math.max(240, Math.floor(vh * 0.55));
      for (const s of trySizes) {
        const h = measureHeight(s);
        if (h + padY * 2 <= maxAllowedCardH) {
          fs = s;
          contentH = h;
          break;
        }
        fs = s;
        contentH = h; // fall back to smallest if none fit
      }

      const cardH = Math.min(maxAllowedCardH, contentH + padY * 2);

      // Vertical stack: title -> card -> back
      const gapTitleToCard = Math.round(16 * dp);
      const gapCardToBack = Math.round(28 * dp);
      const backBtnH = Math.round(40 * dp);

      const totalH = title.height + gapTitleToCard + cardH + gapCardToBack + backBtnH;
      const startY = Math.max(24 * dp, Math.floor((vh - totalH) / 2));

      title.setY(startY + title.height / 2);

      // ---------- Card ----------
      const cardX = Math.floor((vw - cardW) / 2);
      const cardY = startY + title.height + gapTitleToCard;

      const card = this.add.graphics();
      card.fillStyle(0x0f141b, 0.9);
      card.fillRoundedRect(cardX, cardY, cardW, cardH, Math.round(16 * dp));
      card.lineStyle(2, 0xffffff, 0.12);
      card.strokeRoundedRect(cardX, cardY, cardW, cardH, Math.round(16 * dp));

      const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
        fontFamily: "sans-serif",
        fontSize: `${fs}px`,
        color: t.text,
        wordWrap: { width: cardW - padX * 2, useAdvancedWrap: true } as any,
      };

      let y = cardY + padY;
      const left = cardX + padX;

      for (const s of bullets) {
        const txt = this.add.text(left, y, "• " + s, textStyle);
        y += txt.height + gap;
        if (y > cardY + cardH - padY) break; // safety
      }

      // ---------- Back button ----------
      const backY = cardY + cardH + gapCardToBack + 2;
      const backBtn = new Button(this, vw / 2, backY, "⬅ Back", t.text).on("pointerup", () =>
        this.scene.start("title")
      );

      // Keyboard quick back
      const kb = this.input.keyboard;
      const goBack = () => this.scene.start("title");
      kb?.on("keydown-ESC", goBack);
      kb?.on("keydown-BACKSPACE", goBack);

      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        kb?.off("keydown-ESC", goBack);
        kb?.off("keydown-BACKSPACE", goBack);
      });
    };

    rebuild();
    this.scale.on("resize", rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", rebuild, this);
    });
  }
}
