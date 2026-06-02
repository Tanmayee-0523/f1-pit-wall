import asyncio
import fastf1
import os
from fastapi import APIRouter, HTTPException, Query
from services.fastf1_service import get_season_schedule, get_race_data

CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "cache")

router = APIRouter()


@router.get("/races")
async def list_races(season: int = Query(..., ge=2018, le=2025)):
    """Return all race events for a given season."""
    try:
        races = await asyncio.to_thread(get_season_schedule, season)
        return {"season": season, "races": races}
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"FastF1 data unavailable for season {season}: {str(e)}",
        )


@router.get("/race/{season}/{round}")
async def get_race(season: int, round: int):
    """
    Return full race data for a specific round including lap times,
    tire compounds, and pit stop data for all drivers.
    """
    try:
        data = await asyncio.to_thread(get_race_data, season, round)
        return data
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"FastF1 data unavailable for {season} round {round}: {str(e)}",
        )


# ── Team colour palette (approximate hex per constructor) ─────────────────
_TEAM_COLORS: dict[str, str] = {
    "Red Bull Racing": "#3671C6",
    "Ferrari": "#E8002D",
    "Mercedes": "#27F4D2",
    "McLaren": "#FF8000",
    "Aston Martin": "#358C75",
    "Alpine": "#0093CC",
    "Williams": "#64C4FF",
    "RB": "#6692FF",
    "Kick Sauber": "#52E252",
    "Haas F1 Team": "#B6BABD",
    # fallback for older seasons
    "AlphaTauri": "#5E8FAA",
    "Alfa Romeo": "#C92D4B",
    "Racing Point": "#F596C8",
    "Renault": "#FFF500",
    "Toro Rosso": "#469BFF",
    "Force India": "#F596C8",
    "Sauber": "#9B0000",
}


def _get_drivers(season: int, round_number: int) -> list[dict]:
    session = fastf1.get_session(season, round_number, "R")
    session.load(laps=False, telemetry=False, weather=False, messages=False)
    drivers = []
    for drv_num in session.drivers:
        info = session.get_driver(drv_num)
        team = info.get("TeamName", "")
        drivers.append({
            "driver_number": str(drv_num),
            "abbreviation": info.get("Abbreviation", drv_num),
            "full_name": info.get("FullName", ""),
            "team": team,
            "team_color": _TEAM_COLORS.get(team, "#888888"),
        })
    return sorted(drivers, key=lambda d: d["full_name"])


@router.get("/drivers/{season}/{round}")
async def get_race_drivers(season: int, round: int):
    """
    Return the list of drivers who participated in a specific race.
    Loads only session metadata — no lap or telemetry data downloaded.
    """
    try:
        drivers = await asyncio.to_thread(_get_drivers, season, round)
        return {"season": season, "round": round, "drivers": drivers}
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Driver data unavailable for {season} round {round}: {str(e)}",
        )
