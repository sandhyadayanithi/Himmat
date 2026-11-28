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
