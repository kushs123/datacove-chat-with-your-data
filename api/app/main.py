"""DataCove API entrypoint."""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.api.routes import chat, connectors, health, plans, rooms
from app.domain.errors import DomainError

app = FastAPI(title="DataCove API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DomainError)
async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
    """Map domain errors to HTTP — plan limits/feature gates surface as 402 with a code."""
    return JSONResponse(status_code=exc.status_code, content={"code": exc.code, "detail": exc.message})


app.include_router(health.router)
app.include_router(plans.router)
app.include_router(connectors.router)
app.include_router(rooms.router)
app.include_router(chat.router)
