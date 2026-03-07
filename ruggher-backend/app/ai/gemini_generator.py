import os
import google.generativeai as genai
from datetime import datetime, timedelta

genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

model = genai.GenerativeModel('gemini-2.5-flash')

def generate_4week_workout_plan(
        user_profile: dict,
        cycle_phase: str,
        injury_risk: int,
        recent_workouts: list,
        current_injuries: list,
        unavailable_days: list,
        rugby_events: list = None,
        health_data: dict = None
):
    """
    Generate 4-week personalised workout plan based on individual athlete profile.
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
                detail += f" KO: {event['kickoff_time']}, approx end: ~90 mins after KO"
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
        'Centre': 'Speed, agility, powerful acceleration, contact readiness, decision-making under pressure',
        'Wing': 'Maximum sprint speed, acceleration, high-speed running endurance, finishing skills',
        'Fullback': 'All-round fitness, high-volume running, positional play, kicking endurance',
        'Fly-half': 'Agility, core strength for kicking, decision-making endurance, contact preparation',
        'Scrum-half': 'Explosive speed, core rotation strength, passing endurance, low body position strength',
        'Prop': 'Maximum strength, scrummaging power, short burst power, static strength',
        'Hooker': 'Upper body strength, throwing accuracy endurance, core stability, scrummaging power',
        'Lock': 'Lineout jumping power, endurance strength, aerial dominance, pushing power',
        'Flanker': 'Work rate, repeated high-intensity efforts, breakdown strength, tackle endurance',
        'Number 8': 'Ball-carrying power, breakdown strength, linking play endurance, explosive power'
    }

    position = user_profile.get('rugby_position', user_profile.get('position', 'Unknown'))
    position_needs = position_requirements.get(position, 'General rugby fitness and position-specific skills')

    # Cycle-specific intensity guidance
    cycle_intensity_guide = {
        'Menstrual': 'LOW intensity ONLY (60-75% max). Mark ALL workouts as "low" intensity. Focus on yoga, walking, light stretching, gentle mobility, and technique-only skills. NO heavy lifting, NO sprinting, NO high-intensity intervals. Recovery is the priority.',
        'Follicular': 'HIGH intensity (85-100% max). Mark workouts as "high" intensity. Best time for strength gains, speed work, heavy lifting, and pushing limits. Schedule the hardest sessions here.',
        'Ovulation': 'PEAK/HIGH intensity (90-100% max). Mark workouts as "high" intensity. Peak power and performance window. Schedule personal bests, max effort sprints, and heaviest lifting sessions here. Note: warm up thoroughly due to increased ligament laxity.',
        'Luteal': 'MODERATE intensity (70-85% max). Mark workouts as "moderate" intensity. Focus on steady endurance, technique refinement, and moderate strength work. Reduce volume in final days before period. No max efforts.',
        'Not tracked': 'Use moderate intensity 75-85% as default with adequate recovery.'
    }

    intensity_instruction = cycle_intensity_guide.get(cycle_phase, cycle_intensity_guide['Not tracked'])

    # Calculate the start date for the plan
    plan_start_date = datetime.now().strftime('%Y-%m-%d')
    plan_dates = [(datetime.now() + timedelta(days=i)).strftime('%A %Y-%m-%d') for i in range(28)]

    prompt = f"""Generate a 4-week (28 days) rugby-specific workout plan for this female athlete.
Plan starts TODAY: {plan_start_date}
The 28 days map to these calendar dates:
{', '.join(plan_dates)}

IMPORTANT: day_number 1 = {plan_dates[0]}, day_number 2 = {plan_dates[1]}, etc.
Match rugby events to their EXACT calendar dates when assigning day_numbers.
IMPORTANT: Do NOT include dates in workout titles or descriptions. The app displays dates separately.

ATHLETE PROFILE:
- Age: {age or 'Unknown'} years
- Height: {user_profile.get('height', 'Unknown')}cm
- Weight: {user_profile.get('weight', 'Unknown')}kg  
- Rugby Position: {position}
- Position Requirements: {position_needs}

CURRENT MENSTRUAL CYCLE STATUS:
- Phase: {cycle_phase or 'Not tracked'}
- INTENSITY GUIDANCE: {intensity_instruction}

INJURY & RISK STATUS:
- Injury Risk: {injury_risk}% (HIGH >66% = rest/mobility only, MODERATE 34-66% = reduced load, LOW <34% = normal training)
- Active Injuries: {injuries_text}
- If injured: COMPLETELY AVOID exercises loading {', '.join([i['body_part'] for i in current_injuries])} if injuries exist

