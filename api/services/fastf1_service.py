"""
Thin wrapper around FastF1 that normalises data into plain dicts/lists
suitable for JSON serialisation.  All FastF1 calls are synchronous;
wrap in asyncio.to_thread() when called from async FastAPI handlers.
"""
from __future__ import annotations

import os
import fastf1
import pandas as pd
from typing import Any

CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "cache")
os.makedirs(CACHE_DIR, exist_ok=True)
fastf1.Cache.enable_cache(CACHE_DIR)


# ── helpers ──────────────────────────────────────────────────────────────────

def _safe_float(val) -> float | None:
    try:
        f = float(val)
        return None if pd.isna(f) else round(f, 4)
    except (TypeError, ValueError):
        return None


def _td_to_seconds(td) -> float | None:
    """Convert pandas Timedelta → float seconds."""
    try:
        return round(td.total_seconds(), 4)
    except Exception:
        return None


# ── public API ────────────────────────────────────────────────────────────────

def get_season_schedule(season: int) -> list[dict]:
    """Return a list of race events for the given season."""
    schedule = fastf1.get_event_schedule(season, include_testing=False)
    races = []
    for _, row in schedule.iterrows():
        races.append(
            {
                "round": int(row["RoundNumber"]),
                "name": row["EventName"],
                "country": row["Country"],
                "location": row["Location"],
                "date": str(row["EventDate"])[:10],
                "format": row.get("EventFormat", "conventional"),
            }
        )
    return races


def get_race_data(season: int, round_number: int) -> dict[str, Any]:
    """
    Load race session and return:
      - event metadata
      - lap data for all drivers
      - pit stop summary
      - starting grid
    """
    session = fastf1.get_session(season, round_number, "R")
    session.load(laps=True, telemetry=False, weather=False, messages=False)

    laps: pd.DataFrame = session.laps

    # ── per-driver lap summary ───────────────────────────────────────────────
    drivers_data: dict[str, Any] = {}
    for drv in session.drivers:
        drv_laps = laps.pick_drivers([drv])
        if drv_laps.empty:
            continue

        info = session.get_driver(drv)
        lap_list = []
        for _, lap in drv_laps.iterrows():
            lap_list.append(
                {
                    "lap_number": int(lap["LapNumber"]) if not pd.isna(lap["LapNumber"]) else None,
                    "lap_time": _td_to_seconds(lap["LapTime"]),
                    "sector1": _td_to_seconds(lap["Sector1Time"]),
                    "sector2": _td_to_seconds(lap["Sector2Time"]),
                    "sector3": _td_to_seconds(lap["Sector3Time"]),
                    "compound": str(lap["Compound"]) if lap["Compound"] else None,
                    "tyre_life": int(lap["TyreLife"]) if not pd.isna(lap["TyreLife"]) else None,
                    "pit_in_time": _td_to_seconds(lap.get("PitInTime")),
                    "pit_out_time": _td_to_seconds(lap.get("PitOutTime")),
                    "is_personal_best": bool(lap.get("IsPersonalBest", False)),
                    "position": int(lap["Position"]) if not pd.isna(lap.get("Position", float("nan"))) else None,
                }
            )

        drivers_data[drv] = {
            "driver_number": str(drv),
            "abbreviation": info.get("Abbreviation", drv),
            "full_name": info.get("FullName", ""),
            "team": info.get("TeamName", ""),
            "laps": lap_list,
        }

    return {
        "season": season,
        "round": round_number,
        "event_name": session.event["EventName"],
        "circuit": session.event["Location"],
        "country": session.event["Country"],
        "total_laps": int(laps["LapNumber"].max()) if not laps.empty else 0,
        "drivers": drivers_data,
    }


def get_driver_telemetry(
    season: int, round_number: int, driver: str, lap_number: int | None = None
) -> dict[str, Any]:
    """
    Return car telemetry for a driver.
    If lap_number is given, returns that specific lap; otherwise returns the
    driver's fastest lap.
    """
    session = fastf1.get_session(season, round_number, "R")
    session.load(laps=True, telemetry=True, weather=False, messages=False)

    drv_laps = session.laps.pick_drivers([driver])
    if drv_laps.empty:
        raise ValueError(f"No data for driver {driver} in {season} round {round_number}")

    if lap_number is not None:
        lap = drv_laps[drv_laps["LapNumber"] == lap_number]
        if lap.empty:
            raise ValueError(f"Lap {lap_number} not found for {driver}")
        lap = lap.iloc[0]
    else:
        lap = drv_laps.pick_fastest()

    tel = lap.get_car_data().add_distance()

    samples = []
    for _, row in tel.iterrows():
        samples.append(
            {
                "distance": _safe_float(row.get("Distance")),
                "speed": _safe_float(row.get("Speed")),
                "throttle": _safe_float(row.get("Throttle")),
                "brake": bool(row.get("Brake", False)),
                "gear": int(row["nGear"]) if not pd.isna(row.get("nGear", float("nan"))) else None,
                "rpm": _safe_float(row.get("RPM")),
                "drs": int(row["DRS"]) if not pd.isna(row.get("DRS", float("nan"))) else None,
            }
        )

    info = session.get_driver(driver)
    return {
        "driver": driver,
        "abbreviation": info.get("Abbreviation", driver),
        "lap_number": int(lap["LapNumber"]),
        "lap_time": _td_to_seconds(lap["LapTime"]),
        "compound": str(lap["Compound"]),
        "samples": samples,
    }
