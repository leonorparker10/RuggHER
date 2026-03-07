# app/schemas.py
"""
Pydantic Schemas - Request/response validation for RuggHER API.

Schema Categories:
- Auth: User signup, login, JWT tokens
- User: Profile data, updates, responses
- Cycle: Cycle settings, period logging
- Workout: Runs, gym sessions, rugby events
- Injury: Injury logging and tracking
- Emergency Contact: Safety contact management
- General: Standard API response wrappers

All schemas use Pydantic BaseModel for automatic validation and serialization.
Date formats: Frontend sends DD/MM/YYYY, backend uses YYYY-MM-DD.
"""

from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import date, datetime, time


# Auth Schemas

class UserCreate(BaseModel):
    """User signup schema - matches React Native frontend signup form."""
    email: EmailStr
    password: str = Field(min_length=8)
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    date_of_birth: str  # DD/MM/YYYY format
    height: float = Field(gt=100, lt=250)  # Centimeters
    weight: float = Field(gt=30, lt=300)   # Kilograms
    rugby_position: str
    last_period_date: str  # DD/MM/YYYY format
    cycle_length: int = Field(ge=21, le=45)  # Days (typical range)
    period_length: int = Field(ge=2, le=10)  # Days (typical range)


class UserLogin(BaseModel):
    """User login schema - email and password only."""
    email: EmailStr
    password: str


class Token(BaseModel):
    """JWT token response after successful login/signup."""
    access_token: str  # JWT token string
    token_type: str = "bearer"  # OAuth2 standard


class TokenData(BaseModel):
    """JWT token payload - decoded token data for authentication."""
    user_id: Optional[int] = None


# User Schemas

class UserResponse(BaseModel):
    """User profile data returned to frontend (excludes password)."""
    id: int
    email: str
    first_name: str
    last_name: str
    date_of_birth: Optional[date]  # Optional for privacy
    height: float  # Centimeters
    weight: float  # Kilograms
    rugby_position: str
    created_at: datetime

    class Config:
        from_attributes = True  # Allows SQLAlchemy model conversion


class UserUpdate(BaseModel):
    """User profile update schema - all fields optional for partial updates."""
    first_name: Optional[str] = Field(None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(None, min_length=1, max_length=100)
    email: Optional[EmailStr] = None
    date_of_birth: Optional[str] = None  # DD/MM/YYYY from frontend
    height: Optional[float] = Field(None, gt=100, lt=250)
    weight: Optional[float] = Field(None, gt=30, lt=300)
    rugby_position: Optional[str] = None


# Cycle Schemas

class CycleSettingsResponse(BaseModel):
    """Menstrual cycle configuration returned to frontend."""
    cycle_length: int  # Days in full cycle
    period_length: int  # Days of menstruation

    class Config:
        from_attributes = True


class CycleSettingsUpdate(BaseModel):
    """Update cycle settings with realistic validation ranges."""
    cycle_length: int = Field(gt=21, lt=35)  # Typical range: 21-35 days
    period_length: int = Field(gt=2, lt=10)  # Typical range: 2-10 days


class LogPeriodDay(BaseModel):
    """Log a single period day - creates LoggedPeriodDay record."""
    date: str  # YYYY-MM-DD format (ISO standard)


class LoggedPeriodDayResponse(BaseModel):
    """Logged period day returned to frontend."""
    id: int
    date: date  # Converted to Python date object

    class Config:
        from_attributes = True


# Workout Schemas

class RunWorkoutCreate(BaseModel):
    """Create run workout - distance, duration, calculated pace."""
    date: str  # YYYY-MM-DD
    distance: float  # Kilometers
    duration: int    # Minutes (converted to HH:MM:SS in backend)
    pace: str        # Format: "5:30" (min:sec per km)


class GymExercise(BaseModel):
    """Single gym exercise with sets/reps/weight."""
    name: str  # Exercise name (e.g., "Squat", "Bench Press")
    sets: int
    reps: int
    weight: Optional[float] = None  # Kilograms (optional for bodyweight exercises)


class GymWorkoutCreate(BaseModel):
    """Create gym workout - list of exercises."""
    date: str  # YYYY-MM-DD
    exercises: List[GymExercise]  # Array of exercises


class WorkoutResponse(BaseModel):
    """Workout data returned to frontend (polymorphic: run or gym)."""
    id: int
    user_id: int
    date: date
    type: str  # "run" or "gym"

    # Run-specific fields (null for gym workouts)
    distance: Optional[float]
    duration: Optional[int]
    pace: Optional[str]

    # Gym-specific fields (null for run workouts)
    exercises: Optional[List[dict]]  # JSON array of exercises

    class Config:
        from_attributes = True


class RugbyEventCreate(BaseModel):
    """Create rugby event (training or match)."""
    date: str  # YYYY-MM-DD
    type: str  # "training" or "match"
    title: str  # Event name/description


class RugbyEventUpdate(BaseModel):
    """Update rugby event status (mark as skipped)."""
    is_skipped: bool  # True = skipped, False = completed


class RugbyEventResponse(BaseModel):
    """Rugby event data returned to frontend."""
    id: int
    date: date
    type: str  # "training" or "match"
    title: str
    is_skipped: bool  # Tracks completion status

    class Config:
        from_attributes = True


# Injury Schemas

class InjuryCreate(BaseModel):
    """Log new injury with severity and body part."""
    name: str  # Injury type (e.g., "ACL Tear", "Hamstring Strain")
    body_part: str  # Affected area (e.g., "Knee", "Ankle")
    date_occurred: str  # YYYY-MM-DD
    severity: str  # "mild", "moderate", or "severe"
    notes: Optional[str] = None  # Additional details


class InjuryUpdate(BaseModel):
    """Update injury status or recovery date."""
    status: Optional[str] = None  # "current" or "recovered"
    date_recovered: Optional[str] = None  # YYYY-MM-DD (set when recovered)
    notes: Optional[str] = None


class InjuryResponse(BaseModel):
    """Injury data returned to frontend."""
    id: int
    name: str
    body_part: str
    date_occurred: date
    date_recovered: Optional[date]  # Null if still injured
    status: str  # "current" or "recovered"
    severity: str  # "mild", "moderate", "severe"
    notes: Optional[str]

    class Config:
        from_attributes = True


# Emergency Contact Schemas

class EmergencyContactCreate(BaseModel):
    """Create emergency contact for safety features."""
    name: str = Field(min_length=1, max_length=255)
    relationship: str  # Relationship to user (e.g., "Parent", "Partner")
    phone_number: str = Field(min_length=10, max_length=20)  # International format supported


class EmergencyContactResponse(BaseModel):
    """Emergency contact data returned to frontend."""
    id: int
    name: str
    relationship: str
    phone_number: str

    class Config:
        from_attributes = True


# General Schemas

class ApiResponse(BaseModel):
    """
    Standard API response wrapper for consistent error/success handling.

    Usage:
        Success: ApiResponse(success=True, message="User created", data={...})
        Error: ApiResponse(success=False, error="Invalid email")
    """
    success: bool
    message: Optional[str] = None  # Success message
    data: Optional[dict] = None    # Response payload
    error: Optional[str] = None    # Error message