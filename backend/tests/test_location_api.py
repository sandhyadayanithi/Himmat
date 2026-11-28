"""Integration tests for location updates, tracking, and trail endpoints."""

import pytest


def test_post_location_success(client):
    payload = {
        "session_id": "session_loc_1",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "accuracy": 8.5,
        "altitude": 216.0,
        "speed": 1.4,
        "heading": 45.0,
        "battery_level": 0.88,
    }
    response = client.post("/api/v1/location", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["session_id"] == "session_loc_1"
    assert data["latitude"] == 28.6139
    assert data["longitude"] == 77.2090
    assert "log_id" in data


def test_get_latest_location_and_trail(client):
    session_id = "session_trail_test"

    # Insert 3 points along a simulated journey
    coords = [
        (28.6130, 77.2080),
        (28.6135, 77.2085),
        (28.6140, 77.2090),
    ]
    for lat, lng in coords:
        client.post(
            "/api/v1/location",
            json={
                "session_id": session_id,
                "latitude": lat,
                "longitude": lng,
                "accuracy": 10.0,
                "speed": 1.2,
            },
        )

    # Test latest
    latest_resp = client.get(f"/api/v1/location/latest/{session_id}")
    assert latest_resp.status_code == 200
    latest_data = latest_resp.json()
    assert latest_data["latitude"] == 28.6140
    assert latest_data["longitude"] == 77.2090

    # Test trail
    trail_resp = client.get(f"/api/v1/location/trail/{session_id}")
    assert trail_resp.status_code == 200
    trail_data = trail_resp.json()
    assert trail_data["total_points"] == 3
    assert len(trail_data["trail"]) == 3


def test_post_location_invalid_coordinates(client):
    """Submitting out-of-range coordinates is rejected with HTTP 422."""
    # Latitude > 90
    bad_lat = {
        "session_id": "session_bad_coords",
        "latitude": 95.0,
        "longitude": 77.2090,
        "accuracy": 5.0,
    }
    resp1 = client.post("/api/v1/location", json=bad_lat)
    assert resp1.status_code == 422

    # Longitude > 180
    bad_lng = {
        "session_id": "session_bad_coords",
        "latitude": 28.0,
        "longitude": 185.0,
        "accuracy": 5.0,
    }
    resp2 = client.post("/api/v1/location", json=bad_lng)
    assert resp2.status_code == 422


def test_location_retention_cleanup(db_session):
    """Location logs older than retention cutoff are safely purgable."""
    from datetime import datetime, timezone, timedelta
    from app.services.location_service import location_service
    from app.models.location import LocationLog

    # Create an old record 10 days ago
    old_time = datetime.now(timezone.utc) - timedelta(days=10)
    old_log = LocationLog(
        session_id="session_old_purge",
        user_id="mock_user_123",
        latitude=28.0,
        longitude=77.0,
        accuracy=10.0,
        recorded_at=old_time,
    )
    db_session.add(old_log)
    db_session.commit()

    # Run cleanup with 7-day retention
    purged = location_service.cleanup_expired_logs(db=db_session, retention_days=7)
    assert purged >= 1

