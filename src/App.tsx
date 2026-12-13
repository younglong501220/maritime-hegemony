import { useCallback, useEffect, useRef, useState } from "react";
import { NavalSoundManager } from "./audio/NavalSoundManager";
import { NavalHUD } from "./components/NavalHUD";
import { SeaEventModal } from "./components/SeaEventModal";
import { TradeModal } from "./components/TradeModal";
import { UpgradeKey, UpgradeModal } from "./components/UpgradeModal";
import { NavalSceneController } from "./three/NavalSceneController";
import {
  ActiveSeaEvent,
  ESCORT_COSTS,
  GOODS,
  GameState,
  GoodId,
  LogEntry,
  SeaEventType,
  TimePhase,
  WeatherType,
  getCargoMax,
  getCargoUsed,
  getFleetSize,
  getTotalFirepower,
} from "./types/game";
import { readSave, writeSave, clearSave, startAutoSave, showSaveToast } from "./saveGame";

const INITIAL_STATE: GameState = {
  mode: "DOCKED",
  weather: "Clear",
  gold: 650,
  fame: 10,
  hp: 120,
  maxHp: 120,
  baseCargoMax: 24,
  baseFirepower: 18,
  sailorLevel: 1,
  escortsCount: 0,
  cargo: { wine: 0, spice: 0, silk: 0 },
  voyageLootGold: 0,
  voyageTreasures: 0,
  eventCooldown: 8.0,
  lastEventType: null,
  upgradeLevels: { cargo: 0, cannon: 0, sailor: 0 },
};

