import React from "react";
import {
  Anchor,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  Moon,
  Package,
  RotateCcw,
  Ship,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  Wrench,
  RefreshCw,
} from "lucide-react";
import {
  ESCORT_COSTS,
  GameState,
  LogEntry,
  TIME_PHASE_LABELS,
  TimePhase,
  WEATHER_LABELS,
  WEATHER_SPEED_MODIFIER,
  getCargoMax,
  getCargoUsed,
  getFleetSize,
  getTotalFirepower,
} from "../types/game";

interface NavalHUDProps {
  gameState: GameState;
  timePhase: TimePhase;
  cooldownSec: number;
  soundEnabled: boolean;
  dockCollapsed: boolean;
  logs: LogEntry[];
  onToggleSound: () => void;
  onNewGame?: () => void;
  onToggleDock: () => void;
  onResetCamera: () => void;
  onCycleWeather: () => void;
  onCycleTimePhase: () => void;
  onOpenTrade: () => void;
  onOpenUpgrade: () => void;
  onRecruitEscort: () => void;
  onSailOrReturn: () => void;
}

export const NavalHUD: React.FC<NavalHUDProps> = ({
  gameState,
  timePhase,
  cooldownSec,
  soundEnabled,
  dockCollapsed,
  logs,
  onToggleSound,
  onNewGame,
  onToggleDock,
  onResetCamera,
  onCycleWeather,
  onCycleTimePhase,
  onOpenTrade,
  onOpenUpgrade,
  onRecruitEscort,
  onSailOrReturn,
}) => {
  const isDocked = gameState.mode === "DOCKED";
  const isAtSea = gameState.mode === "AT_SEA";
  const isReturning = gameState.mode === "RETURNING";

  const fleetSize = getFleetSize(gameState);
  const cargoUsed = getCargoUsed(gameState);
  const cargoMax = getCargoMax(gameState);
  const firepower = getTotalFirepower(gameState);
  const nextEscortCost =
    gameState.escortsCount < 3 ? ESCORT_COSTS[gameState.escortsCount] : null;

  const speedPct = Math.round(WEATHER_SPEED_MODIFIER[gameState.weather] * 100);

  const statusText = isDocked
    ? "港灣停泊"
    : isReturning
      ? "返航回港中"
      : `遠洋航行 · 事件 ${cooldownSec}s`;

  const statusColorClass = isDocked
    ? "text-[#9df0c0]"
    : isReturning
      ? "text-[#ffe08a]"
      : "text-[#8fd3ff]";

  const WeatherIcon =
    gameState.weather === "Rain"
      ? CloudRain
      : gameState.weather === "Fog"
        ? CloudFog
        : Sun;

  const TimeIcon =
    timePhase === "Dawn"
      ? Sunrise
      : timePhase === "Dusk"
        ? Sunset
        : timePhase === "Night"
          ? Moon
          : Sun;

  return (
    <>
      {/* Top Bar */}
      <header className="pointer-events-none fixed top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-lg border border-[#cfa13a]/70 bg-[#0c1f36]/94 px-4 py-2 shadow-lg">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0 text-base font-black tracking-wide text-[#f4d36a]">
            <Anchor className="h-4 w-4 text-[#f4d36a]" />
            <span>航海霸業</span>
          </div>

          <div className="hidden h-4 w-px bg-[#cfa13a]/35 sm:block" />

          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs sm:text-sm">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">金幣</span>
              <span className="font-num font-bold text-[#f4d36a]">{gameState.gold} G</span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">艦隊</span>
              <span className="font-num font-bold text-[#f6ebd4]">{fleetSize} / 4 艘</span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">耐久</span>
              <span className="font-num font-bold text-[#f6ebd4]">
                {gameState.hp} / {gameState.maxHp}
              </span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">貨艙</span>
              <span className="font-num font-bold text-[#f6ebd4]">
                {cargoUsed} / {cargoMax}
              </span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">火力 / 聲望</span>
              <span className="font-num font-bold text-[#f4d36a]">
                {firepower} / {gameState.fame}
              </span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#b7c8db]">時辰 / 海象</span>
              <span className="font-num font-bold text-[#f6ebd4]">
                {TIME_PHASE_LABELS[timePhase]} · {WEATHER_LABELS[gameState.weather]}
                {speedPct < 100 ? ` (${speedPct}% 航速)` : ""}
              </span>
            </div>
            <span className="text-[#cfa13a]/40" aria-hidden="true">·</span>
            <span className={`font-num font-bold whitespace-nowrap ${statusColorClass}`}>
              {statusText}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetCamera}
            title="重設鏡頭視角"
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a]/70 bg-[#0d2038]/95 px-3 py-2 text-xs font-bold text-[#f6ebd4] shadow-md transition-colors hover:border-[#f4d36a] hover:text-[#f4d36a] focus-visible:outline-2 focus-visible:outline-[#f4d36a]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重設視角</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3.5 py-2 text-xs font-bold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-[#f4d36a] ${
              soundEnabled
                ? "border-[#cfa13a] bg-[#142d4a]/95 text-[#f4d36a] hover:border-[#f4d36a]"
                : "border-[#6c7580] bg-[#1e222a]/95 text-[#a8b2bd] hover:text-[#f6ebd4]"
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundEnabled ? "航海音效：開啟" : "航海音效：靜音"}</span>
          </button>

          {onNewGame && (
            <button
              type="button"
              onClick={onNewGame}
              title="重新開始（清除存檔）"
              className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#6c7580] bg-[#1e222a]/95 px-3.5 py-2 text-xs font-bold text-[#a8b2bd] shadow-md transition-colors hover:text-[#f6ebd4] focus-visible:outline-2 focus-visible:outline-[#f4d36a]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>重新開始</span>
            </button>
          )}
        </div>
      </header>

      {/* Camera Orbit Hint */}
      <div className="pointer-events-none fixed top-16 right-4 z-10 hidden rounded-md border border-[#cfa13a]/35 bg-[#0b1b2e]/85 px-2.5 py-1 text-[11.5px] text-[#d7e3f0] md:block">
        左鍵拖曳 360° 旋轉視角 · 滾輪縮放 · 右鍵平移 · H 鍵收合操作列
      </div>

      {/* Live Voyage Log Feed */}
      <div
        className={`pointer-events-none fixed left-4 z-10 flex w-[320px] max-w-[calc(100vw-32px)] flex-col gap-1.5 transition-all duration-200 ${
          dockCollapsed ? "bottom-12" : "bottom-24"
        }`}
      >
        {logs.map((entry) => (
          <div
            key={entry.id}
            className="animate-log-in rounded-md border border-[#cfa13a]/80 bg-[#f4e8cc]/95 px-3 py-2 text-xs font-semibold text-[#2c1d0f] shadow-md"
          >
            {entry.text}
          </div>
        ))}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed bottom-3 left-1/2 z-20 flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col items-center transition-transform duration-200 ease-out ${
          dockCollapsed ? "translate-y-[calc(100%-30px)]" : "translate-y-0"
        }`}
      >
        <button
          type="button"
          onClick={onToggleDock}
          className="flex cursor-pointer items-center gap-1 rounded-t-lg border border-b-0 border-[#cfa13a]/80 bg-[#10253d]/96 px-3 py-1 text-[11px] font-bold text-[#f4d36a] transition-colors hover:bg-[#173557]"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>展開操作列</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>收合操作列</span>
            </>
          )}
        </button>

        <footer className="flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-[#cfa13a] bg-[#0d1f35]/96 px-3.5 py-2.5 shadow-2xl">
          <button
            type="button"
            disabled={!isDocked}
            onClick={onOpenTrade}
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a] bg-gradient-to-b from-[#f5e7c8] to-[#dcc08b] px-3.5 py-2 text-sm font-bold text-[#2c1d0f] shadow-[0_2px_0_#8c6419] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
          >
            <Package className="h-4 w-4" />
            <span>裝載貨物</span>
          </button>

          <button
            type="button"
            disabled={!isDocked}
            onClick={onOpenUpgrade}
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a] bg-gradient-to-b from-[#f5e7c8] to-[#dcc08b] px-3.5 py-2 text-sm font-bold text-[#2c1d0f] shadow-[0_2px_0_#8c6419] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
          >
            <Wrench className="h-4 w-4" />
            <span>升級火力/貨艙</span>
          </button>

          <button
            type="button"
            disabled={!isDocked || nextEscortCost === null || gameState.gold < nextEscortCost}
            onClick={onRecruitEscort}
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a] bg-gradient-to-b from-[#f5e7c8] to-[#dcc08b] px-3.5 py-2 text-sm font-bold text-[#2c1d0f] shadow-[0_2px_0_#8c6419] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
          >
            <Ship className="h-4 w-4" />
            <span className="font-num">
              {nextEscortCost === null
                ? "護衛艦隊已滿編 (3/3)"
                : `擴編護衛艦 (${gameState.escortsCount}/3 · ${nextEscortCost}G)`}
            </span>
          </button>

          <div className="hidden h-6 w-px bg-[#cfa13a]/35 sm:block" />

          <button
            type="button"
            onClick={onCycleTimePhase}
            title="切換晝夜時辰"
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a]/70 bg-[#142e4d] px-3 py-2 text-xs font-bold text-[#f6ebd4] transition-colors hover:border-[#f4d36a] hover:text-[#f4d36a]"
          >
            <TimeIcon className="h-4 w-4 text-[#f4d36a]" />
            <span>時辰：{TIME_PHASE_LABELS[timePhase]}</span>
          </button>

          <button
            type="button"
            onClick={onCycleWeather}
            title="切換海象天氣"
            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#cfa13a]/70 bg-[#142e4d] px-3 py-2 text-xs font-bold text-[#f6ebd4] transition-colors hover:border-[#f4d36a] hover:text-[#f4d36a]"
          >
            <WeatherIcon className="h-4 w-4 text-[#8fd3ff]" />
            <span>天氣：{WEATHER_LABELS[gameState.weather]}</span>
          </button>

          <button
            type="button"
            disabled={!isDocked && !isAtSea}
            onClick={onSailOrReturn}
            className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-4 py-2 text-sm font-bold transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 ${
              isDocked
                ? "border-[#ffe394] bg-gradient-to-b from-[#f3c456] to-[#c98c1c] text-[#1f1204] shadow-[0_2px_0_#7a5209]"
                : "border-[#93d5ff] bg-gradient-to-b from-[#3c8dbc] to-[#1f5c85] text-[#fff8e6] shadow-[0_2px_0_#10344d]"
            }`}
          >
            <Compass className="h-4 w-4" />
            <span>
              {isDocked
                ? "揚帆出海"
                : isAtSea
                  ? "返航回港"
                  : isReturning
                    ? "返航進港中..."
                    : "海戰事件處理中..."}
            </span>
          </button>
        </footer>
      </div>
    </>
  );
};
