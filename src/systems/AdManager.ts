// Basic Launch build: ads disabled (no-op manager)

export type AdResult = { success: boolean };

const AdManager = {
  // Hard off for Basic Launch (auto-QA will fail if ads are requested)
  isEnabled(): boolean {
    return false;
  },

  // No-op interstitial
  async showInterstitial(_scene: Phaser.Scene): Promise<AdResult> {
    // Intentionally do nothing for Basic Launch
    // Return a resolved promise so callers don't break.
    return { success: false };
  },

  // No-op rewarded
  async showRewarded(_scene: Phaser.Scene): Promise<AdResult> {
    return { success: false };
  },
};

export default AdManager;
