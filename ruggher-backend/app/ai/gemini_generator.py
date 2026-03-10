import os
from anthropic import Anthropic
from datetime import datetime, timedelta
import json

client = Anthropic(api_key=os.getenv('ANTHROPIC_API_KEY'))


def calculate_phase_for_day(cycle_day: int, cycle_length: int, period_length: int) -> str:
    """
    Calculate cycle phase for a specific day using scientific formula.
    """
    ovulation_day = cycle_length - 14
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
    """Return the required intensity level for each cycle phase."""
    intensity_map = {
        'Menstrual': 'low',
        'Follicular': 'high',
        'Ovulation': 'high',
        'Luteal': 'moderate'
    }
    return intensity_map.get(phase, 'moderate')


def generate_28day_phase_schedule(current_cycle_day: int, cycle_length: int, period_length: int) -> list:
    """Generate a 28-day schedule showing which phase and intensity for each day."""
    schedule = []
    for day_offset in range(28):
        calendar_date = datetime.now() + timedelta(days=day_offset)
        future_cycle_day = ((current_cycle_day - 1 + day_offset) % cycle_length) + 1
        phase = calculate_phase_for_day(future_cycle_day, cycle_length, period_length)
        intensity = get_intensity_for_phase(phase)

        schedule.append({
            'day_number': day_offset + 1,
            'calendar_date': calendar_date.strftime('%A %Y-%m-%d'),
            'cycle_day': future_cycle_day,
            'phase': phase,
            'intensity': intensity
        })
    return schedule