APPLE HEALTH RECOVERY DATA:
{f'- Sleep: {health_data.get("sleep", "No data")}h last night' if health_data and health_data.get('sleep') else '- Sleep: No data available - DO NOT assume poor or good sleep. Use cycle phase guidance only.'}
{f'- Resting Heart Rate: {health_data.get("heartRate", "No data")} bpm' if health_data and health_data.get('heartRate') else '- Resting Heart Rate: No data available - ignore HR-based adjustments.'}
{f'- Steps Today: {health_data.get("steps", "No data")}' if health_data and health_data.get('steps') else '- Steps: No data available'}
{f'- Active Calories: {health_data.get("calories", "No data")} kcal' if health_data and health_data.get('calories') else '- Calories: No data available'}
{f'- Distance Today: {health_data.get("distance", "No data")} km' if health_data and health_data.get('distance') else '- Distance: No data available'}

RECOVERY-BASED INTENSITY ADJUSTMENT (ONLY apply if actual data is available above):
- If NO health data is available: DO NOT adjust intensity. Use cycle phase guidance ONLY.
- If sleep data available and < 5h: REDUCE all intensities by 20%
- If sleep data available and < 6h: REDUCE high-intensity sessions
- If sleep data available and 7-9h: Normal intensity per cycle phase
- If HR data available and > 80 bpm: Body under stress, reduce intensity
- If HR data available and < 60 bpm: Good recovery, normal intensity
- NEVER reference sleep quality or heart rate in workout descriptions unless actual data is provided above

CONSTRAINTS & FIXED SCHEDULE:
- Unavailable Days: {', '.join(unavailable_dates) if unavailable_dates else 'None'}
- Rugby Schedule (FIXED - plan around these): {', '.join(rugby_schedule) if rugby_schedule else 'No matches/training scheduled'}
- Recent Pattern: {skip_pattern}

RUGBY EVENT SCHEDULING RULES:
1. If Match scheduled: That day must be "rest" type with title "Match Day". Schedule REST day before match, ACTIVE RECOVERY day after.
2. If Rugby Training scheduled: That day must be "rest" type with title referencing training (e.g. "Rugby Training Session"). Do NOT schedule any additional gym/run workout on rugby training days.
3. CRITICAL: NEVER schedule a gym, run, or skills workout on any day that has a rugby match or rugby training session. The rugby event IS the activity for that day.
4. Week before match: Taper intensity to 70-80%, increase speed work
5. After match: 48hrs before next high-intensity session

WEEKLY STRUCTURE REQUIREMENTS:
- 2-3 GYM sessions (strength/power focused on position needs)
- 2-3 RUN sessions (mix of speed work and conditioning)
- 1-2 SKILLS sessions (position-specific drills)
- 1-2 ACTIVE RECOVERY or REST days
- Adjust based on cycle phase intensity guidance above

POSITION-SPECIFIC FOCUS ({position}):
Tailor all workouts to {position} requirements: {position_needs}

AGE CONSIDERATIONS ({age or '?'} years):
- Recovery days needed between high-intensity sessions
- Appropriate training volumes

HEIGHT/WEIGHT SCALING ({user_profile.get('height', '?')}cm / {user_profile.get('weight', '?')}kg):
- Use ONLY internally to calculate weights/distances
- NEVER mention height/weight/body stats in descriptions

LANGUAGE REQUIREMENTS:
- Write ALL descriptions in second person (you/your), NEVER third person (they/their/the athlete)
- Be supportive and motivating
- Explain WHY each workout matters for rugby performance
- Example GOOD: "This session builds your explosive power for breaking tackles"
- Example BAD: "This session is suitable for their body type" or "At 68kg this targets..."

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
          "description": "Why this workout in second person, connected to rugby performance",
          "intensity": "low/moderate/high (following cycle phase guidance)",
          "details": "Specific exercises/drills with sets/reps/weights scaled for their stats"
        }},
        ... 7 days total
      ]
    }},
    ... 4 weeks total
  ],
  "overall_focus": "Main training goal for this specific athlete and their position"
}}

CRITICAL RULES (MUST FOLLOW):
1. CYCLE PHASE IS THE PRIMARY INTENSITY CONTROLLER:
   - Menstrual = ALL workouts MUST have "intensity": "low". NO exceptions. Only yoga, walking, stretching, light mobility.
   - Follicular = Workouts MUST have "intensity": "high". Heavy lifting, speed work, pushing limits.
   - Ovulation = Workouts MUST have "intensity": "high". Peak performance. Warn about ligament laxity in descriptions.
   - Luteal = Workouts MUST have "intensity": "moderate". Steady endurance, technique, no max efforts.
