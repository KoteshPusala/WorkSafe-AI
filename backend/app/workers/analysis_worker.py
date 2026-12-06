import logging
from typing import Optional
from app.db.session import SessionLocal
from app.models.analysis import Analysis
from app.services.analysis_service import AnalysisService

logger = logging.getLogger(__name__)


def run_analysis_background(analysis_id: str, db_url: Optional[str] = None):
    """
    Background worker task to execute image/video safety inspection.
    Creates an independent DB session and handles exceptions safely.
    """
    logger.info(f"Background worker picked up analysis {analysis_id}")
    db = SessionLocal()
    analysis_service = AnalysisService()

    try:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            logger.error(f"Worker could not find analysis {analysis_id}")
            return

        if analysis.media_type == "video":
            analysis_service.run_video_analysis(db, analysis_id)
        else:
            analysis_service.run_image_analysis(db, analysis_id)

        logger.info(f"Worker successfully finished analysis {analysis_id}")

    except Exception as e:
        logger.exception(f"Unhandled error in analysis worker for {analysis_id}: {e}")
        try:
            target = db.query(Analysis).filter(Analysis.id == analysis_id).first()
            if target:
                target.status = "failed"
                target.error_message = f"Processing error: {str(e)[:250]}"
                db.commit()
        except Exception as inner_e:
            logger.error(f"Failed to record failure status in worker: {inner_e}")
    finally:
        db.close()
