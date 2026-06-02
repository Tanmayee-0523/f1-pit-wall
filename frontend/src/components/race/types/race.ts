export type TireCompound = "SOFT" | "MEDIUM" | "HARD" | "INTERMEDIATE" | "WET";
export type ConnectionStatus = "connecting" | "loading" | "connected" | "paused" | "disconnected" | "error";

export interface DriverRaceState {
  code: string;
  name: string;
  team: string;
  teamColor: string;
  position: number;
  gapToLeader: number;
  gapAhead: number | null;
  gapBehind: number | null;
  tireCompound: TireCompound;
  tireAge: number;
  tireHealth: number; // 0–1
  lastLapTime: number; // seconds
  pitStops: number;
  isPitting: boolean;
  isPlayer: boolean;
}

export interface DriverMeta {
  abbreviation: string;
  full_name: string;
  team: string;
  team_color: string;
  driver_number: string;
}

export interface RaceBroadcast {
  type: "lap_update";
  lap: number;
  totalLaps: number;
  sessionId: string;
  drivers: DriverRaceState[];
  safetyCar: boolean;
  scLapsRemaining: number;
  safetyCarProbability: number;
  weather: string;           // "DRY" | "DAMP" | "WET"
  rainLapsRemaining: number; // laps of rain still to run
  trackTemp: number;         // °C — from real FastF1 weather data
  playerDriverCode: string;
}

export interface ReadyMessage {
  type: "ready";
  totalLaps: number;
  circuit: string;
  playerDriverCode: string;
  driverMetadata: DriverMeta[];
}

export interface TireStint {
  compound: TireCompound;
  startLap: number;
  data: Array<{ lap: number; health: number }>;
}
