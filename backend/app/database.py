"""Database configuration and session management for HerShield.

Supports PostgreSQL / Neon with transparent SQLite fallback when PostgreSQL is unreachable
(e.g., in lightweight local development, isolated CI tests, or standalone environments).
"""

from collections.abc import Generator
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.config import get_settings

logger = logging.getLogger("hershield.database")
settings = get_settings()


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def _create_db_engine():
    """Create database engine, falling back to SQLite if PostgreSQL connection fails."""
    primary_url = settings.active_database_url
    fallback_url = settings.SQLITE_FALLBACK_URL

    if primary_url and primary_url.startswith("postgresql"):
        try:
            test_engine = create_engine(
                primary_url,
                pool_pre_ping=True,
                connect_args={"connect_timeout": 3},
            )
            with test_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return test_engine
        except Exception as exc:
            logger.warning(
                "PostgreSQL connection failed (%s). Falling back to SQLite (%s).",
                exc,
                fallback_url,
            )

    connect_args = {"check_same_thread": False} if fallback_url.startswith("sqlite") else {}
    return create_engine(fallback_url, connect_args=connect_args)


engine = _create_db_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Dependency injection for database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database tables and apply pending Alembic migrations on PostgreSQL."""
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "postgresql":
        try:
            from pathlib import Path
            from alembic import command
            from alembic.config import Config

            backend_dir = Path(__file__).resolve().parent.parent
            alembic_ini = backend_dir / "alembic.ini"
            if alembic_ini.exists():
                alembic_cfg = Config(str(alembic_ini))
                alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
                command.upgrade(alembic_cfg, "head")
                logger.info("Alembic migrations verified at head.")
        except Exception as exc:
            logger.warning("Could not run Alembic upgrade on startup: %s", exc)


def check_database_connection() -> bool:
    """Return True if a lightweight SELECT 1 succeeds."""
    if engine is None:
        return False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
