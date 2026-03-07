import os
import google.generativeai as genai
from datetime import datetime, timedelta

genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

model = genai.GenerativeModel('gemini-2.5-flash')


def calculate_phase_for_day(cycle_day: int, cycle_length: int, period_length: int) -> str:
    """
    Calculate cycle phase for a specific day using scientific formula.
    Matches frontend cycleHelpers.ts logic.

    Returns: 'Menstrual', 'Follicular', 'Ovulation', or 'Luteal'
    """
    ovulation_day = cycle_length - 14  # Scientific constant: luteal phase is ~14 days
    ovulation_start = ovulation_day - 1
    ovulation_end = ovulation_day + 1

    if cycle_day >= 1 and cycle_day <= period_length:
        return "Menstrual"
    elif cycle_day >= ovulation_start and cycle_day <= ovulation_end:
        return "Ovulation"
    elif cycle_day > ovulation_end:
        return "Luteal"
    else:
        return "Follicular"


def get_intensity_for_phase(phase: str) -> str:
    """
    Return the required intensity level for each cycle phase.
    This is the SINGLE SOURCE OF TRUTH for phase-intensity mapping.
    """
    intensity_map = {
        'Menstrual': 'low',
        'Follicular': 'high',
        'Ovulation': 'high',
        'Luteal': 'moderate'
    }
    return intensity_map.get(phase, 'moderate')


def generate_28day_phase_schedule(current_cycle_day: int, cycle_length: int, period_length: int) -> list:
    """
    Generate a 28-day schedule showing which phase and intensity for each day.

    Returns: List of dicts with day_number, calendar_date, cycle_day, phase, intensity
    """
    schedule = []

    for day_offset in range(28):
        calendar_date = datetime.now() + timedelta(days=day_offset)

        # Calculate what cycle day this will be
        future_cycle_day = ((current_cycle_day - 1 + day_offset) % cycle_length) + 1

        # Calculate phase for that cycle day
        phase = calculate_phase_for_day(future_cycle_day, cycle_length, period_length)

        # Get required intensity
        intensity = get_intensity_for_phase(phase)

        schedule.append({
            'day_number': day_offset + 1,  # 1-28
            'calendar_date': calendar_date.strftime('%A %Y-%m-%d'),
            'cycle_day': future_cycle_day,
            'phase': phase,
            'intensity': intensity
        })

    return schedule


