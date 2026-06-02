"""
WebSocket endpoint for live race simulation.

Protocol (client → server):
  {"type": "init",   "season": 2023, "round": 15,
   "player_driver": "VER", "difficulty": "medium"}
  {"type": "pause"}
  {"type": "resume"}

Protocol (server → client):
  {"type": "ready",  "total_laps": 53, "circuit": "Monza",
   "driver_metadata": [...]}
  {"type": "lap_update", ...RaceBroadcast...}
  {"type": "race_complete", "winner": "VER"}
  {"type": "error",  "message": "..."}
"""
import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from models.tire_model import TireCompound
from services.race_session import create_race_session
from services.simulation_engine import LAP_INTERVAL_MS

log = logging.getLogger(__name__)
router = APIRouter()


@router.websocket("/ws/race/{session_id}")
async def race_websocket(websocket: WebSocket, session_id: str) -> None:
    await websocket.accept()
    log.info("WS connected: %s", session_id)

    try:
        # ── Step 1: receive init message ─────────────────────────────────
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=15.0)
        init = json.loads(raw)
        if init.get("type") != "init":
            await websocket.send_text(
                json.dumps({"type": "error", "message": "Expected init message"})
            )
            return

        season: int = int(init["season"])
        round_number: int = int(init["round"])
        player_driver: str = str(init["player_driver"]).upper()
        difficulty: str = str(init.get("difficulty", "medium")).lower()
        rival_teams: list[str] = list(init.get("rival_teams", []))

        # ── Step 2: build race session (may load FastF1 — cached) ────────
        await websocket.send_text(
            json.dumps({"type": "loading", "message": "Loading race data…"})
        )
        session = await create_race_session(
            session_id=session_id,
            season=season,
            round_number=round_number,
            player_driver=player_driver,
            rival_teams=rival_teams,
            difficulty=difficulty,
        )

        await websocket.send_text(
            json.dumps(
                {
                    "type": "ready",
                    "total_laps": session.state.total_laps,
                    "circuit": session.state.circuit_name,
                    "player_driver_code": player_driver,
                    "driver_metadata": session.driver_metadata(),
                }
            )
        )

        # ── Step 3: simulation loop ───────────────────────────────────────
        async def simulation_loop() -> None:
            interval = LAP_INTERVAL_MS / 1000.0
            while not session.state.race_complete:
                if not session.paused:
                    await asyncio.to_thread(session.advance_lap)
                    payload = session.to_broadcast()
                    await websocket.send_text(json.dumps(payload))

                    if session.state.race_complete:
                        winner = session.state.sorted_drivers()[0].driver_code
                        await websocket.send_text(
                            json.dumps({"type": "race_complete", "winner": winner})
                        )
                        break

                await asyncio.sleep(interval)

        sim_task = asyncio.create_task(simulation_loop())

        # ── Step 4: handle incoming commands ─────────────────────────────
        try:
            while True:
                text = await websocket.receive_text()
                cmd = json.loads(text)
                if cmd.get("type") == "pause":
                    session.paused = True
                    log.debug("Session %s paused", session_id)
                elif cmd.get("type") == "resume":
                    session.paused = False
                    log.debug("Session %s resumed", session_id)
                elif cmd.get("type") == "pit":
                    compound_str = str(cmd.get("compound", "MEDIUM")).upper()
                    try:
                        compound = TireCompound(compound_str)
                        session.queue_player_pit(compound)
                    except ValueError:
                        log.warning("Session %s: unknown compound %r — ignoring pit cmd",
                                    session_id, compound_str)
        except WebSocketDisconnect:
            sim_task.cancel()
            log.info("WS disconnected: %s", session_id)

    except asyncio.TimeoutError:
        await websocket.send_text(
            json.dumps({"type": "error", "message": "Init message timed out"})
        )
    except Exception as exc:
        log.exception("WS error in session %s", session_id)
        try:
            await websocket.send_text(
                json.dumps({"type": "error", "message": str(exc)})
            )
        except Exception:
            pass
