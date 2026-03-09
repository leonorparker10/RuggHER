"""
Workouts Router - Manages run tracking, gym sessions, and rugby events.
"""

from fastapi import APIRouter, Depends, HTTPException, Header, BackgroundTasks
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import datetime, date
from jose import jwt, JWTError
import json
import os

from app.database import get_db
from app.models import Workout
from pydantic import BaseModel

from app.ai.gemini_generator import generate_skip_message
from app.models import CycleSettings, LoggedPeriodDay

router = APIRouter(prefix="/workouts", tags=["Workouts"])

SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = os.getenv("ALGORITHM", "HS256")

class RugbyEventCreate(BaseModel):
    date: str
    rugby_type: str
    time: Optional[str] = None
    location: Optional[str] = None
    opponent: Optional[str] = None
    notes: Optional[str] = None
    duration_minutes: Optional[int] = None
    warmup_time: Optional[str] = None
    kickoff_time: Optional[str] = None

class RunCreate(BaseModel):
    date: str
    distance: float
    duration: str
    notes: Optional[str] = None

class GymCreate(BaseModel):
    date: str
    exercises: List[dict]
    notes: Optional[str] = None

def get_current_user_id(authorization: str) -> int:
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
    try:
        parts = duration.split(':')
        if len(parts) == 3:
            hours, minutes, seconds = map(int, parts)
            total_seconds = hours * 3600 + minutes * 60 + seconds
        elif len(parts) == 2:
            minutes, seconds = map(int, parts)
            total_seconds = minutes * 60 + seconds
        else:
            return "N/A"
        pace_seconds = total_seconds / distance
        pace_minutes = int(pace_seconds // 60)
        pace_seconds = int(pace_seconds % 60)
        return f"{pace_minutes}:{pace_seconds:02d}"
    except:
        return "N/A"

@router.post("/runs")
def create_run(run_data: RunCreate, authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    user_id = get_current_user_id(authorization)
    pace = calculate_pace(run_data.distance, run_data.duration)
    workout_date = datetime.strptime(run_data.date, "%d/%m/%Y").date()
    new_run = Workout(
        user_id=user_id, type='run', date=workout_date,
        distance=run_data.distance, duration=run_data.duration,
        pace=pace, notes=run_data.notes, completed=False
    )
    db.add(new_run)
    db.commit()
    db.refresh(new_run)
    return {"id": new_run.id, "type": "run", "date": str(new_run.date),
            "distance": new_run.distance, "duration": new_run.duration,
            "pace": new_run.pace, "notes": new_run.notes, "completed": new_run.completed}

@router.post("/gym")
def create_gym_workout(gym_data: GymCreate, authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    user_id = get_current_user_id(authorization)
    workout_date = datetime.strptime(gym_data.date, "%d/%m/%Y").date()
    exercises_json = json.dumps(gym_data.exercises)
    new_gym = Workout(
        user_id=user_id, type='gym', date=workout_date,
        exercises=exercises_json, notes=gym_data.notes, completed=False
    )
    db.add(new_gym)
    db.commit()
    db.refresh(new_gym)
    return {"id": new_gym.id, "type": "gym", "date": str(new_gym.date),
            "exercises": json.loads(new_gym.exercises) if new_gym.exercises else [],
            "notes": new_gym.notes, "completed": new_gym.completed}

@router.post("/rugby-events")
def create_rugby_event(
        event_data: RugbyEventCreate,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Create rugby event and trigger AI plan regeneration."""
    user_id = get_current_user_id(authorization)
    event_date = datetime.strptime(event_data.date, "%d/%m/%Y").date()
    new_event = Workout(
        user_id=user_id, type='rugby', date=event_date, rugby_type=event_data.rugby_type,
        time=event_data.time, location=event_data.location, opponent=event_data.opponent,
        notes=event_data.notes, completed=False,
        duration_minutes=event_data.duration_minutes,
        warmup_time=event_data.warmup_time,
        kickoff_time=event_data.kickoff_time
    )
    db.add(new_event)
    db.commit()
    db.refresh(new_event)

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Rugby event added - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Rugby event regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {"id": new_event.id, "type": "rugby", "date": str(new_event.date),
            "rugby_type": new_event.rugby_type, "time": new_event.time,
            "location": new_event.location, "opponent": new_event.opponent,
            "notes": new_event.notes, "completed": new_event.completed,
            "duration_minutes": new_event.duration_minutes,
            "warmup_time": new_event.warmup_time,
            "kickoff_time": new_event.kickoff_time}

@router.get("/rugby-events")
def get_rugby_events(start_date: Optional[str] = None, end_date: Optional[str] = None,
                     authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    user_id = get_current_user_id(authorization)
    query = db.query(Workout).filter(Workout.user_id == user_id, Workout.type == 'rugby')
    if start_date:
        query = query.filter(Workout.date >= start_date)
    if end_date:
        query = query.filter(Workout.date <= end_date)
    events = query.order_by(Workout.date.asc()).all()
    return [{"id": e.id, "type": "rugby", "date": str(e.date), "rugby_type": e.rugby_type,
             "time": e.time, "location": e.location, "opponent": e.opponent,
             "notes": e.notes, "completed": e.completed,
             "duration_minutes": e.duration_minutes,
             "warmup_time": e.warmup_time,
             "kickoff_time": e.kickoff_time} for e in events]

@router.delete("/rugby-events/{event_id}")
def delete_rugby_event(
        event_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Delete rugby event and trigger AI plan regeneration."""
    user_id = get_current_user_id(authorization)
    event = db.query(Workout).filter(Workout.id == event_id, Workout.user_id == user_id, Workout.type == 'rugby').first()
    if not event:
        raise HTTPException(status_code=404, detail="Rugby event not found")

    db.delete(event)
    db.commit()

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Rugby event deleted - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Rugby event deletion regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {"success": True, "message": "Rugby event deleted"}

@router.get("/")
def get_workouts(start_date: Optional[str] = None, end_date: Optional[str] = None, type: Optional[str] = None,
                 authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    user_id = get_current_user_id(authorization)
    query = db.query(Workout).filter(Workout.user_id == user_id, Workout.type != 'rugby')
    if start_date:
        query = query.filter(Workout.date >= start_date)
    if end_date:
        query = query.filter(Workout.date <= end_date)
    if type:
        query = query.filter(Workout.type == type)
    workouts = query.order_by(Workout.date.desc()).all()
    result = []
    for w in workouts:
        data = {"id": w.id, "type": w.type, "date": str(w.date), "completed": w.completed, "notes": w.notes}
        if w.type == 'run':
            data.update({"distance": w.distance, "duration": w.duration, "pace": w.pace})
        elif w.type == 'gym':
            data.update({"exercises": json.loads(w.exercises) if w.exercises else []})
        result.append(data)
    return result

@router.put("/{workout_id}/complete")
def complete_workout(workout_id: int, authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    """Mark a workout as completed."""
    user_id = get_current_user_id(authorization)
    workout = db.query(Workout).filter(Workout.id == workout_id, Workout.user_id == user_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout not found")
    workout.completed = True
    workout.is_skipped = False
    db.commit()
    return {"success": True, "message": "Workout completed", "id": workout.id}


@router.put("/{workout_id}/skip")
def skip_workout(
        workout_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Skip a workout, trigger AI regeneration, and return supportive message."""
    user_id = get_current_user_id(authorization)
    workout = db.query(Workout).filter(Workout.id == workout_id, Workout.user_id == user_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout not found")

    workout.is_skipped = True
    workout.completed = False
    db.commit()

    # Get current cycle phase for context-aware skip message
    cycle_phase = "Not tracked"
    try:
        from app.routers.ai import calculate_cycle_phase
        cycle_settings = db.query(CycleSettings).filter(CycleSettings.user_id == user_id).first()
        logged_days = db.query(LoggedPeriodDay).filter(LoggedPeriodDay.user_id == user_id).all()
        phase_data = calculate_cycle_phase(logged_days, cycle_settings)
        if phase_data:
            cycle_phase = phase_data["phase"]
    except:
        pass

    # Generate supportive AI message
    try:
        message = generate_skip_message(workout.type, cycle_phase)
    except:
        message = "No worries! Rest is part of training. Your body will thank you."

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Workout skipped - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Workout skip regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {
        "success": True,
        "message": message,
        "id": workout.id,
        "skipped": True
    }


@router.put("/rugby-events/{event_id}/skip")
def skip_rugby_event(
        event_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Skip a rugby event and get supportive AI message."""
    user_id = get_current_user_id(authorization)
    event = db.query(Workout).filter(
        Workout.id == event_id, Workout.user_id == user_id, Workout.type == 'rugby'
    ).first()
    if not event:
        raise HTTPException(status_code=404, detail="Rugby event not found")

    event.is_skipped = True
    event.completed = False
    db.commit()

    # Generate supportive AI message
    try:
        message = generate_skip_message("rugby " + (event.rugby_type or "event"), "Not tracked")
    except:
        message = "No worries! Missing one session won't set you back. Focus on the next one."

    # Trigger AI regeneration in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Rugby event skipped - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Rugby skip regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {
        "success": True,
        "message": message,
        "id": event.id,
        "skipped": True
    }

@router.delete("/{workout_id}")
def delete_workout(
        workout_id: int,
        background_tasks: BackgroundTasks,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Delete workout and trigger AI regeneration check."""
    user_id = get_current_user_id(authorization)
    workout = db.query(Workout).filter(Workout.id == workout_id, Workout.user_id == user_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout not found")

    db.delete(workout)
    db.commit()

    # Trigger AI regeneration check in background
    def trigger_regen():
        from app.routers.ai import should_regenerate_plan
        from app.database import SessionLocal
        bg_db = SessionLocal()
        try:
            should_regen, reason = should_regenerate_plan(user_id, bg_db)
            if should_regen:
                print(f"✅ Workout deleted - AI regeneration needed: {reason}")
        except Exception as e:
            print(f"❌ Workout deletion regeneration check failed: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(trigger_regen)

    return {"success": True, "message": "Workout deleted"}