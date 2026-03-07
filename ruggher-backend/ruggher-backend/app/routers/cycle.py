"""
Cycle Tracking Router - Manages menstrual cycle settings and period day logging.

Endpoints:
- GET /cycle/settings - Get user's cycle length and period length
- PUT /cycle/settings - Update cycle configuration (21-35 day cycles)
- POST /cycle/period-days - Log a period day
- DELETE /cycle/period-days/{date} - Remove a logged period day
- GET /cycle/logged-days - Get all logged period days

Data Used For:
- Phase calculation (Menstrual/Follicular/Ovulation/Luteal)
- Ovulation prediction (Cycle Length - 14 days)
- Hormonal injury risk assessment
- Next period predictions
"""

from fastapi import APIRouter, Depends, HTTPException, status, Header
from sqlalchemy.orm import Session
from datetime import date
from typing import List, Optional
from pydantic import BaseModel
from jose import jwt, JWTError
import os

from app.database import get_db
from app.models import CycleSettings, LoggedPeriodDay, User

router = APIRouter(prefix="/cycle", tags=["Cycle Tracking"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = os.getenv("ALGORITHM", "HS256")


# Pydantic Schemas for request/response validation
class CycleSettingsResponse(BaseModel):
    """Response schema for cycle settings"""
    cycle_length: int  # Total cycle length in days (21-35)
    period_length: int  # Period duration in days (2-10)

    class Config:
        from_attributes = True


class CycleSettingsUpdate(BaseModel):
    """Request schema for updating cycle settings"""
    cycle_length: int
    period_length: int


class LogPeriodDayRequest(BaseModel):
    """Request schema for logging a period day"""
    date: str  # YYYY-MM-DD format


class LoggedPeriodDayResponse(BaseModel):
    """Response schema for logged period days"""
    id: int
    date: date

    class Config:
        from_attributes = True


def get_current_user_id(authorization: Optional[str] = None) -> int:
    """
    Extract and validate user_id from JWT token in Authorization header.
    Returns user_id if token is valid, raises 401 error otherwise.
    """
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header required"
        )

    try:
        # Extract token from "Bearer <token>" format
        if authorization.startswith('Bearer '):
            token = authorization.split(' ')[1]
        else:
            token = authorization

        # Decode JWT token and extract user_id
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")

        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token"
            )

        return user_id
    except JWTError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials"
        )


@router.get("/settings", response_model=CycleSettingsResponse)
def get_cycle_settings(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get user's current cycle settings (cycle length and period length).
    Creates default settings (28-day cycle, 5-day period) if none exist.
    """
    user_id = get_current_user_id(authorization)

    settings = db.query(CycleSettings).filter(CycleSettings.user_id == user_id).first()

    # Create default settings if user hasn't configured yet
    if not settings:
        settings = CycleSettings(user_id=user_id, cycle_length=28, period_length=5)
        db.add(settings)
        db.commit()
        db.refresh(settings)

    return settings


@router.put("/settings", response_model=CycleSettingsResponse)
def update_cycle_settings(
        settings_data: CycleSettingsUpdate,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update user's cycle settings with validation.

    Validation rules:
    - Cycle length: 21-35 days (medical standard range)
    - Period length: 2-10 days (typical range)
    - Period must be shorter than cycle
    """
    user_id = get_current_user_id(authorization)

    # Validate cycle length (medical standard: 21-35 days)
    if settings_data.cycle_length < 21 or settings_data.cycle_length > 35:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cycle length must be between 21 and 35 days"
        )

    # Validate period length (typical: 2-10 days)
    if settings_data.period_length < 2 or settings_data.period_length > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Period length must be between 2 and 10 days"
        )

    # Ensure period is shorter than cycle
    if settings_data.period_length >= settings_data.cycle_length:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Period length must be shorter than cycle length"
        )

    # Update or create settings
    settings = db.query(CycleSettings).filter(CycleSettings.user_id == user_id).first()

    if not settings:
        # Create new settings if none exist
        settings = CycleSettings(
            user_id=user_id,
            cycle_length=settings_data.cycle_length,
            period_length=settings_data.period_length
        )
        db.add(settings)
    else:
        # Update existing settings
        settings.cycle_length = settings_data.cycle_length
        settings.period_length = settings_data.period_length

    db.commit()
    db.refresh(settings)

    return settings


@router.post("/period-days", response_model=LoggedPeriodDayResponse)
def log_period_day(
        day_data: LogPeriodDayRequest,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Log a period day (mark a calendar day as part of menstrual period).
    Prevents duplicate logging for the same date.
    """
    user_id = get_current_user_id(authorization)

    # Parse and validate date format (YYYY-MM-DD)
    try:
        period_date = date.fromisoformat(day_data.date)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Use YYYY-MM-DD"
        )

    # Check if day is already logged (prevent duplicates)
    existing = db.query(LoggedPeriodDay).filter(
        LoggedPeriodDay.user_id == user_id,
        LoggedPeriodDay.date == period_date
    ).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Period day already logged for this date"
        )

    # Create and save logged day
    logged_day = LoggedPeriodDay(
        user_id=user_id,
        date=period_date
    )

    db.add(logged_day)
    db.commit()
    db.refresh(logged_day)

    return logged_day


@router.delete("/period-days/{date_str}")
def delete_period_day(
        date_str: str,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Delete a logged period day (unmark a calendar day).
    Returns 404 if day wasn't logged.
    """
    user_id = get_current_user_id(authorization)

    # Parse date string
    try:
        period_date = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Use YYYY-MM-DD"
        )

    # Find logged day
    logged_day = db.query(LoggedPeriodDay).filter(
        LoggedPeriodDay.user_id == user_id,
        LoggedPeriodDay.date == period_date
    ).first()

    if not logged_day:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Period day not found"
        )

    # Delete from database
    db.delete(logged_day)
    db.commit()

    return {"success": True, "message": "Period day deleted"}


@router.get("/logged-days", response_model=List[LoggedPeriodDayResponse])
def get_logged_days(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get all logged period days for the user, sorted by date (newest first).
    Used for calendar display and phase calculations.
    """
    user_id = get_current_user_id(authorization)

    # Fetch all logged days, sorted newest to oldest
    logged_days = db.query(LoggedPeriodDay).filter(
        LoggedPeriodDay.user_id == user_id
    ).order_by(LoggedPeriodDay.date.desc()).all()

    return logged_days