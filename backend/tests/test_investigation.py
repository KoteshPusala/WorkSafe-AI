import io
import pytest
from fastapi import status
from PIL import Image


def create_test_image_bytes(draw_type="helmet_missing"):
    img = Image.new("RGB", (640, 480), color=(180, 190, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)
    return buf.getvalue()


def test_complete_investigation_pipeline(client, auth_headers):
    """
    Test ONE CONNECTED AI-POWERED WORKPLACE SAFETY INVESTIGATION:
    IMAGE UPLOAD → VISUAL DETECTION → RAG POLICY RETRIEVAL → LANGGRAPH RISK ASSESSMENT → CORRECTIVE ACTIONS → FINAL SAFETY REPORT.
    """
    img_bytes = create_test_image_bytes()
    files = {
        "file": ("workplace_scaffold_test.jpg", io.BytesIO(img_bytes), "image/jpeg")
    }
    data = {
        "incident_description": "Worker grinding structural steel without safety harness or helmet at height.",
        "confidence_threshold": "0.15",
    }

    response = client.post(
        "/api/v1/milestone3/investigate",
        files=files,
        data=data,
        headers=auth_headers
    )
    assert response.status_code == status.HTTP_200_OK
    res = response.json()

    # 1. Check investigation ID and basic fields
    assert "investigation_id" in res
    assert res["investigation_id"].startswith("INV-")
    inv_id = res["investigation_id"]

    assert "original_image_url" in res
    assert "annotated_image_url" in res
    assert res["status"] == "completed"
    assert res["risk_level"] in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    assert 0 <= res["risk_score"] <= 100
    assert 0.0 <= res["compliance_score"] <= 100.0

    # 2. Check visual detections & violations
    assert "visual_findings" in res
    assert "identified_violations" in res
    assert "compliant_detections" in res

    # 3. Check retrieved policies (grounded in violations)
    assert "retrieved_policies" in res
    assert len(res["retrieved_policies"]) >= 1
    p0 = res["retrieved_policies"][0]
    assert "document_name" in p0
    assert "rule_text" in p0
    assert "page_number" in p0

    # 4. Check compliance evaluations
    assert "compliance_evaluations" in res
    assert len(res["compliance_evaluations"]) >= 1

    # 5. Check risk explanation & hazard breakdown
    assert "hazard_breakdown" in res
    assert "risk_explanation" in res
    assert len(res["hazard_breakdown"]) >= 1

    # 6. Check corrective actions
    assert "corrective_actions" in res
    assert len(res["corrective_actions"]) >= 1
    assert any(a["priority"] in ["IMMEDIATE", "HIGH", "MEDIUM", "LOW"] for a in res["corrective_actions"])

    # 7. Check execution timeline (showing every node in the pipeline!)
    assert "execution_timeline" in res
    timeline_ids = [t["node_id"] for t in res["execution_timeline"]]
    assert "node_1_visual_evidence_analysis" in timeline_ids
    assert "node_2_policy_retrieval" in timeline_ids
    assert "node_3_policy_compliance_assessment" in timeline_ids
    assert "node_4_risk_assessment" in timeline_ids
    assert "node_5_precautions_and_corrective_actions" in timeline_ids
    assert "node_6_final_investigation_report" in timeline_ids

    # 8. Check final dossier
    dossier = res["final_dossier"]
    assert "incident_summary" in dossier
    assert "visual_detection_summary" in dossier
    assert "policy_compliance_findings" in dossier
    assert "risk_assessment_summary" in dossier
    assert "corrective_actions_summary" in dossier
    assert "final_safety_conclusion" in dossier

    # 9. Test GET /investigation/{id}
    get_res = client.get(f"/api/v1/milestone3/investigation/{inv_id}", headers=auth_headers)
    assert get_res.status_code == status.HTTP_200_OK
    assert get_res.json()["investigation_id"] == inv_id

    # 10. Test GET /investigations (list)
    list_res = client.get("/api/v1/milestone3/investigations", headers=auth_headers)
    assert list_res.status_code == status.HTTP_200_OK
    assert len(list_res.json()) >= 1
    assert any(i["id"] == inv_id for i in list_res.json())

    # 11. Test PDF report generation
    pdf_res = client.get(f"/api/v1/milestone3/investigation/{inv_id}/pdf", headers=auth_headers)
    assert pdf_res.status_code == status.HTTP_200_OK
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 1000  # Valid PDF size

    # 12. Test Connected RAG Chatbot with investigation context
    qa_payload = {
        "question": "Why was this incident evaluated with this risk level?",
        "investigation_id": inv_id,
    }
    qa_res = client.post("/api/v1/milestone3/rag-qa", json=qa_payload, headers=auth_headers)
    assert qa_res.status_code == status.HTTP_200_OK
    qa_data = qa_res.json()
    assert qa_data["grounded"] is True
    assert inv_id in qa_data["answer"] or "Risk Assessment Rationale" in qa_data["answer"]
