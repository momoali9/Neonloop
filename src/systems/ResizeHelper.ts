// src/systems/ResizeHelper.ts
import Phaser from "phaser";

/**
 * Debounced, leak-free rebuild wiring for RESIZE mode scenes.
 * Call once per scene: resizeHelper.rebuildOnResize(this, rebuild)
 */
export const resizeHelper = {
  rebuildOnResize(scene: Phaser.Scene, rebuild: () => void) {
    // in case caller didn't run it yet
    try { rebuild(); } catch {}

    const onResize = () => {
      // debounce one tick so Scale size is final
      scene.time.delayedCall(0, rebuild);
    };

    scene.scale.on(Phaser.Scale.Events.RESIZE, onResize, scene);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.scale.off(Phaser.Scale.Events.RESIZE, onResize, scene);
    });
  },
};
