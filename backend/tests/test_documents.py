import pytest
import io
import uuid
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.organization import Organization
from app.models.user import User
from app.core.security import get_password_hash, create_access_token

client = TestClient(app)


@pytest.fixture
def auth_headers():
    db = SessionLocal()
    try:
        org = db.query(Organization).first()
        if not org:
            org = Organization(name="Test Org")
            db.add(org)
            db.commit()
            db.refresh(org)

        user = db.query(User).filter(User.email == "test_doc_user@safesight.ai").first()
        if not user:
            user = User(
                full_name="Document Tester",
                email="test_doc_user@safesight.ai",
                password_hash=get_password_hash("password123"),
                role="admin",
                organization_id=org.id,
                is_active=True
            )
            db.add(user)
            db.commit()
            db.refresh(user)

        token = create_access_token(data={"sub": str(user.id), "email": user.email, "org": str(org.id)})
        return {"Authorization": f"Bearer {token}"}
    finally:
        db.close()


def test_list_and_seed_repositories(auth_headers):
    response = client.get("/api/v1/documents/repositories", headers=auth_headers)
    assert response.status_code == 200
    repos = response.json()
    assert len(repos) >= 3
    names = [r["name"] for r in repos]
    assert "Inspection Reports" in names
    assert "Standard Operating Procedures (SOPs)" in names
    assert "Safety Manuals" in names


def test_create_custom_repository(auth_headers):
    unique_name = f"Chemical Hazard Protocols {uuid.uuid4().hex[:6]}"
    payload = {
        "name": unique_name,
        "description": "Safety sheets and MSDS for toxic compounds.",
        "category": "Chemical"
    }
    response = client.post("/api/v1/documents/repositories", json=payload, headers=auth_headers)
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == unique_name
    assert data["category"] == "Chemical"


def test_upload_and_index_document(auth_headers):
    repo_res = client.get("/api/v1/documents/repositories", headers=auth_headers)
    repo_id = repo_res.json()[0]["id"]

    unique_content = (
        f"OSHA WELDING SAFETY STANDARD {uuid.uuid4().hex[:8]}.\n"
        "Section 1: Mandatory PPE Requirements for Welding.\n"
        "All welders must wear shade 10-12 welding helmets with side shields, heavy leather welding gloves, "
        "and flame-resistant high-visibility vests. Synthetic clothing is strictly prohibited.\n"
        "Section 2: Confined Space Entry Protocol.\n"
        "Before entering any confined space or storage vessel, oxygen levels must be tested using calibrated 4-gas detectors. "
        "Continuous mechanical ventilation is mandatory throughout the operation."
    )
    file_bytes = io.BytesIO(unique_content.encode("utf-8"))

    upload_res = client.post(
        "/api/v1/documents/upload",
        files={"file": (f"welding_safety_manual_{uuid.uuid4().hex[:6]}.txt", file_bytes, "text/plain")},
        data={"repository_id": repo_id},
        headers=auth_headers
    )
    assert upload_res.status_code == 201
    doc_data = upload_res.json()
    assert doc_data["file_type"] == "txt"
    assert doc_data["indexing_status"] == "completed"
    assert doc_data["chunk_count"] >= 1

    # Re-upload the exact same file (duplicate SHA-256)
    file_bytes_dup = io.BytesIO(unique_content.encode("utf-8"))
    upload_dup_res = client.post(
        "/api/v1/documents/upload",
        files={"file": (f"welding_safety_manual_{uuid.uuid4().hex[:6]}.txt", file_bytes_dup, "text/plain")},
        data={"repository_id": repo_id},
        headers=auth_headers
    )
    assert upload_dup_res.status_code in [200, 201]
    dup_data = upload_dup_res.json()
    assert dup_data["id"] == doc_data["id"]
    assert dup_data["indexing_status"] == "completed"


def test_search_and_grounded_qa(auth_headers):
    # Search query
    search_res = client.post(
        "/api/v1/documents/search",
        json={"query": "welding helmet gloves", "limit": 3, "mode": "hybrid"},
        headers=auth_headers
    )
    assert search_res.status_code == 200
    search_data = search_res.json()
    assert search_data["total_results"] >= 1
    assert "welding" in search_data["results"][0]["excerpt"].lower()

    # Grounded QA
    qa_res = client.post(
        "/api/v1/documents/qa",
        json={"question": "What PPE is required for welding?"},
        headers=auth_headers
    )
    assert qa_res.status_code == 200
    qa_data = qa_res.json()
    assert qa_data["grounded"] is True
    assert "welding" in qa_data["synthesized_answer"].lower()
    assert len(qa_data["citations"]) >= 1


def test_qa_unsupported_question(auth_headers):
    qa_res = client.post(
        "/api/v1/documents/qa",
        json={"question": "What is the capital city of Australia?"},
        headers=auth_headers
    )
    assert qa_res.status_code == 200
    qa_data = qa_res.json()
    assert qa_data["grounded"] is False
    assert "no direct or verified information" in qa_data["synthesized_answer"]


