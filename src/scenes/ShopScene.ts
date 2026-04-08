// src/scenes/ShopScene.ts
import Phaser from "phaser";
import Button from "../ui/Button";
import Save from "../systems/Save";
import { themeForLevel } from "../systems/Theme";
import {
  SKINS,
  getWallet,
  spendFromWallet,
  ownSkin,
  isOwned,
  getActiveSkin,
  setActiveSkin,
  type SkinId,
} from "../systems/Skins";
import { SFX } from "../systems/Audio";

type Rarity = "common" | "rare" | "epic" | "legendary";

// --- Legendary styling helpers ---
const GOLD_DARK = 0x7a5f00;
const GOLD_BASE = 0xf1c40f;
const GOLD_SOFT = 0xffe58a;

function makeCrownEmoji(scene: Phaser.Scene, x: number, y: number) {
  const t = scene
    .add.text(x, y, "👑", {
      fontFamily: "sans-serif",
      fontSize: "18px",
      color: "#ffd166",
    })
    .setOrigin(0, 0);
  return t;
}

export default class ShopScene extends Phaser.Scene {
  constructor() {
    super("shop");
  }

  // UI roots
  private walletText!: Phaser.GameObjects.Text;
  private root!: Phaser.GameObjects.Container;
  private previewRoot!: Phaser.GameObjects.Container;
  private previewName!: Phaser.GameObjects.Text;
  private previewNote!: Phaser.GameObjects.Text;
  private toastObj?: Phaser.GameObjects.Text;
  private previewCrown?: Phaser.GameObjects.Text;
  private previewTextColor = "#ffffff";

  // Grid/paging
  private gridFrame!: Phaser.GameObjects.Graphics;
  private gridContainer!: Phaser.GameObjects.Container;
  private pageLeftBtn?: Button;
  private pageRightBtn?: Button;
  private pageDots: Phaser.GameObjects.Text[] = [];
  private cols = 1;
  private rows = 1;
  private perPage = 1;
  private currentPage = 0;

  // Selection
  private selectedId!: SkinId;
  private lastWalletValue = 0;

  // Preview FX lifetime
  private previewTimers: Phaser.Time.TimerEvent[] = [];

  // Preview layout constants
  private readonly PREVIEW_RADIUS = 56;
  private get PREVIEW_BUTTON_Y() {
    return this.PREVIEW_RADIUS + 30;
  }

  // cached panel metrics
  private panelLeft = 0;
  private panelW = 0;
  private previewTop = 0;
  private previewH = 0;
  private gridTop = 0;
  private vpH = 0;

