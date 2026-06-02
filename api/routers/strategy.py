"""
Strategy router — placeholder for LangChain + Claude AI rival strategist.
Phase 2 will add the AI agent here; for now exposes a rule-based
strategy advisor that the frontend can call.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from models.tire_model import TireCompound, TireState, COMPOUND_CLIFF_LAP
from models.race_state import DriverState

router = APIRouter()


class StrategyAdviceRequest(BaseModel):
    driver_code: str
    current_lap: int
    total_laps: int
    current_tire: TireState
    gap_ahead: float | None = Field(default=None, description="Gap to car ahead (s)")
    gap_behind: float | None = Field(default=None, description="Gap to car behind (s)")
    pit_count: int = 0


class StrategyAdvice(BaseModel):
    recommendation: str
    should_pit: bool
    suggested_compound: TireCompound | None = None
    urgency: str = Field(description="low | medium | high | critical")
    reasoning: str


@router.post("/strategy/advice", response_model=StrategyAdvice)
async def get_strategy_advice(req: StrategyAdviceRequest):
    """
    Rule-based strategy advisor.  Returns a pit recommendation based on
    tire state, gap data, and race position.  The AI rival will override
    this in Phase 2.
    """
    try:
        tire = req.current_tire
        laps_remaining = req.total_laps - req.current_lap
        past_cliff = tire.is_past_cliff()
        cliff_lap = COMPOUND_CLIFF_LAP[tire.compound]
        laps_until_cliff = max(0, cliff_lap - tire.age)

        # Determine urgency and recommendation
        if past_cliff and tire.age > cliff_lap + 5:
            urgency = "critical"
            should_pit = True
            reasoning = (
                f"{tire.compound} tires are {tire.age - cliff_lap} laps past cliff. "
                "Heavy degradation — box now."
            )
        elif past_cliff:
            urgency = "high"
            should_pit = True
            reasoning = (
                f"{tire.compound} tires just hit the cliff at lap {cliff_lap}. "
                "Recommend pitting within 2 laps."
            )
        elif laps_until_cliff <= 3 and laps_remaining > 10:
            urgency = "medium"
            should_pit = True
            reasoning = (
                f"{tire.compound} tires will hit degradation cliff in {laps_until_cliff} laps. "
                "Strategic window to pit now."
            )
        elif laps_remaining <= 5:
            urgency = "low"
            should_pit = False
            reasoning = "Too close to the end to pit — push to the flag."
        else:
            urgency = "low"
            should_pit = False
            reasoning = f"Tires healthy — {laps_until_cliff} laps until cliff. Stay out."

        # Suggest compound if pitting
        suggested = None
        if should_pit:
            if laps_remaining > 25:
                suggested = TireCompound.MEDIUM
            elif laps_remaining > 12:
                suggested = TireCompound.HARD if req.pit_count == 0 else TireCompound.MEDIUM
            else:
                suggested = TireCompound.SOFT

        return StrategyAdvice(
            recommendation="PIT" if should_pit else "STAY OUT",
            should_pit=should_pit,
            suggested_compound=suggested,
            urgency=urgency,
            reasoning=reasoning,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
