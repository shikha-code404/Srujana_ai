from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.jobs.scheduler import start_scheduler
from app.ocpp import central
from app.services.payments import get_provider
from app.websockets import live

settings = get_settings()
setup_logging(settings.ENV)


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_provider()  # fail at startup on bad payment keys, not on the first booking
    scheduler = start_scheduler() if settings.SCHEDULER_ENABLED else None
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title="EVConnect API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")
app.include_router(central.router)  # ws /ocpp/{ocpp_id}
app.include_router(live.router)  # ws /ws/live
