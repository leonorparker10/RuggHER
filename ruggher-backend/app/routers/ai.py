from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, date
from typing import Optional
import json
import os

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

    # Find the START of the most recent period cluster
    most_recent_period_start = sorted_days[0]
    for i in range(len(sorted_days) - 1):
        if (sorted_days[i] - sorted_days[i + 1]).days == 1:
            most_recent_period_start = sorted_days[i + 1]
        else:
            break

    days_since_period = (today - most_recent_period_start).days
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


def should_regenerate_plan(user_id: int, db: Session) -> tuple[bool, str]:
    """
    Check if AI plan should be regenerated based on user activity.
    Returns (should_regenerate, reason)
    """
    reasons = []

    # Check 1: Recent injuries (last 7 days)
    week_ago = datetime.utcnow() - timedelta(days=7)
    recent_injuries = db.query(models.Injury).filter(
        models.Injury.user_id == user_id,
        models.Injury.date_occurred >= week_ago.date(),
        models.Injury.status == 'current'
    ).count()

    if recent_injuries > 0:
        reasons.append("new injury")

    # Check 2: Skipped workouts (2+ skips in last 7 days)
    recent_skips = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.date >= week_ago.date(),
        models.Workout.is_skipped == True
    ).count()

    if recent_skips >= 2:
        reasons.append(f"{recent_skips} skipped workouts")

    # Check 3: Newly marked unavailable days (last 3 days)
    three_days_ago = datetime.utcnow() - timedelta(days=3)
    recent_unavailable = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == user_id,
        models.UnavailableDay.created_at >= three_days_ago
    ).count()

    if recent_unavailable > 0:
        reasons.append("unavailable days")

    should_regenerate = len(reasons) > 0
    reason_text = ", ".join(reasons) if reasons else ""

    return should_regenerate, reason_text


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

    # Get upcoming rugby events (next 28 days)
    four_weeks_ahead = datetime.now().date() + timedelta(days=28)
    rugby_events = db.query(models.RugbyEvent).filter(
        models.RugbyEvent.user_id == current_user["id"],
        models.RugbyEvent.date >= datetime.now().date(),
        models.RugbyEvent.date <= four_weeks_ahead
    ).all()

    rugby_schedule = [
        {
            'date': str(event.date),
            'rugby_type': event.rugby_type,
            'time': event.time,
            'location': event.location
        }
        for event in rugby_events
    ]

    plan = generate_4week_workout_plan(
        user_profile=user_profile,
        cycle_phase=cycle_phase,
        injury_risk=injury_risk["overallRisk"],
        recent_workouts=recent_workouts,
        current_injuries=current_injuries,
        unavailable_days=unavailable_dates,
        rugby_events=rugby_schedule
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


@router.post("/regenerate-plan")
async def regenerate_workout_plan(
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """
    Regenerate AI workout plan with updated context.
    Called automatically when significant changes occur.
    """
    user_id = current_user["id"]

    # Check if regeneration is needed
    should_regen, reason = should_regenerate_plan(user_id, db)

    if not should_regen:
        return {
            "regenerated": False,
            "message": "No regeneration needed"
        }

    # Get user profile
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Calculate age
    today = date.today()
    age = today.year - user.date_of_birth.year - (
            (today.month, today.day) < (user.date_of_birth.month, user.date_of_birth.day)
    )

    # Get cycle phase
    cycle_settings = db.query(models.CycleSettings).filter(
        models.CycleSettings.user_id == user_id
    ).first()

    logged_days = db.query(models.LoggedPeriodDay).filter(
        models.LoggedPeriodDay.user_id == user_id
    ).order_by(models.LoggedPeriodDay.date.desc()).all()

    cycle_phase_data = calculate_cycle_phase(logged_days, cycle_settings) if cycle_settings else None
    cycle_phase = cycle_phase_data["phase"] if cycle_phase_data else None

    # Get recent workouts (last 14 days)
    two_weeks_ago = datetime.utcnow() - timedelta(days=14)
    recent_workouts = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.date >= two_weeks_ago.date()
    ).all()

    recent_workouts_data = [
        {
            'type': w.type,
            'date': str(w.date),
            'completed': w.is_completed,
            'skipped': w.is_skipped
        }
        for w in recent_workouts
    ]

    # Get current injuries
    current_injuries = db.query(models.Injury).filter(
        models.Injury.user_id == user_id,
        models.Injury.status == 'current'
    ).all()

    injuries_data = [
        {
            'name': inj.name,
            'body_part': inj.body_part,
            'severity': inj.severity
        }
        for inj in current_injuries
    ]

    # Calculate injury risk
    injury_risk = calculate_injury_risk(current_injuries, cycle_phase)

    # Get unavailable days (future only)
    unavailable_days = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == user_id,
        models.UnavailableDay.date >= today
    ).all()

    unavailable_dates = [str(day.date) for day in unavailable_days]

    # Get upcoming rugby events (next 28 days)
    four_weeks_ahead = today + timedelta(days=28)
    rugby_events = db.query(models.RugbyEvent).filter(
        models.RugbyEvent.user_id == user_id,
        models.RugbyEvent.date >= today,
        models.RugbyEvent.date <= four_weeks_ahead
    ).all()

    rugby_schedule = [
        {
            'date': str(event.date),
            'rugby_type': event.rugby_type,
            'time': event.time,
            'location': event.location
        }
        for event in rugby_events
    ]

    # Build user profile
    user_profile = {
        'age': age,
        'height': user.height,
        'weight': user.weight,
        'position': user.rugby_position,
    }

    # Generate new plan
    try:
        plan_data = generate_4week_workout_plan(
            user_profile=user_profile,
            cycle_phase=cycle_phase,
            injury_risk=injury_risk["overallRisk"],
            recent_workouts=recent_workouts_data,
            current_injuries=injuries_data,
            unavailable_days=unavailable_dates,
            rugby_events=rugby_schedule
        )

        # Delete old plan
        old_plan = db.query(models.WorkoutPlan).filter(
            models.WorkoutPlan.user_id == user_id
        ).first()
        if old_plan:
            db.delete(old_plan)

        # Save new plan
        new_plan = models.WorkoutPlan(
            user_id=user_id,
            plan_data=json.dumps(plan_data)
        )
        db.add(new_plan)
        db.commit()

        return {
            "regenerated": True,
            "reason": reason,
            "message": f"Your workout plan has been adapted based on {reason}",
            "plan": plan_data
        }

    except Exception as e:
        print(f"Error regenerating plan: {e}")
        raise HTTPException(status_code=500, detail="Failed to regenerate plan")


