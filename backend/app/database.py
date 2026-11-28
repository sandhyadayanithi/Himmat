"""Database configuration and session management for HerShield.

Supports PostgreSQL with transparent SQLite fallback when PostgreSQL is unreachable
(e.g., in lightweight local development, isolated CI tests, or standalone environments).
"""

import logging
from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.config import get_settings

logger = logging.getLogger("hershield.database")

settings = get_settings()

Base = declarative_base()

def _create_db_engine():
    """Create database engine, falling back to SQLite if PostgreSQL connection fails."""
    primary_url = settings.DATABASE_URL
    fallback_url = settings.SQLITE_FALLBACK_URL

    try:
        if primary_url.startswith("postgresql"):
            # Test PostgreSQL connection with a short timeout
            test_engine = create_engine(
                primary_url,
                pool_pre_ping=True,
                connect_args={"connect_timeout": 3}
            )
            with test_engine.connect():
                logger.info("Connected to PostgreSQL database.")
                return test_engine
    except Exception as exc:
        logger.warning(
            "PostgreSQL connection failed (%s). Falling back to SQLite (%s).",
            exc,
            fallback_url
        )

    # SQLite fallback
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
    """Initialize database tables."""
    Base.metadata.create_all(bind=engine)
