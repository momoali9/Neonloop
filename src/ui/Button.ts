import Phaser from "phaser";

export default class Button extends Phaser.GameObjects.Text {
  constructor(scene: Phaser.Scene, x: number, y: number, label: string, color = "#ffffff") {
    super(scene, x, y, label, {
      fontFamily:"sans-serif",
      fontSize:"28px",
      color,
      padding:{ left:16, right:16, top:10, bottom:10 }
    });
    this.setOrigin(0.5);
    this.setInteractive({ useHandCursor: true });
    scene.add.existing(this);

    this.on("pointerover", () => this.setAlpha(0.85));
    this.on("pointerout",  () => this.setAlpha(1));
  }
}
