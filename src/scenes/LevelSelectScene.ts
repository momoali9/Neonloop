// src/scenes/LevelSelectScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import Save from "../systems/Save";
import { themeForLevel } from "../systems/Theme";
import { LEVELS } from "../systems/LevelSystem";

export default class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super("levels");
  }

  create() {
    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t = themeForLevel(unlockedLevel);
    this.cameras.main.setBackgroundColor(t.bg);

    // Rebuild everything whenever the game is resized
    const rebuild = () => {
      this.children.removeAll(true); // clear previous frame

      const vw = this.scale.width;
      const vh = this.scale.height;
      const dp = Phaser.Math.Clamp(vw / 900, 0.9, 1.6); // density for fonts / spacing

      // ===== background rings (soft, centered) =====
      const rings = this.add.graphics({ x: vw / 2, y: vh / 2 });
      const maxR = Math.hypot(vw, vh) * 0.55;
      const step = Phaser.Math.Clamp(Math.min(vw, vh) * 0.22, 140, 240);
      rings.lineStyle(2, 0xffffff, 0.11);
      for (let r = step; r <= maxR; r += step) rings.strokeCircle(0, 0, r);

      // ===== title =====
      const title = this.add
        .text(vw / 2, 0, "LEVELS", {
          fontFamily: "sans-serif",
          fontSize: `${Math.round(40 * dp)}px`,
          color: t.text,
        })
        .setOrigin(0.5, 0.5);

      // ===== responsive card + grid =====
      const sideMargin = 36 * dp;
      const panelW = Math.min(
        Math.floor(vw * 0.9),
        Math.max(560, Math.floor(vw - sideMargin * 2))
      );
      const innerPadX = Math.round(28 * dp);
      const innerPadY = Math.round(22 * dp);

      // grid auto-fit
      const N = LEVELS.length;
      const minCellW = Math.round(130 * dp);
      const minCellH = Math.round(64 * dp);

      const usableW = panelW - innerPadX * 2;
      const maxCols = Math.max(3, Math.min(10, Math.floor(usableW / minCellW)));
      const cols = Math.max(3, Math.min(maxCols, N));
      const rows = Math.ceil(N / cols);

      const cellW = Math.floor(usableW / cols);
      const cellH = Math.max(minCellH, Math.floor(cellW * 0.5));
      const rowGap = Math.round(12 * dp);

      const gridH = rows * cellH + (rows - 1) * rowGap;
      const panelH = gridH + innerPadY * 2;

      // vertical stack: title -> card -> back
      const gapTitleToCard = Math.round(16 * dp);
      const gapCardToBack = Math.round(28 * dp);
      const backBtnH = Math.round(40 * dp);

      const totalStackH =
        title.height + gapTitleToCard + panelH + gapCardToBack + backBtnH;
      const startY = Math.max(24 * dp, Math.floor((vh - totalStackH) / 2));

      title.setY(startY + title.height / 2);

      const panelX = (vw - panelW) / 2;
      const panelY = startY + title.height + gapTitleToCard;

      const card = this.add.graphics();
      card.fillStyle(0x0f141b, 0.9);
      card.fillRoundedRect(panelX, panelY, panelW, panelH, Math.round(16 * dp));
      card.lineStyle(2, 0xffffff, 0.12);
      card.strokeRoundedRect(panelX, panelY, panelW, panelH, Math.round(16 * dp));

      // grid origin
      const gridX0 = panelX + innerPadX;
      const gridY0 = panelY + innerPadY;

      // ===== level buttons =====
      for (let i = 0; i < N; i++) {
        const levelIndex = i + 1;
        const r = Math.floor(i / cols);
        const c = i % cols;

        const cx = gridX0 + c * cellW + Math.floor(cellW / 2);
        const cy = gridY0 + r * cellH + Math.floor(cellH / 2);

        const isUnlocked = levelIndex <= unlockedLevel;
        const color = isUnlocked ? t.text : "#9aa4af";

        const btn = new Button(this, cx, cy, `L${levelIndex}`, color);

        // responsive but not huge
        const scale = Phaser.Math.Clamp(cellW / 220, 0.85, 1.15) * dp;
        btn.setScale(scale);

        btn.on("pointerover", () => isUnlocked && btn.setScale(scale * 1.05));
        btn.on("pointerout", () => btn.setScale(scale));

        if (isUnlocked) {
          btn.on("pointerup", () => {
            import("../systems/Briefing").then(({ shouldShowBrief }) => {
              if (shouldShowBrief(levelIndex))
                this.scene.start("brief", { level: levelIndex });
              else
                this.scene.start("game", { level: levelIndex });
            });
          });
        } else {
          btn.disableInteractive();
          btn.setAlpha(0.85);
          this.add
            .text(cx, cy + Math.round(18 * scale), "🔒", {
              fontFamily: "sans-serif",
              fontSize: `${Math.round(20 * scale)}px`,
              color: "#c08d5a",
            })
            .setOrigin(0.5, 0);
        }
      }

      // ===== back button =====
      const backY = panelY + panelH + gapCardToBack + 2;
      new Button(this, vw / 2, backY, "⬅ Back", t.text).on("pointerup", () => {
        this.scene.start("title");
      });
    };

    // Build once, then on resize
    rebuild();

    // Keyboard quick back — register ONCE (not inside rebuild)
    const kb = this.input.keyboard;
    const goBack = () => this.scene.start("title");
    kb?.on("keydown-ESC", goBack);
    kb?.on("keydown-BACKSPACE", goBack);

    this.scale.on("resize", rebuild, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb?.off("keydown-ESC", goBack);
      kb?.off("keydown-BACKSPACE", goBack);
      this.scale.off("resize", rebuild, this);
    });
  }
}