  create() {
    const unlockedLevel = Save.get<number>("unlockedLevel", 1);
    const t = themeForLevel(unlockedLevel);
    this.previewTextColor = t.text;
    this.cameras.main.setBackgroundColor(t.bg);

    // Default selection
    this.selectedId = getActiveSkin() ?? SKINS[0].id;
    this.lastWalletValue = getWallet();

    const rebuild = () => {
      this.killPreviewEffects();
      this.children.removeAll(true);
      this.pageDots = [];
      this.pageLeftBtn = undefined;
      this.pageRightBtn = undefined;

      const vw = Math.floor(this.scale.width);
      const vh = Math.floor(this.scale.height);

      this.drawRings(vw, vh);

      const titleH = 44;
      const gapTitleToWallet = 10;

      this.panelW = Phaser.Math.Clamp(Math.floor(vw * 0.9), 360, 1100);
      this.panelLeft = Math.floor(-this.panelW / 2);

      // layout decisions
      const padW = 18;
      const padH = 18;
      const gutter = 14;

      // Card metrics
      const cardH = 120;

      // decide columns based on width
      this.cols = this.panelW >= 860 ? 3 : this.panelW >= 600 ? 2 : 1;

      // card width inside panel padding
      const usableW = this.panelW - padW * 2;
      const cardW =
        this.cols === 1 ? usableW : Math.floor((usableW - gutter * (this.cols - 1)) / this.cols);

      // decide rows to keep everything comfy without scroll
      // prefer 2 rows when we have space; fallback to 1 on short screens
      const previewMin = Math.max(200, this.PREVIEW_RADIUS * 2 + 100);
      const frameExtras = 26 + 16 + 56; // title->wallet->preview->gap->grid->back spacing
      const gridBlockMax = vh - (titleH + gapTitleToWallet + previewMin + frameExtras) - 80;
      this.rows = gridBlockMax >= (cardH + gutter) * 2 ? 2 : 1;

      // recompute dynamic heights
      const gridFullH = padH * 2 + this.rows * cardH + (this.rows - 1) * gutter;

      // Preview block height (circle + button)
      this.previewH = previewMin;

      // viewport height equals grid block (no scroll; always fits)
      this.vpH = gridFullH;

      const blockH =
        titleH + gapTitleToWallet + 22 + 14 + this.previewH + 16 + this.vpH + 56;
      const startY = Math.max(20, Math.floor((vh - blockH) / 2));

      this.root = this.add.container(Math.floor(vw / 2), startY);

      // Title
      const title = this.add
        .text(0, 0, "SHOP • CURSOR SKINS", {
          fontFamily: "sans-serif",
          fontSize: "36px",
          color: t.text,
        })
        .setOrigin(0.5, 0);
      this.root.add(title);

      // Wallet
      this.walletText = this.add
        .text(0, titleH + gapTitleToWallet, `Points: ${getWallet()}`, {
          fontFamily: "sans-serif",
          fontSize: "18px",
          color: t.text,
        })
        .setOrigin(0.5, 0)
        .setAlpha(0.95);
      this.root.add(this.walletText);

      // Preview panel
      this.previewTop = titleH + gapTitleToWallet + 26;

      const pg = this.add.graphics();
      pg.fillStyle(0x0f141b, 0.92);
      pg.fillRoundedRect(this.panelLeft, this.previewTop, this.panelW, this.previewH, 14);
      pg.lineStyle(2, 0xffffff, 0.12);
      pg.strokeRoundedRect(this.panelLeft, this.previewTop, this.panelW, this.previewH, 14);
      this.root.add(pg);

      // Center anchor for preview content
      this.previewRoot = this.add.container(
        this.panelLeft + Math.floor(this.panelW / 2),
        this.previewTop + Math.floor(this.previewH / 2)
      );
      this.root.add(this.previewRoot);

      // Name + note (top-left in the preview panel) — shifted right a bit
      const PREVIEW_LEFT_PAD = 26; // was 16
      this.previewName = this.add
        .text(this.panelLeft + PREVIEW_LEFT_PAD, this.previewTop + 12, "", {
          fontFamily: "sans-serif",
          fontSize: "20px",
          color: t.text,
        })
        .setOrigin(0, 0);
      this.root.add(this.previewName);

      this.previewNote = this.add
        .text(this.panelLeft + PREVIEW_LEFT_PAD, this.previewTop + 40, "", {
          fontFamily: "sans-serif",
          fontSize: "14px",
          color: t.text,
        })
        .setOrigin(0, 0)
        .setAlpha(0.85);
      this.root.add(this.previewNote);

      // Grid frame (static background panel)
      this.gridTop = this.previewTop + this.previewH + 16;

      this.gridFrame = this.add.graphics();
      this.gridFrame.fillStyle(0x0f141b, 0.92);
      this.gridFrame.fillRoundedRect(this.panelLeft, this.gridTop, this.panelW, this.vpH, 14);
      this.gridFrame.lineStyle(2, 0xffffff, 0.12);
      this.gridFrame.strokeRoundedRect(this.panelLeft, this.gridTop, this.panelW, this.vpH, 14);
      this.root.add(this.gridFrame);

      // Container that holds the visible page (no masks/scrolling)
      this.gridContainer = this.add.container(this.panelLeft, this.gridTop);
      this.root.add(this.gridContainer);

      // compute paging
      this.perPage = this.cols * this.rows;
      const totalPages = Math.max(1, Math.ceil(SKINS.length / this.perPage));
      this.currentPage = Phaser.Math.Clamp(this.currentPage, 0, totalPages - 1);

      // build grid for current page
      this.buildGrid(cardW, cardH, padW, padH, gutter);

      // Page controls (shown only if >1 page)
      if (totalPages > 1) {
        this.buildPager(totalPages);
      }

      // Back
      const backBtn = new Button(
        this,
        0,
        this.gridTop + this.vpH + 32,
        "⬅ Back",
        t.text
      ).on("pointerup", () => {
        SFX.play("ui_click");
        this.scene.start("title");
      });
      this.root.add(backBtn);

      // reset crown + title color from any previous legendary selection
      this.previewCrown?.destroy();
      this.previewCrown = undefined;
      this.previewName?.setColor(this.previewTextColor);

      // selection preview + wallet
      this.refreshPreview();
      this.updateWallet(true);
    };

    rebuild();
    this.scale.on("resize", rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.killPreviewEffects();
      this.scale.off("resize", rebuild, this);
    });
  }

  // ---------------- Grid / Paging ----------------

  private buildGrid(
    cardW: number,
    cardH: number,
    padW: number,
    padH: number,
    gutter: number
  ) {
    // clear
    this.gridContainer.removeAll(true);

    // compute centering
    const innerW = this.cols * cardW + (this.cols - 1) * gutter;
    const baseX = padW + Math.round((this.panelW - padW * 2 - innerW) / 2);
    const baseY = padH;

    // page slice
    const start = this.currentPage * this.perPage;
    const pageItems = SKINS.slice(start, start + this.perPage);

    pageItems.forEach((skin, i) => {
      const col = i % this.cols;
      const row = Math.floor(i / this.cols);

      const x = baseX + col * (cardW + gutter);
      const y = baseY + row * (cardH + gutter);

      const parts = this.buildCard(
        // absolute scene coords then bring into gridContainer
        this.panelLeft + x,
        this.gridTop + y,
        cardW,
        cardH,
        skin.id
      );
      parts.forEach((o: any) => {
        this.gridContainer.add(o);
        o.x -= this.panelLeft;
        o.y -= this.gridTop;
      });
    });
  }

  private buildPager(totalPages: number) {
    // arrows
    const arrowY = this.gridTop + this.vpH / 2;

    this.pageLeftBtn = new Button(this, this.panelLeft - 24, arrowY, "◀", "#cfd6e4")
      .on("pointerup", () => {
        SFX.play("ui_click");
        this.currentPage = (this.currentPage - 1 + totalPages) % totalPages;
        this.rebuildCurrentPage();
      });
    this.pageLeftBtn.setScale(0.9);
    this.pageLeftBtn.setOrigin(1, 0.5);
    this.root.add(this.pageLeftBtn);

    this.pageRightBtn = new Button(this, this.panelLeft + this.panelW + 24, arrowY, "▶", "#cfd6e4")
      .on("pointerup", () => {
        SFX.play("ui_click");
        this.currentPage = (this.currentPage + 1) % totalPages;
        this.rebuildCurrentPage();
      });
    this.pageRightBtn.setScale(0.9);
    this.pageRightBtn.setOrigin(0, 0.5);
    this.root.add(this.pageRightBtn);

    // dots
    const dotsY = this.gridTop + this.vpH - 10;
    const dotsStr = Array.from({ length: totalPages }, () => "•");
    const dotsWidth = dotsStr.length * 16;
    const startX = this.panelLeft + this.panelW / 2 - dotsWidth / 2;

    for (let i = 0; i < totalPages; i++) {
      const dot = this.add.text(startX + i * 16, dotsY, "•", {
        fontFamily: "sans-serif",
        fontSize: "18px",
        color: i === this.currentPage ? "#ffd166" : "#cfd6e4",
      });
      dot.setOrigin(0.5, 0.5);
      dot.setInteractive({ useHandCursor: true });
      dot.on("pointerup", () => {
        SFX.play("ui_click");
        this.currentPage = i;
        this.rebuildCurrentPage();
      });
      this.root.add(dot);
      this.pageDots.push(dot);
    }
  }

  private rebuildCurrentPage() {
    // recompute card sizes from current layout
    const padW = 18, padH = 18, gutter = 14;
    const usableW = this.panelW - padW * 2;
    const cardH = 120;
    const cardW =
      this.cols === 1 ? usableW : Math.floor((usableW - gutter * (this.cols - 1)) / this.cols);

    this.buildGrid(cardW, cardH, padW, padH, gutter);

    // refresh dots color
    for (let i = 0; i < this.pageDots.length; i++) {
      this.pageDots[i].setColor(i === this.currentPage ? "#ffd166" : "#cfd6e4");
    }
  }

  // --------- Card builder ---------

  private buildCard(
    x: number,
    y: number,
    w: number,
    h: number,
    id: SkinId
  ): Phaser.GameObjects.GameObject[] {
    const created: Phaser.GameObjects.GameObject[] = [];

    const { rarity, name, cost } = this.getMeta(id);
    const owned = isOwned(id);
    const equipped = getActiveSkin() === id;

    // Background
    const g = this.add.graphics();
    g.fillStyle(0x121820, 1);
    g.fillRoundedRect(x, y, w, h, 12);
    g.lineStyle(1, 0xffffff, 0.08);
    g.strokeRoundedRect(x, y, w, h, 12);
    created.push(g);

    // Rarity strip
    const rarityColor = this.rarityColor(rarity);
    const strip = this.add.graphics();
    strip.fillStyle(rarityColor, 0.9);
    strip.fillRoundedRect(x, y, 6, h, 12);
    created.push(strip);

    // Icon
    const iconCx = x + 38;
    const iconCy = y + h / 2;
    const icon = this.drawSkinIcon(id, iconCx, iconCy);
    created.push(icon);

    // Name
    const textLeft = x + 64;
    const nameText = this.add.text(textLeft, y + 10, name, {
      fontFamily: "sans-serif",
      fontSize: "16px",
      color: "#ffffff",
    });
    nameText.setAlpha(0.95);
    created.push(nameText);

    // Status
    const statusText = owned ? (equipped ? "Equipped" : "Owned") : `${cost} pts`;
    const statusColor = owned ? (equipped ? "#ffd166" : "#2ee6a8") : "#cfd6e4";
    const status = this.add.text(textLeft, y + 34, statusText, {
      fontFamily: "sans-serif",
      fontSize: "14px",
      color: statusColor,
    });
    status.setAlpha(0.9);
    created.push(status);

    // Price pill (if locked)
    if (!owned) {
      const pill = this.add.graphics();
      pill.fillStyle(0xffffff, 0.08);
      const pw = 80;
      const ph = 24;
      pill.fillRoundedRect(x + w - pw - 12, y + 10, pw, ph, 12);
      pill.lineStyle(1, 0xffffff, 0.12);
      pill.strokeRoundedRect(x + w - pw - 12, y + 10, pw, ph, 12);
      created.push(pill);

      const pillText = this.add.text(
        x + w - pw - 12 + pw / 2,
        y + 10 + ph / 2,
        `${cost}`,
        { fontFamily: "sans-serif", fontSize: "13px", color: "#ffffff" }
      );
      pillText.setOrigin(0.5);
      created.push(pillText);
    }

    // Lock overlay
    if (!owned) {
      icon.setAlpha(0.75);
      const lock = this.add.text(iconCx, iconCy, "🔒", {
        fontFamily: "sans-serif",
        fontSize: "18px",
        color: "#cfd6e4",
      });
      lock.setOrigin(0.5);
      created.push(lock);
    }

    // Equip ribbon
    if (equipped) {
      const ribbon = this.add.graphics();
      ribbon.fillStyle(0x000000, 0.35);
      ribbon.fillRoundedRect(x - 6, y - 6, 120, 26, 12);
      created.push(ribbon);
      const rText = this.add.text(x + 54, y + 7, "EQUIPPED", {
        fontFamily: "sans-serif",
        fontSize: "12px",
        color: "#ffd166",
      });
      rText.setOrigin(0.5);
      created.push(rText);
    }

    // Hit area
    const hit = this.add
      .zone(x, y, w, h)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    created.push(hit);

    hit.on("pointerover", () => {
      g.clear();
      g.fillStyle(0x141c25, 1);
      g.fillRoundedRect(x, y, w, h, 12);
      g.lineStyle(1, 0xffffff, 0.16);
      g.strokeRoundedRect(x, y, w, h, 12);
    });
    hit.on("pointerout", () => {
      g.clear();
      g.fillStyle(0x121820, 1);
      g.fillRoundedRect(x, y, w, h, 12);
      g.lineStyle(1, 0xffffff, 0.08);
      g.strokeRoundedRect(x, y, w, h, 12);
    });

    hit.on("pointerup", () => {
      SFX.play("ui_click");
      this.selectedId = id;
      this.refreshPreview();
      this.tweens.add({
        targets: [icon, nameText, status],
        scale: { from: 1.0, to: 1.05 },
        yoyo: true,
        duration: 120,
        ease: "Sine.easeOut",
      });
    });

    return created;
  }

  // --------- Preview ---------

  private refreshPreview() {
    const meta = this.getMeta(this.selectedId);
    const { name, rarity, cost } = meta;
    const owned = isOwned(this.selectedId);
    const equipped = getActiveSkin() === this.selectedId;

    // Stop any prior effects/tweens and clear container
    this.killPreviewEffects();
    this.tweens.killTweensOf(this.previewRoot);
    this.previewRoot.removeAll(true);

    // Always reset styling first so legendary effects don't leak
    this.previewCrown?.destroy();
    this.previewCrown = undefined;
    this.previewName.setColor(this.previewTextColor);

    const radius = this.PREVIEW_RADIUS;

    // Inner container that can bob without moving the button
    const iconLayer = this.add.container(0, 0);
    this.previewRoot.add(iconLayer);

    // Border (inside iconLayer) — richer for legendary
    const border = this.add.graphics();
    if (rarity === "legendary") {
      border.lineStyle(7, GOLD_BASE, 0.95);
      border.strokeCircle(0, 0, radius + 8);
      border.lineStyle(2, GOLD_SOFT, 0.85);
      border.strokeCircle(0, 0, radius + 12);
    } else {
      border.lineStyle(6, this.rarityColor(rarity), 0.9);
      border.strokeCircle(0, 0, radius + 8);
      border.lineStyle(2, 0xffffff, 0.14);
      border.strokeCircle(0, 0, radius + 10);
    }
    iconLayer.add(border);

    // Icon (inside iconLayer)
    const icon = this.drawSkinIcon(this.selectedId, 0, 0);
    iconLayer.add(icon);

    // FX behind icon/button, on iconLayer
    this.playSkinEffectLoop(this.selectedId, iconLayer, radius);

    // Name & note
    this.previewName.setText(`${name} • ${rarity.toUpperCase()}`);
    this.previewNote.setText(
      owned
        ? equipped
          ? "Currently equipped."
          : "Owned. Tap Equip to use this skin."
        : `Price: ${cost} points`
    );

    // Legendary crown badge + warm title color
    if (this.selectedId === "legendary_halo") {
      // crown moved slightly right
      this.previewCrown = makeCrownEmoji(
        this,
        this.previewName.x - 23,
        this.previewName.y - 2
      );
      this.root.add(this.previewCrown);
      this.previewName.setColor("#ffe58a");
    }

    // Remove prior preview buttons (if any)
    this.previewRoot.list
      .filter((o) => (o as any).__isPreviewButton)
      .forEach((o) => o.destroy());

    // Button lives inside previewRoot, below circle
    const btnX = 0;
    const btnY = this.PREVIEW_BUTTON_Y;

    if (!owned) {
      const buyBtn = new Button(this, btnX, btnY, "Buy", "#ffffff");
      (buyBtn as any).__isPreviewButton = true;
      this.previewRoot.add(buyBtn);
      buyBtn.on("pointerup", () => this.onBuy(meta.cost));
    } else if (!equipped) {
      const equipBtn = new Button(this, btnX, btnY, "Equip", "#ffffff");
      (equipBtn as any).__isPreviewButton = true;
      this.previewRoot.add(equipBtn);
      equipBtn.on("pointerup", () => this.onEquip());
    } else {
      const equippedBtn = new Button(this, btnX, btnY, "Equipped", "#cfd6e4")
        .disableInteractive()
        .setAlpha(0.85);
      (equippedBtn as any).__isPreviewButton = true;
      this.previewRoot.add(equippedBtn);
    }
  }

  // --------- Actions ---------

  private onBuy(price: number) {
    if (spendFromWallet(price)) {
      ownSkin(this.selectedId);
      setActiveSkin(this.selectedId);
      SFX.play("bonus_collect");
      this.walletCounterTween(this.lastWalletValue, getWallet());
      this.confettiBurst(this.previewRoot.x, this.previewRoot.y - 6);
      this.toast("Purchased!", "#2ee6a8");
      this.refreshPreview();
      this.scene.restart(); // refresh grid ribbons/labels
    } else {
      SFX.play("fail");
      this.shakePreview();
      this.toast("Not enough points!", "#ff6a6a");
    }
  }

  private onEquip() {
    setActiveSkin(this.selectedId);
    SFX.play("ui_click");
    this.toast("Equipped!", "#ffd166");
    this.refreshPreview();
    this.scene.restart();
  }

  // --------- Visual helpers ---------

  private updateWallet(immediate = false) {
    const val = getWallet();
    if (immediate) {
      this.lastWalletValue = val;
      this.walletText?.setText(`Points: ${val}`);
      return;
    }
    this.walletCounterTween(this.lastWalletValue, val);
  }

  private walletCounterTween(from: number, to: number) {
    this.lastWalletValue = to;
    const o = { v: from };
    this.tweens.add({
      targets: o,
      v: to,
      duration: 450,
      ease: "Quad.easeOut",
      onUpdate: () => {
        this.walletText?.setText(`Points: ${Math.floor(o.v)}`);
      },
    });
  }

  private toast(msg: string, color: string) {
    this.toastObj?.destroy();
    const t = this.add
      .text(
        Math.floor(this.scale.width / 2),
        Math.floor(this.scale.height * 0.18),
        msg,
        {
          fontFamily: "sans-serif",
          fontSize: "18px",
          color,
        }
      )
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastObj = t;

    this.tweens.add({
      targets: t,
      alpha: { from: 0, to: 1 },
      duration: 160,
      yoyo: true,
      repeat: 1,
      hold: 550,
      onComplete: () => t.destroy(),
    });
  }

  private shakePreview() {
    this.tweens.add({
      targets: this.previewRoot,
      x: { from: this.previewRoot.x - 6, to: this.previewRoot.x + 6 },
      yoyo: true,
      repeat: 3,
      duration: 45,
    });
  }

  private confettiBurst(x: number, y: number) {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const g = this.add.graphics();
      const c =
        Phaser.Display.Color.HSVColorWheel()[
          Phaser.Math.Between(0, 359)
        ].color;
      g.fillStyle(c, 1);
      g.fillRect(0, 0, 3, 3);
      g.setPosition(
        x + Phaser.Math.Between(-6, 6),
        y + Phaser.Math.Between(-6, 6)
      );
      this.root.add(g);

      const dx = Phaser.Math.Between(-100, 100);
      const dy = Phaser.Math.Between(-160, -60);
      this.tweens.add({
        targets: g,
        x: g.x + dx,
        y: g.y + dy,
        alpha: { from: 1, to: 0 },
        duration: Phaser.Math.Between(420, 600),
        ease: "Cubic.easeOut",
        onComplete: () => g.destroy(),
      });
    }
  }

  private rarityColor(r: Rarity): number {
    switch (r) {
      case "common":
        return 0x7f8c8d;
      case "rare":
        return 0x2e86de;
      case "epic":
        return 0x9b59b6;
      case "legendary":
        return GOLD_BASE;
    }
  }

  private getMeta(id: SkinId) {
    return SKINS.find((s) => s.id === id)!;
  }

  // Icons (flat/clean for shop)
  private drawSkinIcon(id: SkinId, cx: number, cy: number) {
    const g = this.add.graphics({ x: cx, y: cy });
    const outlineAlpha = 0.85;

    switch (id) {
      case "classic":
        g.fillStyle(0xffffff, 1);
        g.fillCircle(0, 0, 7);
        break;
      case "lightning_bolt":
        g.fillStyle(0x35e3ff, 1);
        g.beginPath();
        g.moveTo(6, -10);
        g.lineTo(-2, 0);
        g.lineTo(4, 0);
        g.lineTo(-4, 10);
        g.lineTo(2, -2);
        g.lineTo(-4, -2);
        g.closePath();
        g.fillPath();
        break;
      case "pixel_spark":
        g.fillStyle(0xff66cc, 1);
        g.fillRect(-6, -6, 12, 12);
        break;
      case "cyber_shard":
        g.lineStyle(2, 0x2ee6a8, outlineAlpha);
        g.strokePoints(
          [
            { x: 0, y: -9 },
            { x: 7, y: 0 },
            { x: 0, y: 9 },
            { x: -7, y: 0 },
          ],
          true,
          true
        );
        break;
      case "starburst":
        g.lineStyle(3, 0xffdc5e, outlineAlpha);
        g.beginPath();
        g.moveTo(-9, 0);
        g.lineTo(9, 0);
        g.moveTo(0, -9);
        g.lineTo(0, 9);
        g.strokePath();
        break;
      case "vortex_ring":
        g.lineStyle(3, 0x9b6eff, outlineAlpha);
        g.strokeCircle(0, 0, 8);
        break;
      case "plasma_flame":
        g.fillStyle(0xff6a6a, 1);
        g.beginPath();
        g.moveTo(0, -10);
        g.lineTo(8, 0);
        g.lineTo(0, 10);
        g.lineTo(-8, 0);
        g.closePath();
        g.fillPath();
        break;
      case "void_glitch":
        g.lineStyle(2, 0x00ffea, outlineAlpha);
        g.strokeRect(-8, -8, 16, 16);
        g.lineStyle(1, 0xff00aa, outlineAlpha * 0.9);
        g.strokeRect(-5, -5, 10, 10);
        break;
      case "chroma_dragon":
        g.fillStyle(0x00ffd5, 1);
        g.beginPath();
        g.moveTo(0, -10);
        g.lineTo(10, 0);
        g.lineTo(0, 10);
        g.lineTo(-10, 0);
        g.closePath();
        g.fillPath();
        g.lineStyle(1.5, 0xff33cc, outlineAlpha);
        g.strokeCircle(0, 0, 6);
        break;
      case "legendary_halo":
        g.lineStyle(3, 0xffffff, outlineAlpha);
        g.strokeCircle(0, 0, 10);
        g.lineStyle(1.5, GOLD_SOFT, outlineAlpha);
        g.strokeCircle(0, 0, 6);
        break;
    }
    return g;
  }

  // --------- Preview effects (shop-only) ---------

  private killPreviewEffects() {
    this.previewTimers.forEach((e) => e.remove(false));
    this.previewTimers = [];
    if (this.previewRoot) {
      this.tweens.killTweensOf(this.previewRoot);
      this.previewRoot.list.forEach((c) => this.tweens.killTweensOf(c));
      this.previewRoot.list
        .filter((o) => (o as any).__isPreviewButton)
        .forEach((o) => o.destroy());
    }
  }

  private playSkinEffectLoop(
    id: SkinId,
    layer: Phaser.GameObjects.Container,
    radius: number
  ) {
    // Idle bob on icon layer only
    this.tweens.killTweensOf(layer);
    this.tweens.add({
      targets: layer,
      y: 4,
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    const addTimer = (cfg: Phaser.Types.Time.TimerEventConfig) => {
      const ev = this.time.addEvent({ ...cfg, loop: true });
      this.previewTimers.push(ev);
    };

    const addTrail = (color: number, life = 600, dist = 22) => {
      const dot = this.add.graphics({ x: 0, y: 0 });
      dot.fillStyle(color, 0.8);
      dot.fillCircle(0, 0, 3);
      dot.setDepth(-1);
      layer.add(dot);
      this.tweens.add({
        targets: dot,
        x: Phaser.Math.Between(-dist, dist),
        y: Phaser.Math.Between(-dist, dist),
        alpha: { from: 0.8, to: 0 },
        duration: life,
        ease: "Cubic.easeOut",
        onComplete: () => dot.destroy(),
      });
    };

    switch (id) {
      case "lightning_bolt":
      case "cyber_shard":
        addTimer({ delay: 120, callback: () => addTrail(0x35e3ff, 500, 28) });
        break;

      case "pixel_spark":
        addTimer({
          delay: 500,
          callback: () => this.ringPulse(0, 0, 0xff66cc, radius * 0.9, layer),
        });
        break;

      case "starburst":
        addTimer({
          delay: 800,
          callback: () => this.ringPulse(0, 0, 0xffdc5e, radius * 1.05, layer),
        });
        break;

      case "vortex_ring":
        addTimer({
          delay: 1200,
          callback: () => this.breathGlow(0, 0, 0x9b6eff, radius, layer),
        });
        break;

      case "plasma_flame":
        addTimer({ delay: 700, callback: () => this.emberBurst(0, 0, layer) });
        break;

      case "void_glitch":
        addTimer({
          delay: 450,
          callback: () => this.glitchSquares(0, 0, layer),
        });
        break;

      case "chroma_dragon":
        addTimer({
          delay: 900,
          callback: () =>
            this.ringPulse(0, 0, 0x00ffd5, radius * 1.1, layer, 0xff33cc),
        });
        break;

      case "legendary_halo": {
        // soft breathing glow
        addTimer({
          delay: 1000,
          callback: () => this.breathGlow(0, 0, GOLD_BASE, radius + 6, layer),
        });

        // rotating twin gold arcs hugging the halo
        const arcBack = this.add.graphics();
        const arcFront = this.add.graphics();
        arcBack.setDepth(-1);
        arcFront.setDepth(-1);
        layer.add(arcBack);
        layer.add(arcFront);

        const drawArcs = (rot: number) => {
          const a1 = Phaser.Math.DegToRad(rot);
          const a2 = Phaser.Math.DegToRad(rot + 70);

          arcBack.clear();
          arcBack.lineStyle(6, GOLD_DARK, 0.55);
          arcBack.beginPath();
          arcBack.arc(0, 0, radius + 4, a1, a2);
          arcBack.strokePath();

          arcFront.clear();
          arcFront.lineStyle(4, GOLD_SOFT, 0.9);
          arcFront.beginPath();
          arcFront.arc(0, 0, radius + 4, a1 + 0.12, a2 + 0.12);
          arcFront.strokePath();
        };

        let rot = 0;
        addTimer({
          delay: 28,
          callback: () => {
            rot = (rot + 1.8) % 360;
            drawArcs(rot);
          },
        });

        // tiny orbiting sparkles
        const mkSpark = (phase: number) => {
          const g = this.add.graphics();
          g.fillStyle(0xffffff, 1);
          g.fillCircle(0, 0, 2.5);
          g.setDepth(10);
          layer.add(g);
          return { g, phase };
        };
        const s1 = mkSpark(0),
          s2 = mkSpark(Math.PI);

        addTimer({
          delay: 16,
          callback: () => {
            const t = this.time.now * 0.002;
            [s1, s2].forEach((s) => {
              const a = t + s.phase;
              const rr = radius + 2;
              s.g.x = Math.cos(a) * rr;
              s.g.y = Math.sin(a) * rr;
              s.g.alpha = 0.65 + 0.35 * Math.sin(a * 2.0);
            });
          },
        });
        break;
      }

      case "classic":
      default:
        addTimer({
          delay: 1400,
          callback: () =>
            this.ringPulse(0, 0, 0xffffff, radius * 0.9, layer),
        });
        break;
    }
  }

  private ringPulse(
    x: number,
    y: number,
    color: number,
    r: number,
    layer?: Phaser.GameObjects.Container,
    altColor?: number
  ) {
    const g = this.add.graphics({ x, y });
    g.setDepth(-1);
    g.lineStyle(3, color, 0.85);
    g.strokeCircle(0, 0, r * 0.6);
    if (altColor !== undefined) {
      g.lineStyle(2, altColor, 0.6);
      g.strokeCircle(0, 0, r * 0.35);
    }
    (layer ?? this.previewRoot ?? this.root).add(g);
    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0 },
      scale: { from: 1, to: 1.2 },
      duration: 520,
      ease: "Cubic.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  private breathGlow(
    x: number,
    y: number,
    color: number,
    r: number,
    layer?: Phaser.GameObjects.Container
  ) {
    const g = this.add.graphics({ x, y });
    g.setDepth(-1);
    g.fillStyle(color, 0.12);
    g.fillCircle(0, 0, r + 6);
    (layer ?? this.previewRoot ?? this.root).add(g);
    this.tweens.add({
      targets: g,
      alpha: { from: 0.12, to: 0 },
      scale: { from: 1, to: 1.25 },
      duration: 900,
      ease: "Sine.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  private emberBurst(x: number, y: number, layer?: Phaser.GameObjects.Container) {
    const L = layer ?? this.previewRoot ?? this.root;
    for (let i = 0; i < 8; i++) {
      const s = this.add.graphics({ x, y });
      s.setDepth(-1);
      s.fillStyle(0xff6a6a, 1);
      s.fillCircle(0, 0, 2);
      L.add(s);
      const ang = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
      const d = Phaser.Math.Between(20, 50);
      this.tweens.add({
        targets: s,
        x: x + Math.cos(ang) * d,
        y: y + Math.sin(ang) * d,
        alpha: { from: 1, to: 0 },
        duration: 520,
        ease: "Cubic.easeOut",
        onComplete: () => s.destroy(),
      });
    }
  }

  private glitchSquares(
    x: number,
    y: number,
    layer?: Phaser.GameObjects.Container
  ) {
    const g = this.add.graphics({ x, y });
    g.setDepth(-1);
    g.lineStyle(2, 0x00ffea, 1);
    g.strokeRect(-12, -12, 24, 24);
    g.lineStyle(1, 0xff00aa, 1);
    g.strokeRect(-9, -9, 18, 18);
    (layer ?? this.previewRoot ?? this.root).add(g);
    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0 },
      x: x + Phaser.Math.Between(-6, 6),
      y: y + Phaser.Math.Between(-6, 6),
      duration: 280,
      ease: "Sine.easeOut",
      onComplete: () => g.destroy(),
    });
  }

  private drawRings(vw: number, vh: number) {
    const g = this.add.graphics();
    const cx = vw / 2,
      cy = vh / 2;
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
      ease: "Sine.easeInOut",
    });
  }
}
