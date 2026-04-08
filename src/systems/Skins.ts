// src/systems/Skins.ts
import Save from "./Save";

export type SkinId =
  | "classic"
  | "lightning_bolt"
  | "pixel_spark"
  | "cyber_shard"
  | "starburst"
  | "vortex_ring"
  | "plasma_flame"
  | "void_glitch"
  | "chroma_dragon"
  | "legendary_halo";

export type SkinMeta = {
  id: SkinId;
  name: string;
  cost: number;
  rarity: "common" | "rare" | "epic" | "legendary";
};

export const SKINS: SkinMeta[] = [
  { id: "classic",        name: "Classic Dot",    cost: 0,    rarity: "common" },
  { id: "lightning_bolt", name: "Lightning Bolt", cost: 200,  rarity: "common" },
  { id: "pixel_spark",    name: "Pixel Spark",    cost: 300,  rarity: "common" },
  { id: "cyber_shard",    name: "Cyber Shard",    cost: 400,  rarity: "rare" },
  { id: "starburst",      name: "Starburst",      cost: 500,  rarity: "rare" },
  { id: "vortex_ring",    name: "Vortex Ring",    cost: 600, rarity: "rare" },
  { id: "plasma_flame",   name: "Plasma Flame",   cost: 700, rarity: "epic" },
  { id: "void_glitch",    name: "Void Glitch",    cost: 800, rarity: "epic" },
  { id: "chroma_dragon",  name: "Chroma Dragon",  cost: 900, rarity: "epic" },
  { id: "legendary_halo", name: "Legendary Halo", cost: 1000, rarity: "legendary" },
];

const WALLET_KEY = "wallet_points";
const OWNED_KEY = "owned_skins";
const ACTIVE_KEY = "active_skin";

export function getWallet(): number { return Save.get<number>(WALLET_KEY, 0); }
export function addToWallet(amount: number){ Save.set(WALLET_KEY, Math.max(0, getWallet() + Math.max(0, amount))); }
export function spendFromWallet(amount: number): boolean {
  const w = getWallet(); if (w < amount) return false; Save.set(WALLET_KEY, w - amount); return true;
}

function getOwned(): Set<SkinId> {
  const arr = Save.get<SkinId[]>(OWNED_KEY, ["classic"]);
  return new Set(arr);
}
function setOwned(set: Set<SkinId>){ Save.set(OWNED_KEY, Array.from(set)); }

export function isOwned(id: SkinId){ return getOwned().has(id); }
export function ownSkin(id: SkinId){ const s = getOwned(); s.add(id); setOwned(s); }

export function getActiveSkin(): SkinId { return Save.get<SkinId>(ACTIVE_KEY, "classic"); }
export function setActiveSkin(id: SkinId){ Save.set(ACTIVE_KEY, id); }

export function getSkinMeta(id: SkinId){ return SKINS.find(s => s.id === id)!; }
