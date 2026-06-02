import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import fastf1

from routers import races, telemetry, simulate, strategy
from routers import websocket_router

load_dotenv()

# Configure FastF1 cache before any data requests
CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
os.makedirs(CACHE_DIR, exist_ok=True)
fastf1.Cache.enable_cache(CACHE_DIR)

app = FastAPI(
    title="F1 Pit Wall API",
    description="Real-time F1 race strategy simulation engine powered by FastF1",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://*.vercel.app",
        os.getenv("FRONTEND_URL", ""),
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(races.router, prefix="/api", tags=["races"])
app.include_router(telemetry.router, prefix="/api", tags=["telemetry"])
app.include_router(simulate.router, prefix="/api", tags=["simulate"])
app.include_router(strategy.router, prefix="/api", tags=["strategy"])
app.include_router(websocket_router.router, tags=["websocket"])


@app.get("/health", tags=["health"])
async def health_check():
    return {"status": "ok", "cache_dir": CACHE_DIR}
