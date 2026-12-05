import React from "react";
import { Wrench, X } from "lucide-react";
import { GameState, getCargoMax, getTotalFirepower } from "../types/game";

export type UpgradeKey = "cargo" | "cannon" | "sailor" | "repair";

interface UpgradeModalProps {
  open: boolean;
  gameState: GameState;
  onClose: () => void;
  onUpgrade: (key: UpgradeKey) => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  open,
  gameState,
  onClose,
  onUpgrade,
}) => {
  if (!open) return null;

  const cargoCost = 180 + gameState.upgradeLevels.cargo * 110;
  const cannonCost = 200 + gameState.upgradeLevels.cannon * 120;
  const sailorCost = 170 + gameState.upgradeLevels.sailor * 100;
  const needRepair = gameState.hp < gameState.maxHp;
  const repairCost = Math.max(25, Math.round((gameState.maxHp - gameState.hp) * 0.9));

  const upgrades: Array<{
    id: UpgradeKey;
    name: string;
    meta: string;
    cost: number;
    disabled: boolean;
    label: string;
  }> = [
    {
      id: "cargo",
      name: `擴建旗艦深水貨艙 (Lv.${gameState.upgradeLevels.cargo + 1})`,
      meta: `貨艙總容量 +14（目前 ${getCargoMax(gameState)}），每次遠航可載更多高價特產`,
      cost: cargoCost,
      disabled: gameState.gold < cargoCost,
      label: `${cargoCost} G`,
    },
    {
      id: "cannon",
      name: `強化船舷重型加農砲 (Lv.${gameState.upgradeLevels.cannon + 1})`,
      meta: `艦隊總火力 +12（目前 ${getTotalFirepower(gameState)}），海戰迎擊海盜時戰損更低`,
      cost: cannonCost,
      disabled: gameState.gold < cannonCost,
      label: `${cannonCost} G`,
    },
    {
      id: "sailor",
      name: `招募老練地中海水手 (Lv.${gameState.sailorLevel})`,
      meta: "艦隊耐久上限 +25 並立即補滿耐久，提升暴風雨抗性",
      cost: sailorCost,
      disabled: gameState.gold < sailorCost,
      label: `${sailorCost} G`,
    },
    {
      id: "repair",
      name: "船塢緊急修繕艦隊",
      meta: needRepair
        ? `將艦隊耐久從 ${gameState.hp} 修復至全滿 ${gameState.maxHp}`
        : "目前艦隊船體完好無損，無需修繕",
      cost: repairCost,
      disabled: !needRepair || gameState.gold < repairCost,
      label: needRepair ? `${repairCost} G` : "已滿",
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060f1c]/70 p-4">
      <div className="w-full max-w-[520px] rounded-xl border-2 border-[#8c6419] bg-gradient-to-br from-[#f6ebd4] via-[#e8d3ab] to-[#d2b482] p-6 text-[#2c1d0f] shadow-2xl outline outline-2 -outline-offset-6 outline-[#cfa13a]">
        <div className="mb-3 flex items-center justify-between border-b border-[#8c6419]/35 pb-2.5">
          <h2 className="flex items-center gap-2 text-lg font-black text-[#2f1b0a]">
            <Wrench className="h-5 w-5 text-[#8c6419]" />
            <span>皇家造船廠 · 船艦升級與整補</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉升級視窗"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#5f3d1a]/40 bg-[#5f3d1a]/10 text-[#2c1d0f] hover:bg-[#a82824]/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-[#573d23]">
          強化船舷加農砲、擴建深水貨艙或招募老練水手，讓您的艦隊在面對海盜與暴風雨時所向披靡。
        </p>

        <div className="flex flex-col gap-2.5">
          {upgrades.map((u) => (
            <div
              key={u.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-[#8c6419]/40 bg-[#fffaee]/70 px-3 py-2.5"
            >
              <div>
                <div className="text-sm font-extrabold text-[#2c1d0f]">{u.name}</div>
                <div className="text-xs text-[#573d23]">{u.meta}</div>
              </div>
              <button
                type="button"
                disabled={u.disabled}
                onClick={() => onUpgrade(u.id)}
                className="font-num shrink-0 cursor-pointer rounded-md border border-[#8c6419] bg-gradient-to-b from-[#f3cd6d] to-[#d49f35] px-3 py-1.5 text-xs font-bold text-[#241506] shadow-[0_2px_0_#7a5209] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {u.label}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
