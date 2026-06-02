"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";

import { useRaceWebSocket } from "@/hooks/useRaceWebSocket";
import RaceInfoBar from "@/components/race/RaceInfoBar";
import TimingTower from "@/components/race/TimingTower";
import DriverCommandCenter from "@/components/race/DriverCommandCenter";
import PitWindowIndicator from "@/components/race/PitWindowIndicator";
import PitDecisionPanel from "@/components/race/PitDecisionPanel";
import TireDegradationChart from "@/components/race/TireDegradationChart";
import CompoundSelector from "@/components/race/CompoundSelector";
import CriticalTireAlert from "@/components/race/CriticalTireAlert";
import LiveLapTiming from "@/components/race/LiveLapTiming";
import WeatherTransitionAlert, { type WeatherTransition } from "@/components/race/WeatherTransitionAlert";
import type { SetupConfig } from "@/types/f1";
import type { TireCompound } from "@/components/race/types/race";

// ── config reader ──────────────────────────────────────────────────────────

function useSetupConfig(): SetupConfig | null {
  const [config, setConfig] = useState<SetupConfig | null>(null);
  useEffect(() => {
    const raw = sessionStorage.getItem("f1pw_config");
    if (raw) setConfig(JSON.parse(raw) as SetupConfig);
  }, []);
  return config;
}

// ── loading screen ─────────────────────────────────────────────────────────

function LoadingScreen({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-6">
      <div className="h-1 bg-f1-red w-full fixed top-0 left-0" />
      <Loader2 size={32} className="text-f1-red animate-spin" />
      <div className="text-center">
        <p className="font-mono font-black text-xl uppercase tracking-wider text-white mb-2">
          F1 Pit Wall
        </p>
        <p className="font-mono text-sm text-white/40">{message}</p>
      </div>
    </div>
  );
}

// ── error screen ───────────────────────────────────────────────────────────

function ErrorScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-6">
      <div className="h-1 bg-f1-red w-full fixed top-0 left-0" />
      <div className="glass rounded-2xl p-8 max-w-sm text-center">
        <p className="font-mono text-f1-red font-bold text-lg mb-2">Connection Lost</p>
        <p className="font-mono text-white/40 text-sm mb-6">
          Could not connect to the race engine. Make sure the backend is running.
        </p>
        <button
          onClick={onBack}
          className="font-mono text-sm text-white/60 hover:text-white border border-white/10 hover:border-white/30 px-4 py-2 rounded-lg transition-colors"
        >
          ← Back to Setup
        </button>
      </div>
    </div>
  );
}

// ── main ───────────────────────────────────────────────────────────────────