def generate_4week_workout_plan(
        user_profile: dict,
        cycle_phase: str,
        current_cycle_day: int,  # NEW: current day in cycle
        cycle_length: int,  # NEW: from settings
        period_length: int,  # NEW: actual logged period length
        injury_risk: int,
        recent_workouts: list,
        current_injuries: list,
        unavailable_days: list,
        rugby_events: list = None,
        health_data: dict = None
):
    """
    Generate 4-week personalised workout plan with DAY-BY-DAY phase-aware intensities.
    """

    injuries_text = ', '.join([f"{i['name']} ({i['body_part']})" for i in current_injuries]) if current_injuries else 'None'
    unavailable_dates = [d.strftime('%Y-%m-%d') if hasattr(d, 'strftime') else str(d) for d in unavailable_days] if unavailable_days else []

    # Process rugby events
    rugby_events = rugby_events or []
    rugby_schedule = []
    for event in rugby_events:
        event_type = event.get('rugby_type', event.get('type', 'Unknown'))
        event_date = event.get('date')
        if event_date:
            detail = f"{event_date} - {event_type}"
            if event.get('duration_minutes'):
                detail += f" ({event['duration_minutes']} mins)"
            if event.get('warmup_time'):
                detail += f" Warm-up: {event['warmup_time']}"
            if event.get('kickoff_time'):
                detail += f" KO: {event['kickoff_time']}"
            if event.get('time'):
                detail += f" at {event['time']}"
            if event.get('location'):
                detail += f" @ {event['location']}"
            rugby_schedule.append(detail)

    age = user_profile.get('age')
    if not age and user_profile.get('date_of_birth'):
        try:
            dob = datetime.strptime(user_profile['date_of_birth'], '%Y-%m-%d')
            age = (datetime.now() - dob).days // 365
        except:
            age = None

    # Analyze recent workout patterns
    skip_count = sum(1 for w in recent_workouts if w.get('skipped', False))
    skip_pattern = f"{skip_count} workouts skipped in last 14 days" if skip_count > 0 else "Good adherence"

    # Position-specific requirements
    position_requirements = {
        'Centre': 'Speed, agility, powerful acceleration, contact readiness',
        'Wing': 'Maximum sprint speed, acceleration, finishing skills',
        'Fullback': 'All-round fitness, high-volume running, positional play',
        'Fly-half': 'Agility, core strength for kicking, decision-making',
        'Scrum-half': 'Explosive speed, core rotation strength, passing endurance',
        'Prop': 'Maximum strength, scrummaging power, static strength',
        'Hooker': 'Upper body strength, core stability, scrummaging power',
        'Lock': 'Lineout jumping power, endurance strength, pushing power',
        'Flanker': 'Work rate, repeated high-intensity efforts, breakdown strength',
        'Number 8': 'Ball-carrying power, breakdown strength, explosive power'
    }

    position = user_profile.get('rugby_position', user_profile.get('position', 'Unknown'))
    position_needs = position_requirements.get(position, 'General rugby fitness')

    # CRITICAL: Generate day-by-day phase schedule
    phase_schedule = generate_28day_phase_schedule(current_cycle_day, cycle_length, period_length)

    # Create a clear intensity guide for the AI
    phase_schedule_text = "\n".join([
        f"Day {day['day_number']} ({day['calendar_date']}): Cycle Day {day['cycle_day']} = {day['phase']} Phase → MUST use intensity: \"{day['intensity']}\""
        for day in phase_schedule
    ])

    # Phase descriptions for context
    phase_descriptions = {
        'Menstrual': 'LOW intensity (60-70% max): yoga, walking, light stretching, gentle mobility. NO heavy lifting or sprinting.',
        'Follicular': 'HIGH intensity (85-100% max): heavy lifting, speed work, plyometrics. Best time for strength gains.',
        'Ovulation': 'HIGH intensity (90-100% max): peak performance window. PR attempts, max sprints, heaviest lifts. Warn about thorough warm-up.',
        'Luteal': 'MODERATE intensity (70-85% max): steady tempo runs, moderate lifting (70-75% 1RM), technical drills. NOT low intensity.'
    }

    prompt = f"""Generate a 4-week (28 days) rugby-specific workout plan for this female athlete.

ATHLETE PROFILE:
- Age: {age or 'Unknown'} years
- Height: {user_profile.get('height', 'Unknown')}cm
- Weight: {user_profile.get('weight', 'Unknown')}kg  
- Rugby Position: {position}
- Position Requirements: {position_needs}

CURRENT STATUS:
- Today: Cycle Day {current_cycle_day}, {cycle_phase} Phase
- Injury Risk: {injury_risk}%
- Active Injuries: {injuries_text}
- Recent Pattern: {skip_pattern}

CRITICAL - DAY-BY-DAY PHASE AND INTENSITY SCHEDULE:
You MUST follow this exact intensity for each day. This is NON-NEGOTIABLE.

{phase_schedule_text}

PHASE INTENSITY EXPLANATIONS (for context only):
{chr(10).join([f"- {phase}: {desc}" for phase, desc in phase_descriptions.items()])}

CONSTRAINTS:
- Unavailable Days: {', '.join(unavailable_dates) if unavailable_dates else 'None'}
- Rugby Schedule: {', '.join(rugby_schedule) if rugby_schedule else 'No events'}
- If Match scheduled: That day = "rest" type, title "Match Day"
- If Rugby Training scheduled: That day = "rest" type, no other workout
- If injured: AVOID exercises loading {', '.join([i['body_part'] for i in current_injuries]) if current_injuries else 'N/A'}

WEEKLY STRUCTURE:
- 2-3 GYM sessions (strength/power for {position})
- 2-3 RUN sessions (speed and conditioning)
- 1-2 SKILLS sessions (position-specific)
- 1-2 ACTIVE RECOVERY or REST days
- Adjust workout types based on phase intensity requirements

LANGUAGE:
- Write in second person (you/your)
- Be supportive and motivating
- Explain WHY each workout matters for rugby
- NEVER mention height/weight/body stats in descriptions
- Use British English spelling

Generate plan as JSON:

{{
  "weeks": [
    {{
      "week_number": 1,
      "days": [
        {{
          "day_number": 1,
          "workout_type": "run/gym/skills/active_recovery/rest",
          "title": "Short motivating title",
          "description": "Why this workout, connected to rugby performance",
          "intensity": "MUST EXACTLY MATCH THE INTENSITY FROM THE SCHEDULE ABOVE",
          "details": "Specific exercises/drills with sets/reps"
        }},
        ... 7 days total
      ]
    }},
    ... 4 weeks total
  ],
  "overall_focus": "Main training goal for this athlete and position"
}}

ABSOLUTE RULES:
1. The "intensity" field for each day MUST exactly match the intensity shown in the day-by-day schedule above
2. Low intensity days = yoga, walking, stretching only
3. High intensity days = heavy lifting, sprints, plyometrics
4. Moderate intensity days = tempo runs, moderate weights (70-75% 1RM)
5. Format exercises as numbered lists with sets/reps
6. No rugby workout on days with matches/training

Respond ONLY with valid JSON, no other text."""

    try:
        response = model.generate_content(prompt)
        import json
        result = json.loads(response.text.strip().replace('```json', '').replace('```', ''))
        return result
    except Exception as e:
        print(f"Error generating workout plan: {e}")
        return {
            "weeks": [{"week_number": i+1, "days": []} for i in range(4)],
            "overall_focus": "Balanced training with recovery"
        }


