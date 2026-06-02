import asyncio
from fastapi import APIRouter, HTTPException, Query
from services.fastf1_service import get_driver_telemetry

router = APIRouter()


@router.get("/telemetry/{season}/{round}/{driver}")
async def driver_telemetry(
    season: int,
    round: int,
    driver: str,
    lap: int | None = Query(default=None, description="Specific lap number; omit for fastest lap"),
):
    """
    Return car telemetry (speed, throttle, brake, gear, DRS) for a driver.
    Defaults to the driver's fastest lap if `lap` is not specified.
    """
    driver = driver.upper()
    try:
        data = await asyncio.to_thread(
            get_driver_telemetry, season, round, driver, lap
        )
        return data
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Telemetry unavailable for {driver} {season} R{round}: {str(e)}",
        )