def generate_4week_workout_plan(
        user_profile: dict,
        cycle_phase: str,
        current_cycle_day: int,
        cycle_length: int,
        period_length: int,
        injury_risk: int,
        recent_workouts: list,
        current_injuries: list,
        unavailable_days: list,
        rugby_events: list = None,
        health_data: dict = None
):
    """Generate 4-week personalised workout plan using Claude API."""

    age = datetime.now().year - user_profile.get('date_of_birth', datetime.now()).year if 'date_of_birth' in user_profile else user_profile.get('age', 25)

    injuries_text = ', '.join([f"{i['name']} ({i['body_part']})" for i in current_injuries]) if current_injuries else 'None'
    unavailable_dates = [d.strftime('%Y-%m-%d') if hasattr(d, 'strftime') else str(d) for d in unavailable_days] if unavailable_days else []

    rugby_events = rugby_events or []
    rugby_schedule = []
    for event in rugby_events:
        event_type = event.get('rugby_type', event.get('type', 'Unknown'))
        event_date = event.get('date')
        if hasattr(event_date, 'strftime'):
            event_date = event_date.strftime('%Y-%m-%d')
        rugby_schedule.append(f"{event_date}: {event_type}")

    skip_pattern = "No recent pattern"
    if recent_workouts:
        skipped_count = sum(1 for w in recent_workouts if w.get('is_skipped'))
        if skipped_count > 2:
            skip_pattern = f"Skipped {skipped_count} recent workouts - may need easier plan"

    position_requirements = {
        'Centre': 'Speed, agility, powerful acceleration',
        'Wing': 'Maximum sprint speed, acceleration',
        'Fullback': 'All-round fitness, high-volume running',
        'Fly-half': 'Agility, core strength',
        'Scrum-half': 'Explosive speed, core strength',
        'Prop': 'Maximum strength, scrummaging power',
        'Hooker': 'Upper body strength, core stability',
        'Lock': 'Lineout jumping power, endurance',
        'Flanker': 'Work rate, high-intensity efforts',
        'Number 8': 'Ball-carrying power, explosive power'
    }

    position = user_profile.get('rugby_position', user_profile.get('position', 'Unknown'))
    position_needs = position_requirements.get(position, 'General rugby fitness')

    phase_schedule = generate_28day_phase_schedule(current_cycle_day, cycle_length, period_length)

    phase_schedule_text = "\n".join([
        f"Day {day['day_number']} ({day['calendar_date']}): Cycle Day {day['cycle_day']} = {day['phase']} - intensity: {day['intensity']}"
        for day in phase_schedule
    ])

    prompt = f"""Generate a 4-week rugby workout plan for a female {position} player.

CRITICAL INTENSITY RULES FOR EACH DAY:
{phase_schedule_text}

The intensity field MUST match the schedule above exactly.

ATHLETE: Age {age}, Position {position} ({position_needs})
INJURIES: {injuries_text}
UNAVAILABLE: {', '.join(unavailable_dates) or 'None'}
RUGBY SCHEDULE: {', '.join(rugby_schedule) if rugby_schedule else 'No scheduled matches or training'}
RECENT WORKOUT PATTERN: {skip_pattern}

RUGBY EVENT PLANNING RULES (CRITICAL - MUST FOLLOW):
- Match days: Complete rest (workout_type: rest, title: "Match Day Rest") - NO supplementary training
- Day before Match: Light activation only (15-20 mins, mobility/activation drills, title: "Pre-Match Activation")
- Day after Match: Recovery focus (active recovery, light yoga, stretching, title: "Post-Match Recovery")
- 2 days before Match: Moderate tapering (reduce volume by 30-40 percent, title includes "Match Prep")
- Training days: Lighter supplementary work (30-40 mins gym/conditioning, can be combined with normal training)
- Day after Training: Normal gym/conditioning resumes as per cycle phase

FORMATTING RULES FOR WORKOUT DETAILS:
- Format each exercise on a new line
- Use Exercise Name: sets x reps format
- Example: Squats: 3x8 at 70 percent 1RM
- NO markdown asterisks or special characters
- Exercise name before colon, sets/reps/details after colon

CRITICAL: Return ONLY this exact JSON structure with NO markdown formatting:

{{
  "weeks": [
    {{
      "week_number": 1,
      "days": [
        {{
          "day_number": 1,
          "workout_type": "gym",
          "title": "Lower Body Strength",
          "description": "Build leg power for scrummaging",
          "intensity": "moderate",
          "details": "Back Squats: 4x6 at 70 percent 1RM\\nRomanian Deadlifts: 3x8\\nLunges: 3x10 each leg"
        }}
      ]
    }}
  ],
  "overall_focus": "Cycle-aware rugby training"
}}

RULES:
- Low intensity = yoga, walking only
- High intensity = heavy lifting, sprints
- Moderate = tempo runs, 70-75 percent weights
- If user has skipped multiple workouts, make the plan slightly easier
- workout_type must be one of: gym, run, skills, active_recovery, rest, rugby
- Generate exactly 7 days per week for 4 weeks (28 days total)
- Use British English
- Return ONLY the JSON structure above with NO markdown code blocks"""

    try:
        message = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=4096,
            messages=[{"role": "user", "content": prompt}]
        )

        response_text = message.content[0].text.strip().replace('```json', '').replace('```', '').strip()
        result = json.loads(response_text)
        return result
    except Exception as e:
        print(f"Error generating plan: {e}")
        return {"weeks": [{"week_number": i+1, "days": []} for i in range(4)], "overall_focus": "Balanced training"}


def adapt_workout_plan(existing_plan, user_profile, new_cycle_phase, current_cycle_day, cycle_length, period_length, new_injury_risk, new_injuries, new_unavailable_days, rugby_events=None):
    return generate_4week_workout_plan(user_profile, new_cycle_phase, current_cycle_day, cycle_length, period_length, new_injury_risk, [], new_injuries, new_unavailable_days, rugby_events)


def generate_cycle_tips(phase: str):
    prompt = f"Provide brief {phase} phase tips for rugby players as JSON with keys: whats_happening, training_advice, recovery_tips"
    try:
        message = client.messages.create(model="claude-sonnet-4-20250514", max_tokens=512, messages=[{"role": "user", "content": prompt}])
        return json.loads(message.content[0].text.strip().replace('```json', '').replace('```', ''))
    except:
        return {"whats_happening": f"{phase} phase", "training_advice": "Train smart", "recovery_tips": "Rest well"}


def generate_skip_message(workout_type: str, cycle_phase: str, reason: str = "skipped"):
    return "No worries! Rest is part of training."