export default function GamePage() {
  const router = useRouter();
  const config = useSetupConfig();
  const sessionId = useMemo(() => crypto.randomUUID(), []);

  const {
    broadcast,
    readyInfo,
    tireHistory,
    status,
    pause,
    resume,
    requestPit,
    pitPending,
    pitComplete,
  } = useRaceWebSocket({
    sessionId,
    season:       config?.season ?? 2023,
    round:        config?.race?.round ?? 1,
    playerDriver: config?.driver?.abbreviation ?? "",
    difficulty:   config?.difficulty ?? "medium",
    rivalTeams:   config?.rivalTeams ?? ["Red Bull Racing", "Mercedes", "Ferrari"],
  });

  // ── Pit decision state ─────────────────────────────────────────────────
  const [selectorOpen, setSelectorOpen]         = useState(false);
  const [pendingCompound, setPendingCompound]   = useState<TireCompound | null>(null);
  const [suppressedUntilLap, setSuppressedUntilLap] = useState(0);

  // ── Weather transition alert ───────────────────────────────────────────
  const [weatherAlert, setWeatherAlert] = useState<WeatherTransition>(null);
  const prevWeatherRef = useRef<string>("DRY");

  useEffect(() => {
    const current = broadcast?.weather ?? "DRY";
    const prev    = prevWeatherRef.current;

    if (current !== prev) {
      // DRY → DAMP or DRY → WET (sudden): show damp/wet alert
      if (current === "DAMP") setWeatherAlert("damp");
      // DAMP → WET or DRY → WET: upgrade to wet alert
      if (current === "WET")  setWeatherAlert("wet");
      // Clearing (WET/DAMP → DRY): dismiss any open alert
      if (current === "DRY")  setWeatherAlert(null);

      prevWeatherRef.current = current;
    }
  }, [broadcast?.weather]);

  // Dismiss WET alert automatically once the player has pitted
  useEffect(() => {
    if (pitComplete && weatherAlert === "wet") setWeatherAlert(null);
  }, [pitComplete, weatherAlert]);

  // Clear pending compound once both pitPending and pitComplete are false
  useEffect(() => {
    if (!pitPending && !pitComplete) {
      setPendingCompound(null);
    }
  }, [pitPending, pitComplete]);

  const handleBoxClick = useCallback(() => setSelectorOpen(true), []);

  const handleCompoundSelect = useCallback(
    (compound: TireCompound) => {
      requestPit(compound);
      setPendingCompound(compound);
      setSelectorOpen(false);
    },
    [requestPit]
  );

  const handleCancel = useCallback(() => setSelectorOpen(false), []);

  const handleStayOut = useCallback(() => {
    setSuppressedUntilLap((broadcast?.lap ?? 0) + 3);
  }, [broadcast?.lap]);

  // ── Guard: wait for config ─────────────────────────────────────────────
  if (!config) return <LoadingScreen message="Loading race configuration…" />;

  if (status === "connecting" || status === "loading") {
    return (
      <LoadingScreen
        message={
          status === "loading"
            ? "Fetching race data from FastF1…"
            : "Connecting to race engine…"
        }
      />
    );
  }

  if (status === "error") return <ErrorScreen onBack={() => router.push("/")} />;

  const playerDriver   = broadcast?.drivers.find((d) => d.isPlayer) ?? null;
  const lapsRemaining  = broadcast ? broadcast.totalLaps - broadcast.lap : 0;
  const circuit        = readyInfo?.circuit ?? config.race.location ?? "—";
  const safetyCar      = broadcast?.safetyCar ?? false;
  const raceComplete   = status === "disconnected";
  const weather        = broadcast?.weather ?? "DRY";
  const trackTemp      = broadcast?.trackTemp ?? 35.0;

  return (
    <div className="h-screen bg-[#0a0a0a] bg-dot-grid flex flex-col overflow-hidden">
      {/* ── Top bar ───────────────────────────────────────────────── */}
      <RaceInfoBar
        broadcast={broadcast}
        circuit={circuit}
        status={status}
        onPause={pause}
        onResume={resume}
      />

      {/* ── Main content ──────────────────────────────────────────── */}
      <div className="flex-1 grid grid-cols-[272px_1fr] overflow-hidden">

        {/* LEFT: Timing Tower */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="border-r border-white/[0.06] overflow-hidden flex flex-col"
        >
          <TimingTower drivers={broadcast?.drivers ?? []} pitPending={pitPending} />
        </motion.div>

        {/* RIGHT: Driver info + strategy + charts */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="overflow-y-auto flex flex-col gap-4 p-4"
        >
          <DriverCommandCenter
            driver={playerDriver}
            onBoxClick={handleBoxClick}
            pitPending={pitPending}
            safetyCar={safetyCar}
            raceComplete={raceComplete}
          />
          <LiveLapTiming
            driver={playerDriver}
            currentLap={broadcast?.lap ?? 0}
            totalLaps={readyInfo?.totalLaps ?? broadcast?.totalLaps ?? 57}
            pitPending={pitPending}
          />
          <PitWindowIndicator driver={playerDriver} lapsRemaining={lapsRemaining} />
          <PitDecisionPanel
            driver={playerDriver}
            lapsRemaining={lapsRemaining}
            safetyCar={safetyCar}
            pitPending={pitPending}
            pitComplete={pitComplete}
            pendingCompound={pendingCompound}
          />
          <TireDegradationChart
            stints={tireHistory}
            currentLap={broadcast?.lap ?? 0}
            totalLaps={readyInfo?.totalLaps ?? 57}
          />
        </motion.div>
      </div>

      {/* ── Portals (rendered above all layout layers) ────────────── */}
      <CompoundSelector
        open={selectorOpen}
        weather={weather}
        currentCompound={playerDriver?.tireCompound ?? null}
        onSelect={handleCompoundSelect}
        onCancel={handleCancel}
      />
      <CriticalTireAlert
        driver={playerDriver}
        currentLap={broadcast?.lap ?? 0}
        suppressedUntilLap={suppressedUntilLap}
        onBox={handleBoxClick}
        onStayOut={handleStayOut}
      />
      <WeatherTransitionAlert
        transition={weatherAlert}
        onDismiss={() => setWeatherAlert(null)}
        onBox={() => { setWeatherAlert(null); handleBoxClick(); }}
      />
    </div>
  );
}
