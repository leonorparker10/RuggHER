from fastapi import APIRouter, Depends, HTTPException, Header, BackgroundTasks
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

def calculate_actual_period_length(logged_days):
    """Calculate actual logged period length from consecutive days."""
    if not logged_days:
        return 5

    sorted_days = sorted([d.date for d in logged_days], reverse=True)
    if not sorted_days:
        return 5

    count = 1
    for i in range(len(sorted_days) - 1):
        days_between = (sorted_days[i] - sorted_days[i + 1]).days
        if days_between > 2:
            break
        if days_between == 1:
            count += 1

    return count

def calculate_cycle_phase(logged_days, cycle_settings):
    """
    Calculate current cycle phase from logged period days.
    Matches frontend cycleHelpers.ts logic exactly.
    """
    if not logged_days or not cycle_settings:
        return None

    sorted_days = sorted([d.date for d in logged_days], reverse=True)
    if not sorted_days:
        return None

    today = datetime.now().date()

    period_start = sorted_days[0]
    for i in range(len(sorted_days) - 1):
        days_between = (sorted_days[i] - sorted_days[i + 1]).days
        if days_between > 2:
            period_start = sorted_days[i]
            break
        period_start = sorted_days[i + 1]

    actual_period_length = 1
    for i in range(len(sorted_days) - 1):
        days_between = (sorted_days[i] - sorted_days[i + 1]).days
        if days_between > 2:
            break
        if days_between == 1:
            actual_period_length += 1

    days_since_start = (today - period_start).days
    cycle_length = cycle_settings.cycle_length
    cycle_day = (days_since_start % cycle_length) + 1

    ovulation_day = cycle_length - 14
    ovulation_start = ovulation_day - 1
    ovulation_end = ovulation_day + 1

    if cycle_day >= 1 and cycle_day <= actual_period_length:
        phase = "Menstrual"
    elif cycle_day >= ovulation_start and cycle_day <= ovulation_end:
        phase = "Ovulation"
    elif cycle_day > ovulation_end:
        phase = "Luteal"
    else:
        phase = "Follicular"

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


def should_regenerate_plan(user_id: int, db: Session) -> tuple:
    """Check if AI plan should be regenerated based on changes since last plan."""
    reasons = []

    current_plan = db.query(models.WorkoutPlan).filter(
        models.WorkoutPlan.user_id == user_id
    ).order_by(models.WorkoutPlan.created_at.desc()).first()

    if not current_plan:
        return True, "no existing plan"

    plan_created = current_plan.created_at

    current_injuries = db.query(models.Injury).filter(
        models.Injury.user_id == user_id,
        models.Injury.status == 'current'
    ).all()

    try:
        plan_data = json.loads(current_plan.plan_data)
        plan_injuries = plan_data.get("injuries_at_generation", [])
        current_injury_names = [i.name for i in current_injuries]
        if set(current_injury_names) != set(plan_injuries):
            reasons.append("injury changes")
    except:
        if len(current_injuries) > 0:
            reasons.append("new injury")

    recent_recoveries = db.query(models.Injury).filter(
        models.Injury.user_id == user_id,
        models.Injury.status == 'recovered',
        models.Injury.date_recovered >= plan_created.date()
    ).count()

    if recent_recoveries > 0:
        reasons.append("injury recovery")

    recent_skips = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.date >= plan_created.date(),
        models.Workout.is_skipped == True
    ).count()

    if recent_skips >= 2:
        reasons.append(f"{recent_skips} skipped workouts")

    recent_unavailable = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == user_id,
        models.UnavailableDay.created_at >= plan_created
    ).count()

    if recent_unavailable > 0:
        reasons.append("schedule changes")

    four_weeks_ahead = datetime.now().date() + timedelta(days=28)
    current_rugby_events = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.type == 'rugby',
        models.Workout.date >= datetime.now().date(),
        models.Workout.date <= four_weeks_ahead
    ).all()

    try:
        plan_data = json.loads(current_plan.plan_data)
        plan_rugby_events = plan_data.get("rugby_events_at_generation", [])
        current_rugby_dates = [str(event.date) for event in current_rugby_events]

        if set(current_rugby_dates) != set(plan_rugby_events):
            reasons.append("rugby schedule changed")
    except:
        if len(current_rugby_events) > 0:
            reasons.append("rugby events added")

    cycle_settings = db.query(models.CycleSettings).filter(
        models.CycleSettings.user_id == user_id
    ).first()

    logged_days = db.query(models.LoggedPeriodDay).filter(
        models.LoggedPeriodDay.user_id == user_id
    ).order_by(models.LoggedPeriodDay.date.desc()).all()

    current_phase_data = calculate_cycle_phase(logged_days, cycle_settings)
    current_phase = current_phase_data["phase"] if current_phase_data else None

    try:
        plan_data = json.loads(current_plan.plan_data)
        plan_phase = plan_data.get("cycle_phase_at_generation")
        if plan_phase and current_phase and plan_phase != current_phase:
            reasons.append(f"cycle phase changed to {current_phase}")
    except:
        pass

    plan_age = datetime.utcnow() - current_plan.created_at
    if plan_age.days >= 7:
        reasons.append("weekly plan refresh")

    should_regenerate = len(reasons) > 0
    reason_text = ", ".join(reasons) if reasons else ""

    return should_regenerate, reason_text


