"""
Workouts Router - Manages run tracking, gym sessions, and rugby events.

Endpoints:
RUNS:
- POST /workouts/runs - Create run with auto-pace calculation
- PUT /workouts/runs/{id} - Update run (recalculates pace)

GYM:
- POST /workouts/gym - Create gym session with exercises
- PUT /workouts/gym/{id} - Update gym session

RUGBY EVENTS:
- POST /workouts/rugby-events - Create training/match event
- GET /workouts/rugby-events - Get events by date range
- PUT /workouts/rugby-events/{id} - Update event
- DELETE /workouts/rugby-events/{id} - Delete event

GENERAL:
- GET /workouts - Get all workouts by date range and type
- DELETE /workouts/{id} - Delete any workout
- PUT /workouts/{id}/complete - Mark workout complete/incomplete

Data Used For:
- Training load calculation (10% rule for injury risk)
- Workout history on HomeScreen
- Weekly workout count metrics
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import datetime, date
from jose import jwt, JWTError
import json
import os

from app.database import get_db
from app.models import Workout

router = APIRouter(prefix="/workouts", tags=["Workouts"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = os.getenv("ALGORITHM", "HS256")


def get_current_user_id(authorization: str) -> int:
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


def calculate_pace(distance: float, duration: str) -> str:
    """
    Calculate running pace in min/km from distance and duration.

    Formula: pace = total_time / distance

    Args:
        distance: Distance in kilometers (e.g., 5.0, 10.2)
        duration: Time in HH:MM:SS or MM:SS format (e.g., "1:23:45", "45:30")

    Returns:
        Pace string in M:SS format (e.g., "5:30" = 5 minutes 30 seconds per km)
        Returns "N/A" if calculation fails

    Example:
        calculate_pace(5.0, "25:00") → "5:00" (5km in 25 minutes = 5 min/km pace)
    """
    try:
        # Parse duration string to total seconds
        parts = duration.split(':')
        if len(parts) == 3:  # HH:MM:SS format
            hours, minutes, seconds = map(int, parts)
            total_seconds = hours * 3600 + minutes * 60 + seconds
        elif len(parts) == 2:  # MM:SS format
            minutes, seconds = map(int, parts)
            total_seconds = minutes * 60 + seconds
        else:
            return "N/A"

        # Calculate pace: total seconds divided by distance = seconds per km
        pace_seconds = total_seconds / distance
        pace_minutes = int(pace_seconds // 60)
        pace_seconds = int(pace_seconds % 60)

        # Format as M:SS (e.g., "5:30")
        return f"{pace_minutes}:{pace_seconds:02d}"
    except:
        return "N/A"


# Run Endpoints

@router.post("/runs")
def create_run(
        date: str,
        distance: float,
        duration: str,
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Create a new run workout with automatic pace calculation.
    Pace is calculated from distance (km) and duration (HH:MM:SS or MM:SS).
    """
    user_id = get_current_user_id(authorization)

    # Auto-calculate pace from distance and duration
    pace = calculate_pace(distance, duration)

    # Parse date from YYYY-MM-DD format
    workout_date = datetime.strptime(date, "%Y-%m-%d").date()

    new_run = Workout(
        user_id=user_id,
        type='run',
        date=workout_date,
        distance=distance,
        duration=duration,
        pace=pace,
        notes=notes,
        completed=False
    )

    db.add(new_run)
    db.commit()
    db.refresh(new_run)

    return {
        "id": new_run.id,
        "type": "run",
        "date": str(new_run.date),
        "distance": new_run.distance,
        "duration": new_run.duration,
        "pace": new_run.pace,
        "notes": new_run.notes,
        "completed": new_run.completed
    }


