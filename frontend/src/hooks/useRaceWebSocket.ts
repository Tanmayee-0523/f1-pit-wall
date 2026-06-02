"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type {
  RaceBroadcast,
  ReadyMessage,
  ConnectionStatus,
  TireStint,
  TireCompound,
  DriverMeta,
} from "@/components/race/types/race";

const WS_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/^http/, "ws") ?? "ws://localhost:8000";

const RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT = 5;

interface UseRaceWebSocketOptions {
  sessionId: string;
  season: number;
  round: number;
  playerDriver: string;
  difficulty: string;
  rivalTeams: string[];
}

interface UseRaceWebSocketReturn {
  broadcast: RaceBroadcast | null;
  readyInfo: ReadyMessage | null;
  tireHistory: TireStint[];
  status: ConnectionStatus;
  pause: () => void;
  resume: () => void;
  requestPit: (compound: TireCompound) => void;
  pitPending: boolean;   // true = pit queued, waiting for next lap_update to confirm
  pitComplete: boolean;  // brief true (2 s) after pit is confirmed by backend
}

export function useRaceWebSocket({
  sessionId,
  season,
  round,
  playerDriver,
  difficulty,
  rivalTeams,
}: UseRaceWebSocketOptions): UseRaceWebSocketReturn {
  const [broadcast, setBroadcast] = useState<RaceBroadcast | null>(null);
  const [readyInfo, setReadyInfo] = useState<ReadyMessage | null>(null);
  const [tireHistory, setTireHistory] = useState<TireStint[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [pitPending, setPitPending] = useState(false);
  const [pitComplete, setPitComplete] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectCount = useRef(0);
  const prevTireAge = useRef<number>(0);
  const prevPitStops = useRef<number>(0);
  const pitCompleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raceCompleteRef = useRef(false); // prevents reconnect after race ends
  // Keep latest values accessible inside stable callbacks
  const optionsRef = useRef({ season, round, playerDriver, difficulty, rivalTeams });
  optionsRef.current = { season, round, playerDriver, difficulty, rivalTeams };

  const sendCommand = useCallback((type: string, extra?: Record<string, unknown>) => {
    wsRef.current?.send(JSON.stringify({ type, ...extra }));
  }, []);

  const pause = useCallback(() => {
    sendCommand("pause");
    setStatus("paused");
  }, [sendCommand]);

  const resume = useCallback(() => {
    sendCommand("resume");
    setStatus("connected");
  }, [sendCommand]);

  const requestPit = useCallback((compound: TireCompound) => {
    sendCommand("pit", { compound });
    setPitPending(true);
  }, [sendCommand]);

  useEffect(() => {
    let cancelled = false;

    function connect() {
      if (cancelled) return;
      const url = `${WS_BASE}/ws/race/${sessionId}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      setStatus("connecting");

      ws.onopen = () => {
        const { season, round, playerDriver, difficulty, rivalTeams } = optionsRef.current;
        ws.send(
          JSON.stringify({
            type: "init",
            season,
            round,
            player_driver: playerDriver,
            difficulty,
            rival_teams: rivalTeams,
          })
        );
      };

      ws.onmessage = (evt: MessageEvent<string>) => {
        const msg = JSON.parse(evt.data) as Record<string, unknown>;

        if (msg.type === "loading") {
          setStatus("loading");
          return;
        }

        if (msg.type === "ready") {
          reconnectCount.current = 0;
          raceCompleteRef.current = false;
          prevTireAge.current = 0;    // reset so first lap doesn't look like a pit
          prevPitStops.current = 0;
          setPitPending(false);
          setPitComplete(false);
          setStatus("connected");
          // Normalise snake_case from Python → camelCase
          const ready: ReadyMessage = {
            type: "ready",
            totalLaps: msg.total_laps as number,
            circuit: msg.circuit as string,
            playerDriverCode: msg.player_driver_code as string,
            driverMetadata: (msg.driver_metadata as DriverMeta[]) ?? [],
          };
          setReadyInfo(ready);
          return;
        }

        if (msg.type === "lap_update") {
          // Normalise broadcast keys
          const raw = msg as Record<string, unknown>;
          const drivers = (raw.drivers as Record<string, unknown>[]).map(
            (d) => ({
              code: d.code as string,
              name: d.name as string,
              team: d.team as string,
              teamColor: d.team_color as string,
              position: d.position as number,
              gapToLeader: d.gap_to_leader as number,
              gapAhead: d.gap_ahead as number | null,
              gapBehind: d.gap_behind as number | null,
              tireCompound: d.tire_compound as RaceBroadcast["drivers"][0]["tireCompound"],
              tireAge: d.tire_age as number,
              tireHealth: d.tire_health as number,
              lastLapTime: d.last_lap_time as number,
              pitStops: d.pit_stops as number,
              isPitting: d.is_pitting as boolean,
              isPlayer: d.is_player as boolean,
            })
          );

          const b: RaceBroadcast = {
            type: "lap_update",
            lap: raw.lap as number,
            totalLaps: raw.total_laps as number,
            sessionId: raw.session_id as string,
            drivers,
            safetyCar: raw.safety_car as boolean,
            scLapsRemaining: (raw.sc_laps_remaining as number) ?? 0,
            safetyCarProbability: raw.safety_car_probability as number,
            weather: raw.weather as string,
            rainLapsRemaining: (raw.rain_laps_remaining as number) ?? 0,
            trackTemp: (raw.track_temp as number) ?? 35.0,
            playerDriverCode: raw.player_driver_code as string,
          };
          setBroadcast(b);

          // ── Pit completion detection ─────────────────────────────────
          const player = drivers.find((d) => d.isPlayer);
          if (player) {
            const { tireCompound, tireAge, tireHealth, pitStops } = player;
            const lap = b.lap;

            // Detect when the queued pit was executed (pitStops increased)
            if (pitStops > prevPitStops.current) {
              setPitPending(false);
              setPitComplete(true);
              // Clear any previous timer
              if (pitCompleteTimerRef.current) clearTimeout(pitCompleteTimerRef.current);
              pitCompleteTimerRef.current = setTimeout(() => setPitComplete(false), 2000);
            }
            prevPitStops.current = pitStops;

            // ── Tire history accumulation ───────────────────────────────
            setTireHistory((prev) => {
              const last = prev[prev.length - 1];
              const isNewStint =
                !last ||
                last.compound !== tireCompound ||
                tireAge < prevTireAge.current; // age reset = pit
              prevTireAge.current = tireAge;

              if (isNewStint) {
                return [
                  ...prev,
                  { compound: tireCompound, startLap: lap, data: [{ lap, health: tireHealth }] },
                ];
              }
              return prev.map((s, i) =>
                i === prev.length - 1
                  ? { ...s, data: [...s.data, { lap, health: tireHealth }] }
                  : s
              );
            });
          }
          return;
        }

        if (msg.type === "race_complete") {
          raceCompleteRef.current = true;
          setPitPending(false);
          setStatus("disconnected");
          return;
        }

        if (msg.type === "error") {
          setStatus("error");
          return;
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        // Race finished normally — no reconnect
        if (raceCompleteRef.current) return;
        // Retry up to MAX_RECONNECT; show LoadingScreen while retrying
        if (reconnectCount.current < MAX_RECONNECT) {
          reconnectCount.current += 1;
          setStatus("connecting");
          setTimeout(connect, RECONNECT_DELAY_MS);
        } else {
          // Exhausted retries → show ErrorScreen
          setStatus("error");
        }
      };

      // onerror always precedes onclose — let onclose own the state transition
      ws.onerror = () => { /* intentionally empty */ };
    }

    if (!playerDriver) return; // wait until config is loaded from sessionStorage

    connect();

    return () => {
      cancelled = true;
      wsRef.current?.close();
      if (pitCompleteTimerRef.current) clearTimeout(pitCompleteTimerRef.current);
    };
  }, [sessionId, playerDriver]); // reconnect if sessionId or playerDriver changes

  return {
    broadcast,
    readyInfo,
    tireHistory,
    status,
    pause,
    resume,
    requestPit,
    pitPending,
    pitComplete,
  };
}
