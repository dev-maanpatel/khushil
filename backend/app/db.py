"""SQLite storage for experiment and report metadata. No patient inputs are ever written here."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Integer, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Experiment(Base):
    __tablename__ = "experiments"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: f"EXP-{uuid.uuid4().hex[:8].upper()}")
    created: Mapped[datetime] = mapped_column(DateTime, default=_now)
    kind: Mapped[str] = mapped_column(String(20))  # benchmark | replication | lab
    model: Mapped[str] = mapped_column(String(40))
    dataset_version: Mapped[str] = mapped_column(String(80))
    dataset_hash: Mapped[str] = mapped_column(String(64))
    preprocessing: Mapped[dict] = mapped_column(JSON)
    seed: Mapped[int] = mapped_column(Integer)
    params: Mapped[dict] = mapped_column(JSON)
    metrics: Mapped[dict] = mapped_column(JSON)
    evaluation: Mapped[str] = mapped_column(String(120))
    notes: Mapped[str] = mapped_column(Text, default="")

    def as_dict(self) -> dict:
        d = {c.name: getattr(self, c.name) for c in self.__table__.columns}
        d["created"] = self.created.replace(tzinfo=timezone.utc).isoformat()
        return d


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: f"RPT-{uuid.uuid4().hex[:8].upper()}")
    created: Mapped[datetime] = mapped_column(DateTime, default=_now)
    filename: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(Integer)
    trained_at: Mapped[str] = mapped_column(String(40))

    def as_dict(self) -> dict:
        d = {c.name: getattr(self, c.name) for c in self.__table__.columns}
        d["created"] = self.created.replace(tzinfo=timezone.utc).isoformat()
        return d


settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
engine = create_engine(settings.database_url, connect_args={"check_same_thread": False})
Session = sessionmaker(engine, expire_on_commit=False)


def init_db() -> None:
    Base.metadata.create_all(engine)
