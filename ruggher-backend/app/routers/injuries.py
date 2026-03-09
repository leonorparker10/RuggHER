"""
Injuries Router - Manages injury records and recovery tracking.

Endpoints:
- POST /injuries - Create new injury record
- GET /injuries - Get all injuries (optional filter by status)
- PUT /injuries/{id}/recover - Mark injury as recovered
- DELETE /injuries/{id} - Delete injury record

Data Used For:
- Injury history risk calculation (0-80%)
- Training plan adaptation
- Recovery timeline tracking
- 90-day recent injury tracking for risk assessment
"""

from fastapi import APIRouter, Depends, HTTPException, Header, BackgroundTasks
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import date
from pydantic import BaseModel
import os
from jose import jwt, JWTError
from ..database import get_db
from ..models import Injury

router = APIRouter(prefix="/injuries", tags=["injuries"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = "HS256"


def get_current_user_id(authorization: Optional[str] = Header(None)) -> int:
    """
    Extract and validate user_id from JWT token.
    Returns user_id if token is valid, raises 401 error otherwise.
    """
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = authorization.replace('Bearer ', '')
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


# Pydantic Models for request/response validation
class InjuryCreate(BaseModel):
    """Request schema for creating an injury record"""
    name: str              # e.g., "Right Knee MCL Sprain"
    body_part: str         # e.g., "Knee", "Shoulder", "Ankle"
    date_occurred: str     # Format: DD/MM/YYYY (from frontend)
    severity: str          # Must be: "Minor", "Moderate", or "Severe"
    notes: Optional[str] = None  # Medical notes, recovery timeline, restrictions


class InjuryResponse(BaseModel):
    """Response schema for injury data"""
    id: int
    name: str
    body_part: str
    date_occurred: str     # Returned as ISO format: YYYY-MM-DD
    date_recovered: Optional[str]  # ISO format: YYYY-MM-DD (null if still current)
    status: str            # "current" or "recovered"
    severity: str          # "Minor", "Moderate", or "Severe"
    notes: Optional[str]

    class Config:
        from_attributes = True


@router.post("/", response_model=InjuryResponse)
def create_injury(
        injury: InjuryCreate,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Create a new injury record with validation and trigger AI plan regeneration.

    Validates:
    - Date format (DD/MM/YYYY from frontend)
    - Severity must be Minor, Moderate, or Severe
    - User is authenticated

    New injuries default to "current" status.
    """
    user_id = get_current_user_id(authorization)

    # Parse date from DD/MM/YYYY to date object
    try:
        day, month, year = injury.date_occurred.split('/')
        injury_date = date(int(year), int(month), int(day))
    except:
        raise HTTPException(status_code=400, detail="Invalid date format. Use DD/MM/YYYY")

    # Validate severity level
    if injury.severity not in ["Minor", "Moderate", "Severe"]:
        raise HTTPException(status_code=400, detail="Severity must be Minor, Moderate, or Severe")

    # Create injury record (defaults to "current" status)
    new_injury = Injury(
        user_id=user_id,
        name=injury.name,
        body_part=injury.body_part,
        date_occurred=injury_date,
        severity=injury.severity,
        status="current",
        notes=injury.notes
    )

    db.add(new_injury)
    db.commit()
    db.refresh(new_injury)

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Injury logged - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Injury creation regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    # Return injury with dates in ISO format for frontend
    return {
        "id": new_injury.id,
        "name": new_injury.name,
        "body_part": new_injury.body_part,
        "date_occurred": new_injury.date_occurred.isoformat(),
        "date_recovered": new_injury.date_recovered.isoformat() if new_injury.date_recovered else None,
        "status": new_injury.status,
        "severity": new_injury.severity,
        "notes": new_injury.notes
    }


@router.get("/", response_model=List[InjuryResponse])
def get_injuries(
        status: Optional[str] = None,  # Filter by "current" or "recovered"
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get all injuries for the user, sorted by date (newest first).

    Optional status filter:
    - status=current: Only current injuries
    - status=recovered: Only recovered injuries
    - No filter: All injuries
    """
    user_id = get_current_user_id(authorization)

    # Build query with optional status filter
    query = db.query(Injury).filter(Injury.user_id == user_id)

    if status:
        query = query.filter(Injury.status == status.lower())

    # Sort by date occurred (newest first)
    injuries = query.order_by(Injury.date_occurred.desc()).all()

    # Convert dates to ISO format for frontend
    return [
        {
            "id": i.id,
            "name": i.name,
            "body_part": i.body_part,
            "date_occurred": i.date_occurred.isoformat(),
            "date_recovered": i.date_recovered.isoformat() if i.date_recovered else None,
            "status": i.status,
            "severity": i.severity,
            "notes": i.notes
        }
        for i in injuries
    ]


@router.put("/{injury_id}/recover")
def mark_injury_recovered(
        injury_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Mark an injury as recovered, set recovery date, and trigger AI plan regeneration.

    Updates:
    - status: "current" → "recovered"
    - date_recovered: null → today's date

    Used for injury risk calculation (injuries recovered <90 days ago still count).
    """
    user_id = get_current_user_id(authorization)

    # Find injury (ensures user owns this injury)
    injury = db.query(Injury).filter(
        Injury.id == injury_id,
        Injury.user_id == user_id
    ).first()

    if not injury:
        raise HTTPException(status_code=404, detail="Injury not found")

    # Update status and recovery date
    injury.status = "recovered"
    injury.date_recovered = date.today()
    db.commit()

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Injury recovered - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Injury recovery regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {"message": "Injury marked as recovered"}


@router.delete("/{injury_id}")
def delete_injury(
        injury_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Permanently delete an injury record and trigger AI regeneration check.
    Ensures user can only delete their own injuries.
    """
    user_id = get_current_user_id(authorization)

    # Find injury (ensures user owns this injury)
    injury = db.query(Injury).filter(
        Injury.id == injury_id,
        Injury.user_id == user_id
    ).first()

    if not injury:
        raise HTTPException(status_code=404, detail="Injury not found")

    # Permanently delete from database
    db.delete(injury)
    db.commit()

    # Trigger AI regeneration check in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Injury deleted - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Injury deletion regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {"message": "Injury deleted successfully"}