export type GameMode = "DOCKED" | "AT_SEA" | "EVENT_PAUSED" | "COMBAT_ANIM" | "RETURNING";

export type WeatherType = "Clear" | "Rain" | "Fog";

export type TimePhase = "Dawn" | "Day" | "Dusk" | "Night";

export const WEATHER_SPEED_MODIFIER: Record<WeatherType, number> = {
  Clear: 1.0,
  Fog: 0.88,
  Rain: 0.82,
};

export const WEATHER_LABELS: Record<WeatherType, string> = {
  Clear: "晴朗",
  Rain: "細雨",
  Fog: "濃霧",
};

export const TIME_PHASE_LABELS: Record<TimePhase, string> = {
  Dawn: "黎明",
  Day: "白晝",
  Dusk: "黃昏",
  Night: "深夜",
};

export type GoodId = "wine" | "spice" | "silk";

export interface GoodItem {
  id: GoodId;
  name: string;
  buy: number;
  weight: number;
  baseSell: number;
  desc: string;
}

export const GOODS: GoodItem[] = [
  { id: "wine", name: "地中海葡萄酒", buy: 18, weight: 1, baseSell: 34, desc: "輕便暢銷的特產酒桶" },
  { id: "spice", name: "東方香料", buy: 32, weight: 2, baseSell: 62, desc: "貴族最愛的珍貴辛香料" },
  { id: "silk", name: "皇家絲綢", buy: 58, weight: 4, baseSell: 114, desc: "利潤極高的頂級織品" },
];

export const ESCORT_COSTS = [450, 900, 1500] as const;

export interface UpgradeLevels {
  cargo: number;
  cannon: number;
  sailor: number;
}

export interface GameState {
  mode: GameMode;
  weather: WeatherType;
  gold: number;
  fame: number;
  hp: number;
  maxHp: number;
  baseCargoMax: number;
  baseFirepower: number;
  sailorLevel: number;
  escortsCount: number;
  cargo: Record<GoodId, number>;
  voyageLootGold: number;
  voyageTreasures: number;
  eventCooldown: number;
  lastEventType: SeaEventType | null;
  upgradeLevels: UpgradeLevels;
}

export type SeaEventType = "pirate" | "treasure" | "storm";

export interface SeaEventChoice {
  id: string;
  label: string;
  hint: string;
  isCombat: boolean;
}

export interface ActiveSeaEvent {
  type: SeaEventType;
  title: string;
  description: string;
  choices: SeaEventChoice[];
}

export interface LogEntry {
  id: number;
  text: string;
}

export function getCargoMax(state: GameState): number {
  return state.baseCargoMax + state.escortsCount * 14;
}

export function getCargoUsed(state: GameState): number {
  let total = 0;
  for (const g of GOODS) {
    total += (state.cargo[g.id] || 0) * g.weight;
  }
  return total;
}

export function getTotalFirepower(state: GameState): number {
  return state.baseFirepower + state.escortsCount * 14;
}

export function getFleetSize(state: GameState): number {
  return 1 + state.escortsCount;
}
