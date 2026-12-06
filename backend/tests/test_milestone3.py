import io
import pytest
from PIL import Image
from fastapi import status


def _create_test_image_bytes():
    img = Image.new("RGB", (640, 480), color=(128, 128, 128))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_milestone3_list_repositories(client, auth_headers):
    response = client.get("/api/v1/milestone3/repositories", headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    repo_names = [r["name"] for r in data]
    assert any("Safety" in n or "Inspection" in n or "Standard" in n for n in repo_names)


def test_milestone3_visual_policy_audit(client, auth_headers):
    img_bytes = _create_test_image_bytes()
    files = {"file": ("test_worksite.jpg", img_bytes, "image/jpeg")}
    data = {"confidence_threshold": "0.20"}

    response = client.post(
        "/api/v1/milestone3/visual-policy-audit",
        files=files,
        data=data,
        headers=auth_headers,
    )
    assert response.status_code == status.HTTP_200_OK
    result = response.json()

    assert "image_url" in result
    assert "visual_findings" in result
    assert "identified_violations" in result
    assert "retrieved_safety_rules" in result
    assert "recommendations" in result
    assert "multimodal_summary" in result
    assert isinstance(result["visual_findings"], list)
    assert isinstance(result["retrieved_safety_rules"], list)
    assert len(result["recommendations"]) >= 1


def test_milestone3_rag_qa_grounded(client, auth_headers):
    payload = {
        "question": "What are the mandatory PPE requirements for welding?",
        "max_citations": 3,
    }
    response = client.post("/api/v1/milestone3/rag-qa", json=payload, headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()

    assert data["question"] == payload["question"]
    assert "answer" in data
    assert "sources" in data
    assert "engine_used" in data
    assert data["grounded"] is True
    assert len(data["sources"]) >= 1


def test_milestone3_rag_qa_ungrounded_query(client, auth_headers):
    payload = {
        "question": "What is the capital city of Australia?",
        "max_citations": 3,
    }
    response = client.post("/api/v1/milestone3/rag-qa", json=payload, headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()

    assert data["grounded"] is False
    assert data["status"] == "no_information_found"
    assert "no direct or verified information" in data["answer"].lower() or "not contain" in data["answer"].lower()


def test_milestone3_agentic_workflow(client, auth_headers):
    payload = {
        "input_text": "A worker is grinding steel at elevated scaffolding without safety harness or eye protection.",
    }
    response = client.post("/api/v1/milestone3/agentic-workflow", json=payload, headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()

    assert "workflow_id" in data
    assert data["input_text"] == payload["input_text"]
    assert "hazard_category" in data
    assert "severity" in data
    assert "stages" in data
    assert len(data["stages"]) == 6

    stage_ids = [s["stage_id"] for s in data["stages"]]
    assert "stage_1_incident_analysis" in stage_ids
    assert "stage_2_visual_evidence" in stage_ids
    assert "stage_3_rag_retrieval" in stage_ids
    assert "stage_4_risk_assessment" in stage_ids
    assert "stage_5_corrective_actions" in stage_ids
    assert "stage_6_final_report" in stage_ids

    # Stage 2 should be skipped because no image was attached
    stage2 = next(s for s in data["stages"] if s["stage_id"] == "stage_2_visual_evidence")
    assert stage2["status"] == "skipped"

    # Other stages should be completed
    for s in data["stages"]:
        if s["stage_id"] != "stage_2_visual_evidence":
            assert s["status"] == "completed"

    assert "final_response" in data
    assert "final_report" in data
    assert data["final_report"]["risk_level"] in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    assert len(data["action_plan"]) >= 1
    assert len(data["recommendations"]) >= 1