def test_multi_page_pdf_citations(auth_headers):
    """
    Critical Test: Creates a 2-page PDF with distinct facts on Page 1 and Page 2.
    Verifies that page citations match the EXACT original PDF page where the fact lives.
    """
    import fitz
    doc = fitz.open()
    # Page 1: Chemical Storage
    p1 = doc.new_page()
    p1.insert_text((50, 72), "SAFETY POLICY CHAPTER 1: CHEMICAL HANDLING AND FLAMMABLE STORAGE.\nAll class 1 flammables must be stored in yellow NFPA approved fire cabinets.\nVentilation fans must remain active 24/7.")
    # Page 2: Lockout Tagout
    p2 = doc.new_page()
    p2.insert_text((50, 72), "SAFETY POLICY CHAPTER 2: ELECTRICAL HAZARDS AND LOCKOUT TAGOUT.\nAll maintenance staff must affix personal red master locks to the primary circuit breaker.\nLive electrical work without a hot-work permit is strictly forbidden.")

    pdf_bytes = doc.tobytes()
    doc.close()

    repo_res = client.get("/api/v1/documents/repositories", headers=auth_headers)
    repo_id = repo_res.json()[0]["id"]

    upload_res = client.post(
        "/api/v1/documents/upload",
        files={"file": (f"chemical_electrical_policy_{uuid.uuid4().hex[:6]}.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        data={"repository_id": repo_id},
        headers=auth_headers
    )
    assert upload_res.status_code == 201
    doc_info = upload_res.json()
    assert doc_info["page_count"] == 2
    assert doc_info["indexing_status"] == "completed"

    # Query 1: Chemical Storage (Must cite Page 1)
    qa1 = client.post(
        "/api/v1/documents/qa",
        json={"question": "Where must class 1 flammables be stored?"},
        headers=auth_headers
    ).json()
    assert qa1["grounded"] is True
    assert len(qa1["citations"]) >= 1
    # Check that citation specifically points to Page 1
    p1_cits = [c for c in qa1["citations"] if "chemical" in c["filename"].lower()]
    assert len(p1_cits) > 0
    assert p1_cits[0]["page_number"] == 1
    assert "yellow" in qa1["synthesized_answer"].lower() or "nfpa" in qa1["synthesized_answer"].lower()

    # Query 2: Lockout Tagout (Must cite Page 2)
    qa2 = client.post(
        "/api/v1/documents/qa",
        json={"question": "What must maintenance staff affix to the circuit breaker for lockout tagout?"},
        headers=auth_headers
    ).json()
    assert qa2["grounded"] is True
    assert len(qa2["citations"]) >= 1
    p2_cits = [c for c in qa2["citations"] if "chemical" in c["filename"].lower()]
    assert len(p2_cits) > 0
    assert p2_cits[0]["page_number"] == 2
    assert "lock" in qa2["synthesized_answer"].lower()


def test_organization_isolation(auth_headers):
    """
    Verifies that documents uploaded by Organization A cannot be retrieved by Organization B.
    """
    db = SessionLocal()
    try:
        org_b = Organization(name=f"Isolated Org {uuid.uuid4().hex[:6]}")
        db.add(org_b)
        db.commit()
        db.refresh(org_b)

        user_b = User(
            full_name="Isolated User",
            email=f"user_{uuid.uuid4().hex[:6]}@other.org",
            password_hash=get_password_hash("pass"),
            role="admin",
            organization_id=org_b.id,
            is_active=True
        )
        db.add(user_b)
        db.commit()
        db.refresh(user_b)

        token_b = create_access_token(data={"sub": str(user_b.id), "email": user_b.email, "org": str(org_b.id)})
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # User B queries for flammables or welding
        search_res = client.post(
            "/api/v1/documents/search",
            json={"query": "flammables nfpa yellow cabinets", "limit": 5},
            headers=headers_b
        )
        assert search_res.status_code == 200
        # Should be 0 results because Org B has no documents
        assert search_res.json()["total_results"] == 0
    finally:
        db.close()


def test_indexing_progress_endpoint(auth_headers):
    res = client.get("/api/v1/documents/indexing-progress", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "total_documents" in data
    assert "successfully_indexed" in data
    assert "percentage_completed" in data
    assert data["successfully_indexed"] >= 1


def test_open_document_file(auth_headers):
    # Fetch a document
    docs_res = client.get("/api/v1/documents", headers=auth_headers)
    assert docs_res.status_code == 200
    docs = docs_res.json()
    assert len(docs) >= 1
    doc_id = docs[0]["id"]

    # Extract token
    token = auth_headers["Authorization"].split(" ")[1]

    # Open file with ?token= query parameter (used by browser window.open)
    file_res = client.get(f"/api/v1/documents/{doc_id}/file?token={token}")
    assert file_res.status_code == 200
    assert len(file_res.content) > 0
    assert file_res.headers.get("content-disposition", "").startswith("inline")
