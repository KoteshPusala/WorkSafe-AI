import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

from app.main import app
from app.db.base import Base
from app.db.session import get_db
from app.core.security import get_password_hash, create_access_token
from app.models.organization import Organization
from app.models.user import User
from app.models.safety_rule import SafetyRule

from sqlalchemy.pool import StaticPool

# In-memory SQLite for test isolation
TEST_DATABASE_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function")
def db_session():
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(scope="function")
def client(db_session, monkeypatch):
    import app.db.session as session_module
    import app.workers.analysis_worker as worker_module
    monkeypatch.setattr(session_module, "SessionLocal", TestingSessionLocal)
    monkeypatch.setattr(worker_module, "SessionLocal", TestingSessionLocal)

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(scope="function")
def test_org(db_session):
    org = Organization(name="Test Org Alpha")
    db_session.add(org)
    db_session.commit()
    db_session.refresh(org)

    # Seed helmet and vest rules
    r1 = SafetyRule(
        organization_id=org.id,
        rule_key="helmet_compliance",
        name="Hardhat / Helmet Compliance",
        ppe_category="helmet",
        severity="high",
        minimum_confidence=0.35,
        enabled=True,
    )
    r2 = SafetyRule(
        organization_id=org.id,
        rule_key="vest_compliance",
        name="High-Visibility Safety Vest",
        ppe_category="safety_vest",
        severity="high",
        minimum_confidence=0.35,
        enabled=True,
    )
    db_session.add_all([r1, r2])
    db_session.commit()
    return org


@pytest.fixture(scope="function")
def test_user(db_session, test_org):
    user = User(
        full_name="Alice Safety Officer",
        email="alice@testsafe.com",
        password_hash=get_password_hash("SecretPassword123!"),
        role="admin",
        organization_id=test_org.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture(scope="function")
def auth_headers(test_user):
    token = create_access_token(data={"sub": test_user.id, "email": test_user.email, "role": test_user.role})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="function")
def second_org_user(db_session):
    org2 = Organization(name="Competitor Org Beta")
    db_session.add(org2)
    db_session.commit()
    db_session.refresh(org2)

    user2 = User(
        full_name="Bob External",
        email="bob@externalorg.com",
        password_hash=get_password_hash("SecretPassword456!"),
        role="admin",
        organization_id=org2.id,
        is_active=True,
    )
    db_session.add(user2)
    db_session.commit()
    db_session.refresh(user2)
    return user2


@pytest.fixture(scope="function")
def second_auth_headers(second_org_user):
    token = create_access_token(data={"sub": second_org_user.id, "email": second_org_user.email, "role": second_org_user.role})
    return {"Authorization": f"Bearer {token}"}
