"""
Users Router - Manages user profile, settings, and account management.

Endpoints:
- GET /users/me - Get current user profile
- PUT /users/me - Update profile information
- POST /users/change-password - Change password with verification
- DELETE /users/me - Delete account (cascade deletes all user data)
- GET /users/notifications - Get notification preferences
- PUT /users/notifications - Update notification preferences

Profile Data:
- Personal info (name, email, DOB, height, weight)
- Rugby-specific (position)
- Account settings (password, notifications)
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from typing import Optional
from datetime import date
from pydantic import BaseModel, EmailStr
from jose import jwt, JWTError
import bcrypt
import os
from ..database import get_db
from ..models import User

router = APIRouter(prefix="/users", tags=["users"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = "HS256"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify a plain text password against a bcrypt hash.
    Returns True if password matches, False otherwise.
    """
    password_bytes = plain_password.encode('utf-8')
    hashed_bytes = hashed_password.encode('utf-8')
    return bcrypt.checkpw(password_bytes, hashed_bytes)


def hash_password(password: str) -> str:
    """
    Hash a password using bcrypt with automatic salt generation.
    Returns UTF-8 encoded hash string for database storage.
    """
    password_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')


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
class UserProfileResponse(BaseModel):
    """Response schema for user profile data"""
    id: int
    email: str
    first_name: str
    last_name: str
    date_of_birth: Optional[date]
    height: Optional[int]        # cm
    weight: Optional[int]        # kg
    rugby_position: Optional[str]  # e.g., "Flanker", "Prop", "Wing"


class UpdateProfileRequest(BaseModel):
    """Request schema for profile updates (all fields optional)"""
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[EmailStr] = None
    date_of_birth: Optional[str] = None  # Format: "DD/MM/YYYY" from frontend
    height: Optional[int] = None
    weight: Optional[int] = None
    rugby_position: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    """Request schema for password change (requires current password)"""
    current_password: str
    new_password: str


class NotificationSettings(BaseModel):
    """Request schema for notification preferences"""
    workout_reminders: bool
    cycle_reminders: bool


@router.get("/me", response_model=UserProfileResponse)
def get_current_user(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get current user's profile information.
    Returns all profile data including physical stats and rugby position.
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return user


@router.put("/me", response_model=UserProfileResponse)
def update_profile(
        profile: UpdateProfileRequest,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update user profile (partial updates supported).

    Validates:
    - Email uniqueness (if changing email)
    - Date format (DD/MM/YYYY from frontend)
    - Only updates provided fields
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Update fields only if provided (partial update)
    if profile.first_name is not None:
        user.first_name = profile.first_name
    if profile.last_name is not None:
        user.last_name = profile.last_name
    if profile.email is not None:
        # Check if email is already taken by another user
        existing = db.query(User).filter(User.email == profile.email, User.id != user_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already in use")
        user.email = profile.email
    if profile.date_of_birth is not None:
        # Parse date from DD/MM/YYYY format (from frontend)
        try:
            day, month, year = profile.date_of_birth.split('/')
            user.date_of_birth = date(int(year), int(month), int(day))
        except:
            raise HTTPException(status_code=400, detail="Invalid date format. Use DD/MM/YYYY")
    if profile.height is not None:
        user.height = profile.height
    if profile.weight is not None:
        user.weight = profile.weight
    if profile.rugby_position is not None:
        user.rugby_position = profile.rugby_position

    db.commit()
    db.refresh(user)

    return user


@router.post("/change-password")
def change_password(
        request: ChangePasswordRequest,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Change user password with current password verification.

    Security:
    - Requires current password (prevents unauthorized changes)
    - New password hashed with bcrypt before storage
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Verify current password before allowing change
    if not verify_password(request.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    # Hash and save new password
    user.hashed_password = hash_password(request.new_password)
    db.commit()

    return {"message": "Password changed successfully"}


@router.delete("/me")
def delete_account(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Permanently delete user account and all associated data.

    Database cascade will automatically delete:
    - Cycle settings and logged period days
    - Workouts and rugby events
    - Injuries
    - Safety contacts
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Delete user (cascade handles related data)
    db.delete(user)
    db.commit()

    return {"message": "Account deleted successfully"}


@router.get("/notifications")
def get_notification_settings(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get user's notification preferences.
    Returns default True values if not set (notifications enabled by default).
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Return notification settings (default to True if not set)
    return {
        "workout_reminders": getattr(user, 'workout_reminders', True),
        "cycle_reminders": getattr(user, 'cycle_reminders', True)
    }


@router.put("/notifications")
def update_notification_settings(
        settings: NotificationSettings,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update notification preferences.

    Note: Currently a stub - notification functionality not yet implemented.
    Settings are accepted but not persisted (no notification fields in User model).
    """
    user_id = get_current_user_id(authorization)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Placeholder response (notification fields not in User model yet)
    return {
        "message": "Notification settings updated",
        "workout_reminders": settings.workout_reminders,
        "cycle_reminders": settings.cycle_reminders
    }