@router.post("/generate-plan")
async def generate_workout_plan(
        request: dict = None,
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
    current_cycle_day = cycle_phase_data["dayInCycle"] if cycle_phase_data else 1
    actual_period_length = calculate_actual_period_length(logged_days) if logged_days else (cycle_settings.period_length if cycle_settings else 5)

    injuries = db.query(models.Injury).filter(
        models.Injury.user_id == current_user["id"]
    ).all()
    current_injuries = [{"name": i.name, "body_part": i.body_part} for i in injuries if i.status == "current"]

    injury_risk = calculate_injury_risk(injuries, cycle_phase)

    seven_days_ago = datetime.now() - timedelta(days=7)
    recent_workouts_raw = db.query(models.Workout).filter(
        models.Workout.user_id == current_user["id"],
        models.Workout.date >= seven_days_ago.date()
    ).all()

    recent_workouts = [
        {
            'type': w.type,
            'date': str(w.date),
            'completed': w.completed,
            'skipped': w.is_skipped
        }
        for w in recent_workouts_raw
    ]

    unavailable_days = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date >= datetime.now().date()
    ).all()
    unavailable_dates = [ud.date for ud in unavailable_days]

    four_weeks_ahead = datetime.now().date() + timedelta(days=28)
    rugby_events = db.query(models.Workout).filter(
        models.Workout.user_id == current_user["id"],
        models.Workout.type == 'rugby',
        models.Workout.date >= datetime.now().date(),
        models.Workout.date <= four_weeks_ahead
    ).all()

    rugby_schedule = [
        {
            'date': str(event.date),
            'rugby_type': event.rugby_type or 'Training',
            'time': event.time,
            'location': event.location
        }
        for event in rugby_events
    ]

    health_data = None
    if request and isinstance(request, dict):
        health_data = request.get('health_data')

    plan = generate_4week_workout_plan(
        user_profile=user_profile,
        cycle_phase=cycle_phase,
        current_cycle_day=current_cycle_day,
        cycle_length=cycle_settings.cycle_length if cycle_settings else 28,
        period_length=actual_period_length,
        injury_risk=injury_risk["overallRisk"],
        recent_workouts=recent_workouts,
        current_injuries=current_injuries,
        unavailable_days=unavailable_dates,
        rugby_events=rugby_schedule,
        health_data=health_data
    )

    plan["cycle_phase_at_generation"] = cycle_phase
    plan["injuries_at_generation"] = [i["name"] for i in current_injuries]
    plan["rugby_events_at_generation"] = [str(event.date) for event in rugby_events]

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
        background_tasks: BackgroundTasks,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Get user's current workout plan. Auto-generates if no plan exists."""
    user_id = current_user["id"]

    plan = db.query(models.WorkoutPlan).filter(
        models.WorkoutPlan.user_id == user_id
    ).order_by(models.WorkoutPlan.created_at.desc()).first()

    if not plan:
        def generate_initial_plan():
            from app.database import SessionLocal
            bg_db = SessionLocal()
            try:
                user = bg_db.query(models.User).filter(models.User.id == user_id).first()
                if not user:
                    print(f"User {user_id} not found")
                    return

                cycle_settings = bg_db.query(models.CycleSettings).filter(
                    models.CycleSettings.user_id == user_id
                ).first()

                logged_days = bg_db.query(models.LoggedPeriodDay).filter(
                    models.LoggedPeriodDay.user_id == user_id
                ).all()

                cycle_phase_data = calculate_cycle_phase(logged_days, cycle_settings) if cycle_settings else None
                cycle_phase = cycle_phase_data["phase"] if cycle_phase_data else None
                current_cycle_day = cycle_phase_data["dayInCycle"] if cycle_phase_data else 1
                actual_period_length = calculate_actual_period_length(logged_days) if logged_days else (cycle_settings.period_length if cycle_settings else 5)

                injuries = bg_db.query(models.Injury).filter(
                    models.Injury.user_id == user_id
                ).all()
                current_injuries = [{"name": i.name, "body_part": i.body_part} for i in injuries if i.status == "current"]

                injury_risk = calculate_injury_risk(injuries, cycle_phase)

                seven_days_ago = datetime.now() - timedelta(days=7)
                recent_workouts_raw = bg_db.query(models.Workout).filter(
                    models.Workout.user_id == user_id,
                    models.Workout.date >= seven_days_ago.date()
                ).all()

                recent_workouts = [
                    {
                        'type': w.type,
                        'date': str(w.date),
                        'completed': w.completed,
                        'skipped': w.is_skipped
                    }
                    for w in recent_workouts_raw
                ]

                unavailable_days = bg_db.query(models.UnavailableDay).filter(
                    models.UnavailableDay.user_id == user_id,
                    models.UnavailableDay.date >= datetime.now().date()
                ).all()
                unavailable_dates = [ud.date for ud in unavailable_days]

                four_weeks_ahead = datetime.now().date() + timedelta(days=28)
                rugby_events = bg_db.query(models.Workout).filter(
                    models.Workout.user_id == user_id,
                    models.Workout.type == 'rugby',
                    models.Workout.date >= datetime.now().date(),
                    models.Workout.date <= four_weeks_ahead
                ).all()

                rugby_schedule = [
                    {
                        'date': str(event.date),
                        'rugby_type': event.rugby_type or 'Training',
                        'time': event.time,
                        'location': event.location
                    }
                    for event in rugby_events
                ]

                user_profile = {
                    "first_name": user.first_name,
                    "date_of_birth": user.date_of_birth.isoformat() if user.date_of_birth else None,
                    "height": user.height,
                    "weight": user.weight,
                    "rugby_position": user.rugby_position
                }

                print(f"Generating initial plan for user {user_id}...")
                plan_data = generate_4week_workout_plan(
                    user_profile=user_profile,
                    cycle_phase=cycle_phase,
                    current_cycle_day=current_cycle_day,
                    cycle_length=cycle_settings.cycle_length if cycle_settings else 28,
                    period_length=actual_period_length,
                    injury_risk=injury_risk["overallRisk"],
                    recent_workouts=recent_workouts,
                    current_injuries=current_injuries,
                    unavailable_days=unavailable_dates,
                    rugby_events=rugby_schedule,
                    health_data=None
                )

                if plan_data.get("weeks") and any(week.get("days") for week in plan_data["weeks"]):
                    plan_data["cycle_phase_at_generation"] = cycle_phase
                    plan_data["injuries_at_generation"] = [i["name"] for i in current_injuries]
                    plan_data["rugby_events_at_generation"] = [str(event.date) for event in rugby_events]

                    new_plan = models.WorkoutPlan(
                        user_id=user_id,
                        plan_data=json.dumps(plan_data)
                    )
                    bg_db.add(new_plan)
                    bg_db.commit()
                    print(f"Initial plan generated for user {user_id}")
                else:
                    print(f"Generated plan was empty for user {user_id}")
            except Exception as e:
                print(f"Error generating initial plan for user {user_id}: {e}")
            finally:
                bg_db.close()

        background_tasks.add_task(generate_initial_plan)

        return {
            "plan_id": None,
            "created_at": None,
            "plan": {"weeks": [], "overall_focus": "Generating your personalised plan..."},
            "needs_regeneration": False,
            "generating": True
        }

    should_regen, reason = should_regenerate_plan(user_id, db)

    response = {
        "plan_id": plan.id,
        "created_at": plan.created_at,
        "plan": json.loads(plan.plan_data),
        "needs_regeneration": should_regen,
    }

    if should_regen:
        response["regeneration_reason"] = reason

    return response