// 本機存檔：回到港口時的金幣、聲望、船隊、升級與貨艙（只在停泊港口時存檔）
const SAVE_KEY = "maritime-hegemony-save-v1";
let savingDisabled = false;
const savedState: GameState | null = (() => {
  const s = readSave<{ v: 1; state: GameState }>(SAVE_KEY);
  if (!s || s.v !== 1 || !s.state) return null;
  return { ...INITIAL_STATE, ...s.state, mode: "DOCKED", voyageLootGold: 0, voyageTreasures: 0, lastEventType: null };
})();
const START_STATE: GameState = savedState ?? INITIAL_STATE;

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NavalSceneController | null>(null);
  const soundRef = useRef<NavalSoundManager | null>(null);

  const [gameState, setGameState] = useState<GameState>(START_STATE);
  const gameStateRef = useRef<GameState>(START_STATE);

  const [cooldownSec, setCooldownSec] = useState<number>(8);
  const [timePhase, setTimePhase] = useState<TimePhase>("Day");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [tradeOpen, setTradeOpen] = useState<boolean>(false);
  const [upgradeOpen, setUpgradeOpen] = useState<boolean>(false);
  const [activeEvent, setActiveEvent] = useState<ActiveSeaEvent | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 1,
      text: "歡迎登艦，老船長！在港口採購貨物或擴編護衛艦隊，隨時點擊【揚帆出海】展開冒險！",
    },
  ]);

  const logIdRef = useRef<number>(2);

  const updateGameState = useCallback((updater: (prev: GameState) => GameState) => {
    setGameState((prev) => {
      const next = updater(prev);
      gameStateRef.current = next;
      return next;
    });
  }, []);

  const addLog = useCallback((text: string) => {
    const id = logIdRef.current++;
    setLogs((prev) => [...prev.slice(-3), { id, text }]);
    window.setTimeout(() => {
      setLogs((prev) => prev.filter((item) => item.id !== id));
    }, 7000);
  }, []);

  const ensureAudioUnlocked = useCallback(() => {
    soundRef.current?.unlock();
  }, []);

  const buildRandomSeaEvent = useCallback((): ActiveSeaEvent => {
    const state = gameStateRef.current;
    const types: SeaEventType[] = ["pirate", "treasure", "storm"];
    const candidates = types.filter((t) => t !== state.lastEventType);
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const fleet = getFleetSize(state);
    const firepower = getTotalFirepower(state);

    if (picked === "pirate") {
      sceneRef.current?.spawnPirateNearFleet();
      return {
        type: "pirate",
        title: "遭遇黑旗海盜船隊！",
        description: `瞭望台發現一艘掛著骷髏黑旗的海盜雙桅戰艦正逼近右舷！目前我方艦隊共 ${fleet} 艘戰艦、總火力 ${firepower}。老船長，請下達指令！`,
        choices: [
          {
            id: "broadside",
            label: "全艦隊舷砲齊射！",
            hint: "全體艦隊同時開火擊沉海盜船，奪取黃金寶箱（艦隊越龐大戰損越低、戰利品越豐厚）",
            isCombat: true,
          },
          {
            id: "evade",
            label: "滿帆轉舵全速規避",
            hint: "避免正面砲戰，嘗試利用風向擺脫海盜追擊",
            isCombat: false,
          },
        ],
      };
    }

    if (picked === "treasure") {
      return {
        type: "treasure",
        title: "發現神秘漂流瓶與沉船浮標",
        description:
          "水手從湛藍海面上撈起一只密封的蠟封漂流瓶，羊皮紙地圖標記著附近淺灘有一批沉沒商船的遺留金幣與香料箱！",
        choices: [
          {
            id: "salvage",
            label: "下錨派水手打撈寶藏",
            hint: "高機率獲得稀有寶箱與金幣，偶爾會遇到暗礁刮傷",
            isCombat: false,
          },
          {
            id: "chart",
            label: "繪製海圖標記，穩步前進",
            hint: "零風險提升老船長航海聲望與順風航行獎金",
            isCombat: false,
          },
        ],
      };
    }

    return {
      type: "storm",
      title: "前方海域突發海上暴風雨！",
      description:
        "烏雲迅速聚攏，巨浪拍打著船頭！老船長，護衛艦隊正等待旗艦的信號燈指示應對策略！",
      choices: [
        {
          id: "steady",
          label: "降半帆穩舵迎浪抗衡",
          hint: "穩健度過風暴，大幅減少耐久損失並贏得水手敬重",
          isCombat: false,
        },
        {
          id: "sprint",
          label: "乘狂風滿帆強行衝刺",
          hint: "風險較高，但若成功將順風搶先抵達高價商路獲得額外分紅",
          isCombat: false,
        },
      ],
    };
  }, []);

  const handleReturnToHarborComplete = useCallback(() => {
    const prev = gameStateRef.current;
    let tradeRevenue = 0;
    let soldCount = 0;
    const fleetBonusMul = 1 + prev.escortsCount * 0.14;

    for (const g of GOODS) {
      const qty = prev.cargo[g.id] || 0;
      if (qty > 0) {
        soldCount += qty;
        tradeRevenue += Math.round(qty * g.baseSell * fleetBonusMul);
      }
    }

    const voyageBase = 40 + prev.escortsCount * 35;
    const totalEarned = tradeRevenue + prev.voyageLootGold + voyageBase;

    updateGameState((st) => ({
      ...st,
      mode: "DOCKED",
      gold: st.gold + totalEarned,
      fame: st.fame + 4 + st.voyageTreasures * 3,
      cargo: { wine: 0, spice: 0, silk: 0 },
      voyageLootGold: 0,
      voyageTreasures: 0,
    }));

    sceneRef.current?.clearActivePirate();
    soundRef.current?.playCoins();
    addLog(`平安返航卸貨結算！售出 ${soldCount} 件貨物與戰利品，共獲得 +${totalEarned} G！`);
  }, [addLog, updateGameState]);

  // Mount Three.js scene & Web Audio manager once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const sound = new NavalSoundManager();
    soundRef.current = sound;

    const controller = new NavalSceneController(mountEl, {
      onSeaEventDue: () => {
        const ev = buildRandomSeaEvent();
        updateGameState((st) => ({
          ...st,
          mode: "EVENT_PAUSED",
          lastEventType: ev.type,
        }));
        setActiveEvent(ev);
      },
      onReturnToHarborComplete: handleReturnToHarborComplete,
      onCooldownUpdate: (sec) => setCooldownSec(sec),
      onTimePhaseChange: (phase) => setTimePhase(phase),
      onPlayCannonSound: (delay) => sound.playCannonFire(delay),
      onContextLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = controller;

    // 讀取存檔：重新編入護衛艦、天氣
    if (savedState) {
      if (savedState.escortsCount > 0) controller.syncEscortCount(savedState.escortsCount);
      controller.setWeather(savedState.weather);
      showSaveToast(`已讀取上次的進度（金幣 ${savedState.gold} G）`);
    }
    const stopAutoSave = startAutoSave(() => {
      const st = gameStateRef.current;
      if (savingDisabled || st.mode !== "DOCKED") return;
      writeSave(SAVE_KEY, { v: 1, state: st });
    });

    const unlockOnce = () => sound.unlock();
    window.addEventListener("pointerdown", unlockOnce, { once: true });
    window.addEventListener("keydown", unlockOnce, { once: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "h" || e.key === "H") {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      stopAutoSave();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
      window.removeEventListener("keydown", handleKeyDown);
      controller.dispose();
      sound.dispose();
      sceneRef.current = null;
      soundRef.current = null;
    };
  }, [buildRandomSeaEvent, handleReturnToHarborComplete, updateGameState]);

  const applyWeather = useCallback(
    (nextWeather: WeatherType, announce = true) => {
      updateGameState((prev) => ({ ...prev, weather: nextWeather }));
      sceneRef.current?.setWeather(nextWeather);
      soundRef.current?.setRainActive(nextWeather === "Rain");
      if (announce) {
        if (nextWeather === "Rain") {
          addLog("天色轉陰，海面降下細雨（艦隊航速略減至 82%）");
        } else if (nextWeather === "Fog") {
          addLog("海上起霧，能見度降低（艦隊航速略減至 88%）");
        } else {
          addLog("雲散日出，海域恢復晴朗順風！");
        }
      }
    },
    [addLog, updateGameState]
  );

  // Dynamic weather shifts periodically during voyages/port stays
  useEffect(() => {
    const WEATHER_POOL: WeatherType[] = ["Clear", "Clear", "Rain", "Fog"];
    const timer = window.setInterval(() => {
      if (gameStateRef.current.mode === "EVENT_PAUSED" || gameStateRef.current.mode === "COMBAT_ANIM") {
        return;
      }
      const current = gameStateRef.current.weather;
      const choices = WEATHER_POOL.filter((w) => w !== current);
      const picked = choices[Math.floor(Math.random() * choices.length)];
      applyWeather(picked, true);
    }, 32000);
    return () => window.clearInterval(timer);
  }, [applyWeather]);

  const handleCycleWeather = () => {
    ensureAudioUnlocked();
    const order: WeatherType[] = ["Clear", "Rain", "Fog"];
    const idx = order.indexOf(gameStateRef.current.weather);
    const next = order[(idx + 1) % order.length];
    applyWeather(next, true);
  };

  const handleCycleTimePhase = () => {
    ensureAudioUnlocked();
    sceneRef.current?.cycleTimePhase();
  };

  const handleToggleSound = () => {
    if (!soundRef.current) return;
    const enabled = soundRef.current.toggle();
    setSoundEnabled(enabled);
  };

  const handleBuyGood = (id: GoodId, amt: number) => {
    ensureAudioUnlocked();
    const g = GOODS.find((x) => x.id === id);
    if (!g) return;
    const st = gameStateRef.current;
    const cost = g.buy * amt;
    const weight = g.weight * amt;
    if (st.gold < cost || getCargoUsed(st) + weight > getCargoMax(st)) return;

    updateGameState((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      cargo: { ...prev.cargo, [id]: (prev.cargo[id] || 0) + amt },
    }));
    addLog(`碼頭裝載 ${g.name} x${amt}，準備出海貿易！`);
  };

  const handleRefundGood = (id: GoodId) => {
    ensureAudioUnlocked();
    const g = GOODS.find((x) => x.id === id);
    const st = gameStateRef.current;
    if (!g || (st.cargo[id] || 0) <= 0) return;

    updateGameState((prev) => ({
      ...prev,
      gold: prev.gold + g.buy,
      cargo: { ...prev.cargo, [id]: prev.cargo[id] - 1 },
    }));
  };

  const handleFillCargo = () => {
    ensureAudioUnlocked();
    const st = gameStateRef.current;
    let gold = st.gold;
    const cargo = { ...st.cargo };
    const maxCap = getCargoMax(st);
    let used = getCargoUsed(st);
    let boughtAny = false;

    for (let guard = 0; guard < 200; guard++) {
      let progress = false;
      for (const g of [GOODS[2], GOODS[1], GOODS[0]]) {
        if (gold >= g.buy && used + g.weight <= maxCap) {
          gold -= g.buy;
          cargo[g.id] = (cargo[g.id] || 0) + 1;
          used += g.weight;
          progress = true;
          boughtAny = true;
        }
      }
      if (!progress) break;
    }

    if (boughtAny) {
      updateGameState((prev) => ({ ...prev, gold, cargo }));
      soundRef.current?.playCoins();
      addLog(`水手快速將貨艙均衡裝滿（載重 ${used} / ${maxCap}）！`);
    } else {
      addLog("金幣不足或貨艙已滿！");
    }
  };

  const handleUpgrade = (key: UpgradeKey) => {
    ensureAudioUnlocked();
    const st = gameStateRef.current;
    const cargoCost = 180 + st.upgradeLevels.cargo * 110;
    const cannonCost = 200 + st.upgradeLevels.cannon * 120;
    const sailorCost = 170 + st.upgradeLevels.sailor * 100;
    const needRepair = st.hp < st.maxHp;
    const repairCost = Math.max(25, Math.round((st.maxHp - st.hp) * 0.9));

    if (key === "cargo" && st.gold >= cargoCost) {
      const nextCap = st.baseCargoMax + 14 + st.escortsCount * 14;
      updateGameState((prev) => ({
        ...prev,
        gold: prev.gold - cargoCost,
        baseCargoMax: prev.baseCargoMax + 14,
        upgradeLevels: { ...prev.upgradeLevels, cargo: prev.upgradeLevels.cargo + 1 },
      }));
      soundRef.current?.playCoins();
      addLog(`擴建貨艙完成！總載重上限提升至 ${nextCap}`);
    } else if (key === "cannon" && st.gold >= cannonCost) {
      const nextPower = st.baseFirepower + 12 + st.escortsCount * 14;
      updateGameState((prev) => ({
        ...prev,
        gold: prev.gold - cannonCost,
        baseFirepower: prev.baseFirepower + 12,
        upgradeLevels: { ...prev.upgradeLevels, cannon: prev.upgradeLevels.cannon + 1 },
      }));
      soundRef.current?.playCoins();
      addLog(`加農砲強化完成！艦隊總火力提升至 ${nextPower}`);
    } else if (key === "sailor" && st.gold >= sailorCost) {
      const nextMaxHp = st.maxHp + 25;
      updateGameState((prev) => ({
        ...prev,
        gold: prev.gold - sailorCost,
        sailorLevel: prev.sailorLevel + 1,
        maxHp: nextMaxHp,
        hp: nextMaxHp,
        upgradeLevels: { ...prev.upgradeLevels, sailor: prev.upgradeLevels.sailor + 1 },
      }));
      soundRef.current?.playCoins();
      addLog(`老練水手登艦！艦隊耐久上限提升至 ${nextMaxHp}`);
    } else if (key === "repair" && needRepair && st.gold >= repairCost) {
      updateGameState((prev) => ({
        ...prev,
        gold: prev.gold - repairCost,
        hp: prev.maxHp,
      }));
      soundRef.current?.playCoins();
      addLog("艦隊修繕完畢，耐久恢復全滿！");
    }
  };

  const handleRecruitEscort = () => {
    ensureAudioUnlocked();
    const st = gameStateRef.current;
    if (st.mode !== "DOCKED") return;
    if (st.escortsCount >= 3) {
      addLog("您的無敵艦隊已達最高編制（旗艦 + 3 艘護衛艦）！");
      return;
    }
    const cost = ESCORT_COSTS[st.escortsCount];
    if (st.gold < cost) {
      addLog(`金幣不足！招募第 ${st.escortsCount + 1} 艘護衛艦需要 ${cost} G`);
      return;
    }

    const nextCount = st.escortsCount + 1;
    sceneRef.current?.syncEscortCount(nextCount);
    updateGameState((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      escortsCount: nextCount,
      maxHp: prev.maxHp + 40,
      hp: Math.min(prev.maxHp + 40, prev.hp + 40),
      fame: prev.fame + 15,
    }));

    soundRef.current?.playSplashFanfare();
    addLog(
      `成功擴編「中型雙桅護衛艦」！艦隊規模 ${1 + nextCount}/4 艘（貨艙 +14、火力 +14、耐久 +40）`
    );
  };

  const handleSailOrReturn = () => {
    ensureAudioUnlocked();
    const st = gameStateRef.current;
    if (st.mode === "DOCKED") {
      setTradeOpen(false);
      setUpgradeOpen(false);
      updateGameState((prev) => ({
        ...prev,
        mode: "AT_SEA",
        voyageLootGold: 0,
        voyageTreasures: 0,
        eventCooldown: 8.0,
      }));
      setCooldownSec(8);
      sceneRef.current?.setMode("AT_SEA", true);
      soundRef.current?.playDepartureHorn();
      addLog(
        `號角響起！${getFleetSize(st)} 艘戰艦組成 V 字編隊駛離港灣，航向未知海域！`
      );
    } else if (st.mode === "AT_SEA") {
      sceneRef.current?.clearActivePirate();
      updateGameState((prev) => ({ ...prev, mode: "RETURNING" }));
      sceneRef.current?.setMode("RETURNING");
      addLog("全艦隊調轉船頭，滿載戰利品返航回港！");
    }
  };

  const handleSeaEventChoice = (choiceId: string) => {
    ensureAudioUnlocked();
    setActiveEvent(null);
    const st = gameStateRef.current;
    const fleet = getFleetSize(st);
    const firepower = getTotalFirepower(st);

    if (choiceId === "broadside") {
      const damage = Math.max(4, Math.round(22 - firepower * 0.28));
      const lootGold = 120 + fleet * 65 + Math.floor(Math.random() * 55);

      updateGameState((prev) => ({ ...prev, mode: "COMBAT_ANIM" }));
      sceneRef.current?.executeFleetBroadside(() => {
        updateGameState((prev) => ({
          ...prev,
          mode: "AT_SEA",
          hp: Math.max(10, prev.hp - damage),
          voyageLootGold: prev.voyageLootGold + lootGold,
          voyageTreasures: prev.voyageTreasures + 1,
          fame: prev.fame + 6 + fleet * 2,
        }));
        sceneRef.current?.setMode("AT_SEA");
        sceneRef.current?.resetEventCooldown(8.0);
        soundRef.current?.playCoins();
        addLog(`擊沉海盜船！奪得戰利品 ${lootGold} G 與海盜寶箱（船身微損 -${damage}）`);
      });
      return;
    }

    if (choiceId === "evade") {
      sceneRef.current?.clearActivePirate();
      const scrape = Math.random() < 0.35 ? 6 : 0;
      updateGameState((prev) => ({
        ...prev,
        mode: "AT_SEA",
        hp: Math.max(10, prev.hp - scrape),
        fame: prev.fame + 2,
      }));
      sceneRef.current?.setMode("AT_SEA");
      sceneRef.current?.resetEventCooldown(8.0);
      addLog(
        scrape > 0
          ? `全速甩開海盜，擦傷船尾（-${scrape} 耐久），安全脫險！`
          : "憑藉老練舵術甩開海盜船，無傷脫險！"
      );
      return;
    }

    if (choiceId === "salvage") {
      const bonus = 95 + fleet * 45 + Math.floor(Math.random() * 60);
      const hitReef = Math.random() < 0.25;
      updateGameState((prev) => ({
        ...prev,
        mode: "AT_SEA",
        voyageLootGold: prev.voyageLootGold + bonus,
        voyageTreasures: prev.voyageTreasures + 1,
        fame: prev.fame + 5,
        hp: hitReef ? Math.max(10, prev.hp - 7) : prev.hp,
      }));
      soundRef.current?.playCoins();
      sceneRef.current?.setMode("AT_SEA");
      sceneRef.current?.resetEventCooldown(8.0);
      addLog(
        hitReef
          ? `打撈出沉船金幣 ${bonus} G！但船底擦到暗礁（-7 耐久）`
          : `順利打撈出沉船寶箱！計入返航戰利品 +${bonus} G`
      );
      return;
    }

    if (choiceId === "chart") {
      const chartBonus = 50 + fleet * 15;
      updateGameState((prev) => ({
        ...prev,
        mode: "AT_SEA",
        voyageLootGold: prev.voyageLootGold + chartBonus,
        fame: prev.fame + 8,
      }));
      sceneRef.current?.setMode("AT_SEA");
      sceneRef.current?.resetEventCooldown(8.0);
      addLog(`將沉船暗礁繪入海圖賣給公會（+${chartBonus} G，聲望 +8）`);
      return;
    }

    if (choiceId === "steady") {
      const dmg = Math.max(2, 10 - st.sailorLevel * 2);
      updateGameState((prev) => ({
        ...prev,
        mode: "AT_SEA",
        hp: Math.max(10, prev.hp - dmg),
        fame: prev.fame + 7,
      }));
      applyWeather("Rain", false);
      sceneRef.current?.setMode("AT_SEA");
      sceneRef.current?.resetEventCooldown(8.0);
      addLog(`艦隊整齊穩舵穿越風暴（-${dmg} 耐久），老船長聲望 +7！`);
      return;
    }

    if (choiceId === "sprint") {
      applyWeather("Rain", false);
      if (Math.random() < 0.65 + st.sailorLevel * 0.05) {
        const windGold = 110 + fleet * 40;
        updateGameState((prev) => ({
          ...prev,
          mode: "AT_SEA",
          voyageLootGold: prev.voyageLootGold + windGold,
          fame: prev.fame + 9,
        }));
        soundRef.current?.playCoins();
        addLog(`乘風破浪成功搶佔商機！獲得貿易獎勵 +${windGold} G`);
      } else {
        updateGameState((prev) => ({
          ...prev,
          mode: "AT_SEA",
          hp: Math.max(10, prev.hp - 16),
        }));
        addLog("狂風撕裂部分纜繩（-16 耐久），所幸全艦隊平安脫困！");
      }
      sceneRef.current?.setMode("AT_SEA");
      sceneRef.current?.resetEventCooldown(8.0);
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1b2e]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1b2e]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-[#cfa13a] bg-[#132c47] p-6 text-[#f6ebd4]">
            <h2 className="mb-2 text-lg font-bold text-[#f4d36a]">3D 海洋繪圖引擎暫停</h2>
            <p className="text-sm text-[#d7e3f0]">
              瀏覽器暫時釋放了 WebGL 繪圖資源，正在等待恢復顯示。
            </p>
          </div>
        </div>
      )}

      <NavalHUD
        gameState={gameState}
        timePhase={timePhase}
        cooldownSec={cooldownSec}
        soundEnabled={soundEnabled}
        dockCollapsed={dockCollapsed}
        logs={logs}
        onToggleSound={handleToggleSound}
        onToggleDock={() => setDockCollapsed((c) => !c)}
        onResetCamera={() => sceneRef.current?.resetCameraView()}
        onNewGame={() => {
          if (!window.confirm("確定要重新開始嗎？金幣、船隊與升級都會清除。")) return;
          savingDisabled = true;
          clearSave(SAVE_KEY);
          window.location.reload();
        }}
        onCycleWeather={handleCycleWeather}
        onCycleTimePhase={handleCycleTimePhase}
        onOpenTrade={() => {
          ensureAudioUnlocked();
          if (gameState.mode === "DOCKED") setTradeOpen(true);
        }}
        onOpenUpgrade={() => {
          ensureAudioUnlocked();
          if (gameState.mode === "DOCKED") setUpgradeOpen(true);
        }}
        onRecruitEscort={handleRecruitEscort}
        onSailOrReturn={handleSailOrReturn}
      />

      <TradeModal
        open={tradeOpen}
        gameState={gameState}
        onClose={() => setTradeOpen(false)}
        onBuy={handleBuyGood}
        onRefund={handleRefundGood}
        onFillCargo={handleFillCargo}
      />

      <UpgradeModal
        open={upgradeOpen}
        gameState={gameState}
        onClose={() => setUpgradeOpen(false)}
        onUpgrade={handleUpgrade}
      />

      <SeaEventModal event={activeEvent} onSelectChoice={handleSeaEventChoice} />
    </div>
  );
}
