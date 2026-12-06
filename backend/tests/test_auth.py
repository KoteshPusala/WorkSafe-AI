import pytest
from app.models.user import User
from app.core.security import verify_password


def test_signup_success(client, db_session):
    payload = {
        "email": "newworker@safevision.ai",
        "password": "StrongPassword123!",
        "full_name": "New Worker",
        "organization_name": "Construction Site #4",
    }
    response = client.post("/api/v1/auth/signup", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert "data" in data
    assert "token" in data["data"]
    assert data["data"]["token"]["user"]["email"] == "newworker@safevision.ai"

    # Verify user in database
    db_user = db_session.query(User).filter(User.email == "newworker@safevision.ai").first()
    assert db_user is not None
    assert db_user.role == "admin"  # first user in new org


def test_signup_duplicate_email(client, test_user):
    payload = {
        "email": test_user.email,
        "password": "AnotherPassword!",
        "full_name": "Duplicate Worker",
    }
    response = client.post("/api/v1/auth/signup", json=payload)
    assert response.status_code == 400
    assert "already exists" in str(response.json())


def test_login_success(client, test_user):
    payload = {
        "email": test_user.email,
        "password": "SecretPassword123!",
    }
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["data"]["token"]["user"]["email"] == test_user.email


def test_login_wrong_password(client, test_user):
    payload = {
        "email": test_user.email,
        "password": "IncorrectPassword999!",
    }
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 401
    assert "Incorrect email or password" in str(response.json())


def test_protected_route_requires_auth(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code in [401, 403]


def test_password_is_hashed(test_user):
    assert test_user.password_hash != "SecretPassword123!"
    assert verify_password("SecretPassword123!", test_user.password_hash) is True
    assert verify_password("WrongPassword!", test_user.password_hash) is False
