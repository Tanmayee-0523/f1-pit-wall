import type { SeasonRaces, Driver } from "@/types/f1";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`API ${path} → ${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchRaces(season: number): Promise<SeasonRaces> {
  return apiFetch<SeasonRaces>(`/api/races?season=${season}`);
}

export async function fetchDrivers(
  season: number,
  round: number
): Promise<{ drivers: Driver[] }> {
  return apiFetch<{ drivers: Driver[] }>(`/api/drivers/${season}/${round}`);
}