@router.post("/mark-unavailable")
async def mark_day_unavailable(
        request: dict,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Mark a day as unavailable"""
    date_str = request.get("date")
    reason = request.get("reason", "Unavailable")

    if not date_str:
        raise HTTPException(status_code=400, detail="Date is required")

    existing = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date == date_str
    ).first()

    if existing:
        existing.reason = reason
        db.commit()
        return {"message": "Day updated", "date": date_str, "reason": reason}

    unavailable_day = models.UnavailableDay(
        user_id=current_user["id"],
        date=date_str,
        reason=reason
    )
    db.add(unavailable_day)
    db.commit()

    return {"message": "Day marked as unavailable", "date": date_str, "reason": reason}


@router.delete("/unavailable/{date}")
async def remove_day_unavailable(
        date: str,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Remove unavailable status"""
    unavailable_day = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date == date
    ).first()

    if not unavailable_day:
        raise HTTPException(status_code=404, detail="Day not found")

    db.delete(unavailable_day)
    db.commit()

    return {"message": "Day marked as available", "date": date}


@router.get("/unavailable")
async def get_unavailable_days(
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Get all unavailable days for the current user"""
    unavailable_days = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"]
    ).all()
    return [{"date": str(day.date), "reason": day.reason} for day in unavailable_days]


@router.get("/cycle-tips")
async def get_cycle_phase_tips(
        phase: str,
        current_user: dict = Depends(get_current_user)
):
    """Get AI-generated tips for current cycle phase."""
    tips = generate_cycle_tips(phase)
    return tips