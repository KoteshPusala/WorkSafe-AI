import io
from PIL import Image
from app.services.analysis_service import AnalysisService
from app.vision.detector import Detector


def create_dummy_image_bytes():
    img = Image.new("RGB", (640, 480), color=(73, 109, 137))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)
    return buf.getvalue()


def test_upload_image_success(client, auth_headers):
    img_bytes = create_dummy_image_bytes()
    files = {"file": ("test_site.jpg", img_bytes, "image/jpeg")}
    data = {"confidence_threshold": 0.25}

    response = client.post("/api/v1/analyses", headers=auth_headers, files=files, data=data)
    assert response.status_code == 201
    res_data = response.json()
    assert "data" in res_data
    assert res_data["data"]["media_type"] == "image"
    assert res_data["data"]["original_filename"] == "test_site.jpg"
    assert res_data["data"]["status"] in ["pending", "processing", "completed", "completed_with_warnings"]


def test_upload_invalid_file_type(client, auth_headers):
    bad_file = io.BytesIO(b"random invalid binary content")
    files = {"file": ("malicious.exe", bad_file, "application/octet-stream")}

    response = client.post("/api/v1/analyses", headers=auth_headers, files=files)
    assert response.status_code == 400
    assert "Unsupported file type" in str(response.json())


def test_analysis_ownership_isolation(client, auth_headers, second_auth_headers):
    # Upload as user from Org 1
    img_bytes = create_dummy_image_bytes()
    files = {"file": ("org1_doc.jpg", img_bytes, "image/jpeg")}
    upload_res = client.post("/api/v1/analyses", headers=auth_headers, files=files)
    analysis_id = upload_res.json()["data"]["id"]

    # Access as same org user -> succeeds
    res1 = client.get(f"/api/v1/analyses/{analysis_id}", headers=auth_headers)
    assert res1.status_code == 200

    # Access as user from different organization (Org 2) -> denied (403)
    res2 = client.get(f"/api/v1/analyses/{analysis_id}", headers=second_auth_headers)
    assert res2.status_code == 403


def test_demo_mode_detection_labeled(client, db_session, test_user):
    detector = Detector()
    # Force demo mode
    detector.loader._demo_mode = True
    detections = detector._generate_demo_detections(
        width=1280,
        height=720,
        confidence_threshold=0.25,
        frame_index=0,
        timestamp_seconds=0.0
    )

    assert len(detections) > 0
    # Every demo detection must be explicitly labeled
    for d in detections:
        assert "[DEMO]" in d.class_name
        assert d.canonical_class in [
            "person", "helmet", "no_helmet", "safety_vest", "no_safety_vest",
            "goggles", "gloves", "safety_boots"
        ]
