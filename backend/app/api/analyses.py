from typing import Optional, List
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query, HTTPException, status, BackgroundTasks
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import get_current_user
from app.models.user import User
from app.models.analysis import Analysis
from app.models.detection import Detection
from app.schemas.analysis import AnalysisCreate, AnalysisResponse, AnalysisStatus, DetectionResponse
from app.services.analysis_service import AnalysisService
from app.services.storage_service import StorageService
from app.workers.analysis_worker import run_analysis_background

router = APIRouter(prefix="/analyses", tags=["Analyses"])
analysis_service = AnalysisService()
storage_service = StorageService()


@router.post("", status_code=status.HTTP_201_CREATED)
def create_analysis(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    site_id: Optional[str] = Form(None),
    confidence_threshold: Optional[float] = Form(0.25),
    iou_threshold: Optional[float] = Form(0.45),
    video_sampling_interval: Optional[float] = Form(1.0),
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    config = AnalysisCreate(
        site_id=site_id,
        confidence_threshold=confidence_threshold,
        iou_threshold=iou_threshold,
        video_sampling_interval=video_sampling_interval,
        notes=notes
    )

    analysis = analysis_service.create_analysis(db, current_user, file, config)

    # Dispatch analysis task
    # For fast responsiveness in tests and images, we can execute or queue
    background_tasks.add_task(run_analysis_background, analysis.id)

    return {
        "data": AnalysisResponse.model_validate(analysis)
    }


@router.get("")
def list_analyses(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    status_filter: Optional[str] = Query(None, alias="status"),
    media_type: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    items, total = analysis_service.list_analyses(
        db=db,
        user=current_user,
        skip=skip,
        limit=limit,
        status_filter=status_filter,
        media_type=media_type,
    )
    return {
        "data": [AnalysisResponse.model_validate(item) for item in items],
        "meta": {
            "total": total,
            "skip": skip,
            "limit": limit
        }
    }


@router.get("/{analysis_id}")
def get_analysis_detail(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    return {
        "data": AnalysisResponse.model_validate(analysis)
    }


@router.get("/{analysis_id}/status")
def get_analysis_status(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    return {
        "data": AnalysisStatus.model_validate(analysis)
    }


@router.get("/{analysis_id}/detections")
def get_analysis_detections(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    detections = db.query(Detection).filter(Detection.analysis_id == analysis.id).order_by(Detection.frame_index).all()
    return {
        "data": [DetectionResponse.model_validate(d) for d in detections]
    }


@router.get("/{analysis_id}/evidence")
def get_analysis_evidence(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    if not analysis.annotated_media_key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Annotated evidence not yet generated or available", "code": "EVIDENCE_NOT_READY"}
        )

    file_path = storage_service.get_file_path(analysis.annotated_media_key)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Evidence media file missing on storage disk", "code": "FILE_NOT_FOUND"}
        )

    return FileResponse(path=str(file_path), media_type="image/jpeg", filename=file_path.name)


@router.get("/{analysis_id}/media/original")
def get_analysis_original_media(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    file_path = storage_service.get_file_path(analysis.storage_key)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Original media file missing on storage disk", "code": "FILE_NOT_FOUND"}
        )

    ext = file_path.suffix.lower()
    media_type = "video/mp4" if ext in [".mp4", ".mov", ".avi", ".mkv", ".webm"] else "image/jpeg"
    return FileResponse(path=str(file_path), media_type=media_type, filename=analysis.original_filename)


@router.post("/{analysis_id}/retry")
def retry_analysis(
    analysis_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis = analysis_service.get_analysis(db, analysis_id, current_user)
    analysis.status = "queued"
    analysis.error_message = None
    db.commit()

    background_tasks.add_task(run_analysis_background, analysis.id)
    return {
        "data": AnalysisResponse.model_validate(analysis)
    }


@router.delete("/{analysis_id}")
def delete_analysis(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analysis_service.delete_analysis(db, analysis_id, current_user)
    return {
        "data": {
            "success": True,
            "message": f"Analysis {analysis_id} deleted successfully"
        }
    }