@router.put("/runs/{workout_id}")
def update_run(
        workout_id: int,
        date: Optional[str] = None,
        distance: Optional[float] = None,
        duration: Optional[str] = None,
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update a run workout (partial updates supported).
    Automatically recalculates pace if distance or duration changes.
    """
    user_id = get_current_user_id(authorization)

    # Find run (ensures user owns this workout)
    workout = db.query(Workout).filter(
        Workout.id == workout_id,
        Workout.user_id == user_id,
        Workout.type == 'run'
    ).first()

    if not workout:
        raise HTTPException(status_code=404, detail="Run not found")

    # Update fields if provided
    if date:
        workout.date = datetime.strptime(date, "%Y-%m-%d").date()
    if distance is not None:
        workout.distance = distance
    if duration:
        workout.duration = duration
    if notes is not None:
        workout.notes = notes

    # Recalculate pace if distance or duration changed
    if distance is not None or duration:
        workout.pace = calculate_pace(
            workout.distance,
            workout.duration
        )

    db.commit()
    db.refresh(workout)

    return {
        "id": workout.id,
        "type": "run",
        "date": str(workout.date),
        "distance": workout.distance,
        "duration": workout.duration,
        "pace": workout.pace,
        "notes": workout.notes,
        "completed": workout.completed
    }


# Gym Endpoints

@router.post("/gym")
def create_gym_workout(
        date: str,
        exercises: str,  # JSON string: [{"name": "...", "sets": [...], "reps": ..., "weight": ...}]
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Create a new gym workout session.
    Exercises are stored as JSON string containing array of exercises.
    """
    user_id = get_current_user_id(authorization)

    # Parse date from YYYY-MM-DD format
    workout_date = datetime.strptime(date, "%Y-%m-%d").date()

    new_gym = Workout(
        user_id=user_id,
        type='gym',
        date=workout_date,
        exercises=exercises,
        notes=notes,
        completed=False
    )

    db.add(new_gym)
    db.commit()
    db.refresh(new_gym)

    return {
        "id": new_gym.id,
        "type": "gym",
        "date": str(new_gym.date),
        "exercises": json.loads(new_gym.exercises) if new_gym.exercises else [],
        "notes": new_gym.notes,
        "completed": new_gym.completed
    }


@router.put("/gym/{workout_id}")
def update_gym_workout(
        workout_id: int,
        date: Optional[str] = None,
        exercises: Optional[str] = None,
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update a gym workout (partial updates supported).
    """
    user_id = get_current_user_id(authorization)

    # Find gym workout (ensures user owns this workout)
    workout = db.query(Workout).filter(
        Workout.id == workout_id,
        Workout.user_id == user_id,
        Workout.type == 'gym'
    ).first()

    if not workout:
        raise HTTPException(status_code=404, detail="Gym workout not found")

    # Update fields if provided
    if date:
        workout.date = datetime.strptime(date, "%Y-%m-%d").date()
    if exercises:
        workout.exercises = exercises
    if notes is not None:
        workout.notes = notes

    db.commit()
    db.refresh(workout)

    return {
        "id": workout.id,
        "type": "gym",
        "date": str(workout.date),
        "exercises": json.loads(workout.exercises) if workout.exercises else [],
        "notes": workout.notes,
        "completed": workout.completed
    }


# Rugby Event Endpoints

@router.post("/rugby-events")
def create_rugby_event(
        date: str,
        rugby_type: str,  # 'training' or 'match'
        time: Optional[str] = None,
        location: Optional[str] = None,
        opponent: Optional[str] = None,
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Create a new rugby event (training session or match).
    Types: 'training' for team practice, 'match' for competitive games.
    """
    user_id = get_current_user_id(authorization)

    # Parse date from YYYY-MM-DD format
    event_date = datetime.strptime(date, "%Y-%m-%d").date()

    new_event = Workout(
        user_id=user_id,
        type='rugby',
        date=event_date,
        rugby_type=rugby_type,
        time=time,
        location=location,
        opponent=opponent,
        notes=notes,
        completed=False
    )

    db.add(new_event)
    db.commit()
    db.refresh(new_event)

    return {
        "id": new_event.id,
        "type": "rugby",
        "date": str(new_event.date),
        "rugby_type": new_event.rugby_type,
        "time": new_event.time,
        "location": new_event.location,
        "opponent": new_event.opponent,
        "notes": new_event.notes,
        "completed": new_event.completed
    }


@router.get("/rugby-events")
def get_rugby_events(
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get rugby events within a date range (sorted chronologically).
    Used by HomeScreen to display next upcoming event.
    """
    user_id = get_current_user_id(authorization)

    # Build query with optional date filters
    query = db.query(Workout).filter(
        Workout.user_id == user_id,
        Workout.type == 'rugby'
    )

    if start_date:
        query = query.filter(Workout.date >= start_date)
    if end_date:
        query = query.filter(Workout.date <= end_date)

    # Sort by date ascending (earliest first)
    events = query.order_by(Workout.date.asc()).all()

    return [
        {
            "id": event.id,
            "type": "rugby",
            "date": str(event.date),
            "rugby_type": event.rugby_type,
            "time": event.time,
            "location": event.location,
            "opponent": event.opponent,
            "notes": event.notes,
            "completed": event.completed
        }
        for event in events
    ]


@router.put("/rugby-events/{event_id}")
def update_rugby_event(
        event_id: int,
        date: Optional[str] = None,
        rugby_type: Optional[str] = None,
        time: Optional[str] = None,
        location: Optional[str] = None,
        opponent: Optional[str] = None,
        notes: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update a rugby event (partial updates supported).
    """
    user_id = get_current_user_id(authorization)

    # Find event (ensures user owns this event)
    event = db.query(Workout).filter(
        Workout.id == event_id,
        Workout.user_id == user_id,
        Workout.type == 'rugby'
    ).first()

    if not event:
        raise HTTPException(status_code=404, detail="Rugby event not found")

    # Update fields if provided
    if date:
        event.date = datetime.strptime(date, "%Y-%m-%d").date()
    if rugby_type:
        event.rugby_type = rugby_type
    if time is not None:
        event.time = time
    if location is not None:
        event.location = location
    if opponent is not None:
        event.opponent = opponent
    if notes is not None:
        event.notes = notes

    db.commit()
    db.refresh(event)

    return {
        "id": event.id,
        "type": "rugby",
        "date": str(event.date),
        "rugby_type": event.rugby_type,
        "time": event.time,
        "location": event.location,
        "opponent": event.opponent,
        "notes": event.notes,
        "completed": event.completed
    }


@router.delete("/rugby-events/{event_id}")
def delete_rugby_event(
        event_id: int,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Permanently delete a rugby event.
    """
    user_id = get_current_user_id(authorization)

    # Find event (ensures user owns this event)
    event = db.query(Workout).filter(
        Workout.id == event_id,
        Workout.user_id == user_id,
        Workout.type == 'rugby'
    ).first()

    if not event:
        raise HTTPException(status_code=404, detail="Rugby event not found")

    db.delete(event)
    db.commit()

    return {"success": True, "message": "Rugby event deleted"}


# General Workout Endpoints

@router.get("/")
def get_workouts(
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        type: Optional[str] = None,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get all workouts with optional filters (date range and type).

    Returns unified format with type-specific fields:
    - Runs include: distance, duration, pace
    - Gym includes: exercises (parsed from JSON)
    - Rugby includes: rugby_type, time, location, opponent
    """
    user_id = get_current_user_id(authorization)

    # Build query with optional filters
    query = db.query(Workout).filter(Workout.user_id == user_id)

    if start_date:
        query = query.filter(Workout.date >= start_date)
    if end_date:
        query = query.filter(Workout.date <= end_date)
    if type:
        query = query.filter(Workout.type == type)

    # Sort by date descending (newest first)
    workouts = query.order_by(Workout.date.desc()).all()

    # Build response with type-specific fields
    result = []
    for workout in workouts:
        workout_data = {
            "id": workout.id,
            "type": workout.type,
            "date": str(workout.date),
            "completed": workout.completed,
            "notes": workout.notes
        }

        # Add type-specific fields
        if workout.type == 'run':
            workout_data.update({
                "distance": workout.distance,
                "duration": workout.duration,
                "pace": workout.pace
            })
        elif workout.type == 'gym':
            workout_data.update({
                "exercises": json.loads(workout.exercises) if workout.exercises else []
            })
        elif workout.type == 'rugby':
            workout_data.update({
                "rugby_type": workout.rugby_type,
                "time": workout.time,
                "location": workout.location,
                "opponent": workout.opponent
            })

        result.append(workout_data)

    return result


@router.delete("/{workout_id}")
def delete_workout(
        workout_id: int,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Delete any workout (run, gym, or rugby event).
    """
    user_id = get_current_user_id(authorization)

    # Find workout (ensures user owns this workout)
    workout = db.query(Workout).filter(
        Workout.id == workout_id,
        Workout.user_id == user_id
    ).first()

    if not workout:
        raise HTTPException(status_code=404, detail="Workout not found")

    db.delete(workout)
    db.commit()

    return {"success": True, "message": "Workout deleted"}


@router.put("/{workout_id}/complete")
def mark_workout_complete(
        workout_id: int,
        completed: bool,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Mark a workout as completed or incomplete.
    Used for skip/complete functionality in WorkoutScreen.
    """
    user_id = get_current_user_id(authorization)

    # Find workout (ensures user owns this workout)
    workout = db.query(Workout).filter(
        Workout.id == workout_id,
        Workout.user_id == user_id
    ).first()

    if not workout:
        raise HTTPException(status_code=404, detail="Workout not found")

    workout.completed = completed
    db.commit()

    return {"success": True, "completed": workout.completed}