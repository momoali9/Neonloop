// src/systems/Crazy.ts
export async function initCrazy(): Promise<boolean> {
  const w = window as any;
  if (!w.CrazyGames || !w.CrazyGames.SDK) return false;
  try {
    await w.CrazyGames.SDK.init(); // required before data calls
    return true;
  } catch (e) {
    console.warn("CrazyGames SDK init failed:", e);
    return false;
  }
}

export function getCrazyData() {
  return (window as any)?.CrazyGames?.SDK?.data ?? null;
}