@router.post("/regenerate-plan")
async def regenerate_workout_plan(
        background_tasks: BackgroundTasks,
        request: dict = None,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Regenerate AI workout plan with updated context."""
    user_id = current_user["id"]

    should_regen, reason = should_regenerate_plan(user_id, db)

    if not should_regen:
        return {
            "regenerated": False,
            "message": "No regeneration needed"
        }

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    today = date.today()
    age = today.year - user.date_of_birth.year - (
            (today.month, today.day) < (user.date_of_birth.month, user.date_of_birth.day)
    )

    cycle_settings = db.query(models.CycleSettings).filter(
        models.CycleSettings.user_id == user_id
    ).first()

    logged_days = db.query(models.LoggedPeriodDay).filter(
        models.LoggedPeriodDay.user_id == user_id
    ).order_by(models.LoggedPeriodDay.date.desc()).all()

    cycle_phase_data = calculate_cycle_phase(logged_days, cycle_settings) if cycle_settings else None
    cycle_phase = cycle_phase_data["phase"] if cycle_phase_data else None
    current_cycle_day = cycle_phase_data["dayInCycle"] if cycle_phase_data else 1
    actual_period_length = calculate_actual_period_length(logged_days) if logged_days else (cycle_settings.period_length if cycle_settings else 5)

    two_weeks_ago = datetime.utcnow() - timedelta(days=14)
    recent_workouts = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.date >= two_weeks_ago.date()
    ).all()

    recent_workouts_data = [
        {
            'type': w.type,
            'date': str(w.date),
            'completed': w.completed,
            'skipped': w.is_skipped
        }
        for w in recent_workouts
    ]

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

    injury_risk = calculate_injury_risk(current_injuries, cycle_phase)

    unavailable_days = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == user_id,
        models.UnavailableDay.date >= today
    ).all()

    unavailable_dates = [str(day.date) for day in unavailable_days]

    four_weeks_ahead = today + timedelta(days=28)
    rugby_events = db.query(models.Workout).filter(
        models.Workout.user_id == user_id,
        models.Workout.type == 'rugby',
        models.Workout.date >= today,
        models.Workout.date <= four_weeks_ahead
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

    user_profile = {
        'age': age,
        'height': user.height,
        'weight': user.weight,
        'position': user.rugby_position,
    }

    def do_regenerate():
        from app.database import SessionLocal
        import time
        bg_db = SessionLocal()
        max_retries = 3
        for attempt in range(max_retries):
            try:
                health_data = None
                if request and isinstance(request, dict):
                    health_data = request.get('health_data')

                plan_data = generate_4week_workout_plan(
                    user_profile=user_profile,
                    cycle_phase=cycle_phase,
                    current_cycle_day=current_cycle_day,
                    cycle_length=cycle_settings.cycle_length if cycle_settings else 28,
                    period_length=actual_period_length,
                    injury_risk=injury_risk["overallRisk"],
                    recent_workouts=recent_workouts_data,
                    current_injuries=injuries_data,
                    unavailable_days=unavailable_dates,
                    rugby_events=rugby_schedule,
                    health_data=health_data
                )

                if plan_data.get("weeks") and any(week.get("days") for week in plan_data["weeks"]):
                    old_plan = bg_db.query(models.WorkoutPlan).filter(
                        models.WorkoutPlan.user_id == user_id
                    ).first()
                    if old_plan:
                        bg_db.delete(old_plan)

                    plan_data["cycle_phase_at_generation"] = cycle_phase
                    plan_data["injuries_at_generation"] = [i["name"] for i in injuries_data]
                    plan_data["rugby_events_at_generation"] = [str(event.date) for event in rugby_events]

                    new_plan = models.WorkoutPlan(
                        user_id=user_id,
                        plan_data=json.dumps(plan_data)
                    )
                    bg_db.add(new_plan)
                    bg_db.commit()
                    print(f"Plan regeneration complete for user {user_id}: {reason}")
                else:
                    print(f"Plan regeneration attempt {attempt + 1} - empty plan")
                break
            except Exception as e:
                print(f"Plan regeneration attempt {attempt + 1} failed: {e}")
                if attempt < max_retries - 1:
                    time.sleep(2)
                    continue
                print(f"Plan regeneration gave up after {max_retries} attempts")
        bg_db.close()

    background_tasks.add_task(do_regenerate)

    return {
        "regenerated": True,
        "reason": reason,
        "message": f"Plan regeneration started for: {reason}"
    }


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

    date_obj = date.fromisoformat(date_str)

    existing = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date == date_obj
    ).first()

    if existing:
        existing.reason = reason
        db.commit()
        return {"message": "Day updated", "date": date_str, "reason": reason}

    unavailable_day = models.UnavailableDay(
        user_id=current_user["id"],
        date=date_obj,
        reason=reason
    )
    db.add(unavailable_day)
    db.commit()

    return {"message": "Day marked as unavailable", "date": date_str, "reason": reason}


@router.delete("/unavailable/{date_str}")
async def remove_day_unavailable(
        date_str: str,
        current_user: dict = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Remove unavailable status"""
    date_obj = date.fromisoformat(date_str)

    unavailable_day = db.query(models.UnavailableDay).filter(
        models.UnavailableDay.user_id == current_user["id"],
        models.UnavailableDay.date == date_obj
    ).first()

    if not unavailable_day:
        raise HTTPException(status_code=404, detail="Day not found")

    db.delete(unavailable_day)
    db.commit()

    return {"message": "Day marked as available", "date": date_str}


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