"""Pytest fixtures for HerShield backend tests."""

import os
import sys

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

# Configure test environment variables before importing app
os.environ["DATABASE_URL"] = "sqlite:///./test_hershield.db"
os.environ["SQLITE_FALLBACK_URL"] = "sqlite:///./test_hershield.db"
os.environ["FCM_MOCK_MODE"] = "true"
os.environ["APPWRITE_API_KEY"] = ""
os.environ["APPWRITE_PROJECT_ID"] = ""
os.environ["APPWRITE_BIRD_SMS_PROVIDER_ID"] = ""
os.environ["BIRD_API_KEY"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app

TEST_DB_URL = "sqlite:///./test_hershield.db"
test_engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    """Create test tables once for session."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)
    if os.path.exists("./test_hershield.db"):
        try:
            os.remove("./test_hershield.db")
        except Exception:
            pass


@pytest.fixture
def db_session():
    """Database session fixture."""
    connection = test_engine.connect()
    transaction = connection.begin()
    session = TestingSessionLocal(bind=connection)
    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db_session):
    """FastAPI TestClient with overridden database dependency."""
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