def adapt_workout_plan(
        existing_plan: dict,
        user_profile: dict,
        new_cycle_phase: str,
        current_cycle_day: int,
        cycle_length: int,
        period_length: int,
        new_injury_risk: int,
        new_injuries: list,
        new_unavailable_days: list,
        rugby_events: list = None
):
    """
    Adapt existing plan - just regenerate from scratch with new parameters.
    """
    return generate_4week_workout_plan(
        user_profile=user_profile,
        cycle_phase=new_cycle_phase,
        current_cycle_day=current_cycle_day,
        cycle_length=cycle_length,
        period_length=period_length,
        injury_risk=new_injury_risk,
        recent_workouts=[],
        current_injuries=new_injuries,
        unavailable_days=new_unavailable_days,
        rugby_events=rugby_events
    )


def generate_cycle_tips(phase: str):
    """Generate evidence-based cycle phase tips."""
    prompt = f"""Provide evidence-based information about the {phase} phase for female rugby players.

Include:
- Hormonal changes (oestrogen, progesterone)
- Physiological effects on performance
- Rugby-specific training recommendations

Generate as JSON:

{{
  "what's_happening": "2-3 sentences on hormonal changes",
  "training_advice": "Evidence-based rugby training recommendations",
  "recovery_tips": "Recovery capacity changes and strategies"
}}

Use British English. Respond ONLY with valid JSON."""

    try:
        response = model.generate_content(prompt)
        import json
        result = json.loads(response.text.strip().replace('```json', '').replace('```', ''))
        return result
    except Exception as e:
        print(f"Error generating cycle tips: {e}")
        return {
            "what's_happening": f"This is the {phase} phase of your cycle.",
            "training_advice": "Train according to how you feel.",
            "recovery_tips": "Prioritise sleep and recovery."
        }


def generate_skip_message(workout_type: str, cycle_phase: str, reason: str = "skipped"):
    """Generate supportive skip message."""
    prompt = f"""Generate a brief supportive message (2-3 sentences) for a female rugby player who skipped a {workout_type} workout.

Context: {cycle_phase} phase, reason: {reason}

Acknowledge positively, relate to rugby recovery, suggest next steps.
Use British English. Respond with ONLY the message text."""

    try:
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
        print(f"Error generating skip message: {e}")
        return "No worries! Rest is part of training. Your body will thank you."