2. Rugby position needs ({position} = speed/agility/contact for Centre)
3. Scheduled rugby events (plan around matches/training)
4. Injury status (avoid loading injured areas completely)
5. Recent patterns (adapt if skipping workouts)
6. NEVER mention sleep quality, heart rate, or recovery metrics in descriptions unless actual numerical data was provided in the health section above.
7. Format exercises as numbered lists (1. 2. 3.) with sets/reps on the same line.

Use British English spelling throughout.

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
        new_injury_risk: int,
        new_injuries: list,
        new_unavailable_days: list,
        rugby_events: list = None
):
    """
    Adapt existing plan based on changed physiological status.
    """

    injuries_text = ', '.join([f"{i['name']} ({i['body_part']})" for i in new_injuries]) if new_injuries else 'None'
    unavailable_dates = [d.strftime('%Y-%m-%d') if hasattr(d, 'strftime') else str(d) for d in new_unavailable_days] if new_unavailable_days else []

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
                detail += f" KO: {event['kickoff_time']}, approx end: ~90 mins after KO"
            if event.get('time'):
                detail += f" at {event['time']}"
            if event.get('location'):
                detail += f" @ {event['location']}"
            rugby_schedule.append(detail)

    age = user_profile.get('age')
    position = user_profile.get('rugby_position', user_profile.get('position', 'Unknown'))

    plan_start_date = datetime.now().strftime('%Y-%m-%d')
    plan_dates = [(datetime.now() + timedelta(days=i)).strftime('%A %Y-%m-%d') for i in range(28)]

    prompt = f"""Adapt this workout plan based on changed status whilst maintaining specificity.
Plan starts TODAY: {plan_start_date}
The 28 days map to: {', '.join(plan_dates)}
CRITICAL: Do NOT schedule gym/run/skills workouts on days with rugby matches or training. Those days should be "rest" type referencing the rugby event.

ATHLETE: {age or '?'}y, {position}

ORIGINAL PLAN:
{existing_plan}

CHANGED STATUS:
- Cycle Phase: {new_cycle_phase or 'Not tracked'}
- Injury Risk: {new_injury_risk}%
- Active Injuries: {injuries_text}
- Unavailable Days: {', '.join(unavailable_dates) if unavailable_dates else 'None'}
- Rugby Schedule: {', '.join(rugby_schedule) if rugby_schedule else 'No events'}

ADAPTATION RULES:
1. Adjust intensity for new cycle phase (Menstrual=60-75%, Follicular=85-100%, Ovulation=90-100%, Luteal=70-85%)
2. Work around rugby events (rest before matches, recovery after)
3. Avoid exercises loading injured body parts
4. Reschedule workouts around unavailable days
5. Keep position-specific focus for {position}

Return updated plan in same JSON format, maintaining second-person language (you/your).

Use British English spelling.

Respond ONLY with valid JSON."""

    try:
        response = model.generate_content(prompt)
        import json
        result = json.loads(response.text.strip().replace('```json', '').replace('```', ''))
        return result
    except Exception as e:
        print(f"Error adapting plan: {e}")
        return existing_plan


def generate_cycle_tips(phase: str):
    """
    Generate evidence-based information about cycle phase effects on training.
    """

    prompt = f"""Provide evidence-based information about the {phase} phase for female rugby players.

Include research on:
- Hormonal changes (oestrogen, progesterone levels)
- Physiological effects (body temperature, substrate utilisation, recovery capacity)
- Rugby performance implications
- Practical training recommendations

Generate as JSON:

{{
  "what's_happening": "2-3 sentences on hormonal and physiological changes",
  "training_advice": "Evidence-based rugby training recommendations for this phase",
  "recovery_tips": "How recovery capacity changes and practical strategies"
}}

Base responses on sports science research.

Use British English spelling.

Respond ONLY with valid JSON."""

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
    """
    Generate supportive message when workout is skipped.
    """

    prompt = f"""Generate a brief supportive message (2-3 sentences) for a female rugby player who skipped a {workout_type} workout.

Context:
- Cycle phase: {cycle_phase}
- Reason: {reason}

Acknowledge the skip positively, relate it to recovery needs in rugby, suggest how to proceed.

Use British English spelling.

Respond with ONLY the message text."""

    try:
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
        print(f"Error generating skip message: {e}")
        return "No worries! Rest is part of training. Your body will thank you."