from pydantic import BaseModel, Field


class GapState(BaseModel):
    """Gap between two cars on track (seconds)."""

    ahead_driver: str
    behind_driver: str
    gap_seconds: float = Field(ge=0.0, description="Time gap in seconds")

    def update(self, pace_delta: float) -> "GapState":
        """
        pace_delta: lap_time_behind - lap_time_ahead (positive means behind is slower).
        Each lap the gap changes by pace_delta.
        """
        new_gap = max(0.0, self.gap_seconds + pace_delta)
        return self.model_copy(update={"gap_seconds": new_gap})

    def drs_available(self) -> bool:
        """DRS opens when within 1 second."""
        return self.gap_seconds <= 1.0

    def overtake_probability(self, pace_delta: float) -> float:
        """
        Rough probability of an overtake occurring this lap.
        pace_delta: ahead_lap_time - behind_lap_time (positive means behind is faster).
        """
        if pace_delta <= 0:
            return 0.0
        # DRS zone bonus
        drs_bonus = 0.15 if self.drs_available() else 0.0
        base_prob = min(0.6, pace_delta * 0.25 + drs_bonus)
        return base_prob
