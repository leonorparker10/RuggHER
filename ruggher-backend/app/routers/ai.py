from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import Optional
import json

from app.database import get_db
from app.routers.auth import get_current_user
from app import models
from app.ai.gemini_generator import (
    generate_4week_workout_plan,
    adapt_workout_plan,
    generate_cycle_tips,
    generate_skip_message
)

router = APIRouter()


def calculate_cycle_phase(logged_days, cycle_settings):
    """Calculate current cycle phase from logged period days."""
    if not logged_days or not cycle_settings:
        return None

    sorted_days = sorted([d.date for d in logged_days], reverse=True)
    today = datetime.now().date()

    most_recent_period = None
    for i, day in enumerate(sorted_days):
        if i == 0 or (sorted_days[i-1] - day).days > 1:
            most_recent_period = day
            break

    if not most_recent_period:
        return None

    days_since_period = (today - most_recent_period).days
    cycle_day = (days_since_period % cycle_settings.cycle_length) + 1

    if cycle_day <= cycle_settings.period_length:
        phase = "Menstrual"
    elif cycle_day <= (cycle_settings.cycle_length - 14 - 2):
        phase = "Follicular"
    elif cycle_day <= (cycle_settings.cycle_length - 14 + 1):
        phase = "Ovulation"
    else:
        phase = "Luteal"

    return {"phase": phase, "dayInCycle": cycle_day}


def calculate_injury_risk(injuries, cycle_phase):
    """Calculate injury risk percentage."""
    current_injuries = [i for i in injuries if i.status == "current"]
    injury_risk = min(len(current_injuries) * 25, 80)

    hormonal_risk = 0
    if cycle_phase == "Menstrual":
        hormonal_risk = 45
    elif cycle_phase == "Follicular":
        hormonal_risk = 18
    elif cycle_phase == "Ovulation":
        hormonal_risk = 35
    elif cycle_phase == "Luteal":
        hormonal_risk = 38

    overall_risk = int((injury_risk + hormonal_risk) / 2)

    return {"overallRisk": overall_risk}


@router.post("/generate-plan")
async def generate_workout_plan(
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Generate new 4-week personalised workout plan."""

    user = db.query(models.User).filter(models.User.id == current_user["id"]).first()

    user_profile = {
        "first_name": user.first_name,
        "date_of_birth": user.date_of_birth.isoformat() if user.date_of_birth else None,
        "height": user.height,
        "weight": user.weight,
        "rugby_position": user.rugby_position
    }

    cycle_settings = db.query(models.CycleSettings).filter(
        models.CycleSettings.user_id == current_user["id"]
    ).first()

    logged_days = db.query(models.LoggedPeriodDay).filter(
        models.LoggedPeriodDay.user_id == current_user["id"]
    ).all()

    cycle_phase_data = calculate_cycle_phase(logged_days, cycle_settings) if cycle_settings else None
    cycle_phase = cycle_phase_data["phase"] if cycle_phase_data else None

    injuries = db.query(models.Injury).filter(
        models.Injury.user_id == current_user["id"]
    ).all()
    current_injuries = [{"name": i.name, "body_part": i.body_part} for i in injuries if i.status == "current"]

    injury_risk = calculate_injury_risk(injuries, cycle_phase)

    seven_days_ago = datetime.now() - timedelta(days=7)
    recent_workouts = db.query(models.Workout).filter(
        models.Workout.user_id == current_user["id"],
        models.Workout.date >= seven_days_ago.date()
    ).all()

    unavailable_days = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date >= datetime.now().date()
    ).all()
    unavailable_dates = [ud.date for ud in unavailable_days]

    plan = generate_4week_workout_plan(
        user_profile=user_profile,
        cycle_phase=cycle_phase,
        injury_risk=injury_risk["overallRisk"],
        recent_workouts=recent_workouts,
        current_injuries=current_injuries,
        unavailable_days=unavailable_dates
    )

    workout_plan = models.WorkoutPlan(
        user_id=current_user["id"],
        plan_data=json.dumps(plan)
    )
    db.add(workout_plan)
    db.commit()
    db.refresh(workout_plan)

    return {
        "plan_id": workout_plan.id,
        "created_at": workout_plan.created_at,
        "plan": plan
    }


@router.get("/current-plan")
async def get_current_plan(
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Get user's current workout plan."""

    plan = db.query(models.WorkoutPlan).filter(
        models.WorkoutPlan.user_id == current_user["id"]
    ).order_by(models.WorkoutPlan.created_at.desc()).first()

    if not plan:
        raise HTTPException(status_code=404, detail="No workout plan found")

    return {
        "plan_id": plan.id,
        "created_at": plan.created_at,
        "plan": json.loads(plan.plan_data)
    }


@router.post("/mark-unavailable")
async def mark_day_unavailable(
        date: str,
        reason: Optional[str] = None,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Mark a day as unavailable for training."""

    unavailable_day = models.UnavailableDay(
        user_id=current_user["id"],
        date=datetime.strptime(date, "%Y-%m-%d").date(),
        reason=reason
    )
    db.add(unavailable_day)
    db.commit()
    db.refresh(unavailable_day)

    return {
        "id": unavailable_day.id,
        "date": unavailable_day.date.isoformat(),
        "reason": unavailable_day.reason
    }


@router.delete("/unavailable/{date}")
async def remove_unavailable_day(
        date: str,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Remove unavailable day marking."""

    unavailable_day = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date == datetime.strptime(date, "%Y-%m-%d").date()
    ).first()

    if not unavailable_day:
        raise HTTPException(status_code=404, detail="Unavailable day not found")

    db.delete(unavailable_day)
    db.commit()

    return {"message": "Unavailable day removed"}


@router.get("/cycle-tips")
async def get_cycle_phase_tips(
        phase: str,
        current_user: dict = Depends(get_current_user)
):
    """Get AI-generated tips for current cycle phase."""

    tips = generate_cycle_tips(phase)
    return tips