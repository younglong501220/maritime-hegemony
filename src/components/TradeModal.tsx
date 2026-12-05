import React from "react";
import { Package, X, Zap } from "lucide-react";
import { GOODS, GameState, GoodId, getCargoMax, getCargoUsed } from "../types/game";

interface TradeModalProps {
  open: boolean;
  gameState: GameState;
  onClose: () => void;
  onBuy: (id: GoodId, amount: number) => void;
  onRefund: (id: GoodId) => void;
  onFillCargo: () => void;
}

export const TradeModal: React.FC<TradeModalProps> = ({
  open,
  gameState,
  onClose,
  onBuy,
  onRefund,
  onFillCargo,
}) => {
  if (!open) return null;

  const cargoUsed = getCargoUsed(gameState);
  const cargoMax = getCargoMax(gameState);
  const freeSpace = cargoMax - cargoUsed;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060f1c]/70 p-4">
      <div className="w-full max-w-[520px] rounded-xl border-2 border-[#8c6419] bg-gradient-to-br from-[#f6ebd4] via-[#e8d3ab] to-[#d2b482] p-6 text-[#2c1d0f] shadow-2xl outline outline-2 -outline-offset-6 outline-[#cfa13a]">
        <div className="mb-3 flex items-center justify-between border-b border-[#8c6419]/35 pb-2.5">
          <h2 className="flex items-center gap-2 text-lg font-black text-[#2f1b0a]">
            <Package className="h-5 w-5 text-[#8c6419]" />
            <span>地中海港灣商會 · 裝載貨物</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉貿易視窗"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#5f3d1a]/40 bg-[#5f3d1a]/10 text-[#2c1d0f] hover:bg-[#a82824]/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-[#573d23]">
          在港口採購地中海特產裝船，出海冒險後返航卸貨即可賺取高額貿易利潤（無敵艦隊規模越大，遠洋商路分紅越高）。
        </p>

        <div className="flex flex-col gap-2.5">
          {GOODS.map((g) => {
            const qty = gameState.cargo[g.id] || 0;
            const canBuy1 = gameState.gold >= g.buy && freeSpace >= g.weight;
            const canBuy5 = gameState.gold >= g.buy * 5 && freeSpace >= g.weight * 5;
            const fleetProfit = Math.round(g.baseSell * (1 + gameState.escortsCount * 0.14));

            return (
              <div
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#8c6419]/40 bg-[#fffaee]/70 px-3 py-2.5"
              >
                <div>
                  <div className="text-sm font-extrabold text-[#2c1d0f]">
                    {g.name}{" "}
                    <span className="font-num text-xs font-semibold text-[#7a5624]">
                      (已裝 {qty} 件)
                    </span>
                  </div>
                  <div className="font-num text-xs text-[#573d23]">
                    進價 {g.buy} G · 佔重 {g.weight} · 返航預估售價 {fleetProfit} G
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canBuy1}
                    onClick={() => onBuy(g.id, 1)}
                    className="cursor-pointer rounded-md border border-[#8c6419] bg-gradient-to-b from-[#f3cd6d] to-[#d49f35] px-2.5 py-1.5 text-xs font-bold text-[#241506] shadow-[0_2px_0_#7a5209] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    買 1
                  </button>
                  <button
                    type="button"
                    disabled={!canBuy5}
                    onClick={() => onBuy(g.id, 5)}
                    className="cursor-pointer rounded-md border border-[#8c6419] bg-gradient-to-b from-[#f3cd6d] to-[#d49f35] px-2.5 py-1.5 text-xs font-bold text-[#241506] shadow-[0_2px_0_#7a5209] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    買 5
                  </button>
                  <button
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => onRefund(g.id)}
                    className="cursor-pointer rounded-md border border-[#8c6419] bg-gradient-to-b from-[#e5d8bc] to-[#c7b28b] px-2.5 py-1.5 text-xs font-bold text-[#241506] shadow-[0_2px_0_#7a5209] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    卸退
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#8c6419]/30 pt-3 text-xs font-bold text-[#573d23]">
          <span className="font-num">
            目前貨艙載重：{cargoUsed} / {cargoMax}（金幣：{gameState.gold} G）
          </span>
          <button
            type="button"
            onClick={onFillCargo}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-[#8c6419] bg-gradient-to-b from-[#f3cd6d] to-[#d49f35] px-3 py-1.5 text-xs font-bold text-[#241506] shadow-[0_2px_0_#7a5209] hover:brightness-105"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>一鍵均衡裝滿</span>
          </button>
        </div>
      </div>
    </div>
  );
};
