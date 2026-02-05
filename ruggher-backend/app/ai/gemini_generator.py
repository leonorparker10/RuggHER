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
    unavailable_days: list
):
    """
    Generate 4-week personalised workout plan based on individual athlete profile.
    """
    
    injuries_text = ', '.join([i['name'] for i in current_injuries]) if current_injuries else 'None'
    unavailable_dates = [d.strftime('%Y-%m-%d') for d in unavailable_days] if unavailable_days else []
    
    age = None
    if user_profile.get('date_of_birth'):
        dob = datetime.strptime(user_profile['date_of_birth'], '%Y-%m-%d')
        age = (datetime.now() - dob).days // 365
    
    prompt = f"""Generate a 4-week (28 days) evidence-based workout plan personalised for this specific athlete.

ATHLETE PROFILE:
- Age: {age or 'Unknown'} years
- Height: {user_profile.get('height', 'Unknown')}cm
- Weight: {user_profile.get('weight', 'Unknown')}kg
- Rugby Position: {user_profile.get('rugby_position', 'Unknown')}
- Name: {user_profile.get('first_name', '')}

CURRENT STATUS:
- Cycle Phase: {cycle_phase or 'Not tracked'}
- Injury Risk: {injury_risk}%
- Active Injuries: {injuries_text}
- Recent Training: {len(recent_workouts)} workouts in last 7 days
- Unavailable Days: {', '.join(unavailable_dates) if unavailable_dates else 'None'}

PERSONALISATION FACTORS (use these ONLY to internally calculate loads — do NOT mention any of these in output text):

Age {age or '?'} years:
- Use to calculate appropriate recovery and intensity

Height {user_profile.get('height', '?')}cm / Weight {user_profile.get('weight', '?')}kg:
- Use ONLY to internally scale weights and distances. Never mention in descriptions.

Position {user_profile.get('rugby_position', 'Unknown')}:
- Physical demands (forwards need strength/power, backs need speed/agility)
- Position-specific skills and conditioning

SCIENTIFIC CONTEXT:
- Menstrual Phase: Low oestrogen/progesterone, higher perceived exertion, focus on recovery and technique
- Follicular Phase: Rising oestrogen, improved recovery, best for strength and high-intensity training
- Ovulation: Peak oestrogen, highest power output, optimal for max effort sessions
- Luteal Phase: High progesterone, slower recovery, focus on endurance and moderate intensity

Generate plan as JSON:

{{
  "weeks": [
    {{
      "week_number": 1,
      "days": [
        {{
          "day_number": 1,
          "workout_type": "run/gym/skills/active_recovery/rest",
          "title": "Short title",
          "description": "Why this workout, written in second person (you/your). Do NOT mention height, weight or body stats.",
          "intensity": "low/moderate/high",
          "details": "Specific exercises with weights/distances appropriate for their stats"
        }},
        ... 7 days total
      ]
    }},
    ... 4 weeks total
  ],
  "overall_focus": "Main training goal personalised for this athlete"
}}

REQUIREMENTS:
1. AGE: Adjust recovery days and training intensity appropriately
2. HEIGHT/WEIGHT: Use these ONLY internally to calculate appropriate weights, distances and loads. Do NOT mention height, weight or body measurements anywhere in the output.
3. POSITION: Prioritise position-specific physical requirements
4. LANGUAGE: Write all descriptions in second person (you/your). Never use "they/their/the athlete". Example: "This session builds your anaerobic capacity" not "This session builds their anaerobic capacity"
5. CYCLE PHASE: Adjust intensity based on hormonal profile
6. INJURY RISK {injury_risk}%: HIGH (>66%)=rest/mobility, MODERATE (34-66%)=reduced load, LOW (<34%)=normal training
7. ACTIVE INJURIES: Avoid movements that load injured structures
8. UNAVAILABLE DAYS: Schedule rest or light recovery
9. PROGRESSIVE OVERLOAD: Increase volume/intensity across 4 weeks
10. BALANCE: 3-4 hard sessions, 2-3 moderate, 2 rest/recovery per week
11. SPECIFICITY: Every workout should make sense for this rugby position and cycle phase

Examples of good descriptions:
- "This session focuses on explosive power for your position"
- "A lighter recovery session to help you bounce back"
Bad examples (NEVER do this):
- "Suitable for their compact physique"
- "At 68kg this workout targets..."

Use British English spelling.

Respond ONLY with valid JSON."""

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
    new_unavailable_days: list
):
    """
    Adapt existing plan based on changed physiological status.
    """
    
    injuries_text = ', '.join([i['name'] for i in new_injuries]) if new_injuries else 'None'
    unavailable_dates = [d.strftime('%Y-%m-%d') for d in new_unavailable_days] if new_unavailable_days else []
    
    age = None
    if user_profile.get('date_of_birth'):
        dob = datetime.strptime(user_profile['date_of_birth'], '%Y-%m-%d')
        age = (datetime.now() - dob).days // 365
    
    prompt = f"""Adapt this workout plan based on changed physiological status whilst maintaining personalisation.

ATHLETE PROFILE:
- Age: {age or 'Unknown'} years
- Height: {user_profile.get('height', 'Unknown')}cm, Weight: {user_profile.get('weight', 'Unknown')}kg
- Position: {user_profile.get('rugby_position', 'Unknown')}

ORIGINAL PLAN:
{existing_plan}

CHANGED STATUS:
- Cycle Phase: {new_cycle_phase or 'Not tracked'}
- Injury Risk: {new_injury_risk}%
- Active Injuries: {injuries_text}
- Unavailable Days: {', '.join(unavailable_dates) if unavailable_dates else 'None'}

Modify the plan whilst keeping it personalised to this athlete's age, body composition, and position requirements.

Return updated plan in same JSON format.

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
    
    prompt = f"""Provide evidence-based information about the {phase} phase of the menstrual cycle and its effects on female athletic performance.

Include research on:
- Hormonal changes (oestrogen, progesterone levels)
- Physiological effects (body temperature, substrate utilisation, recovery capacity)
- Performance implications based on sports science literature
- Practical training recommendations

Generate as JSON:

{{
  "what's_happening": "2-3 sentences on hormonal and physiological changes",
  "training_advice": "Evidence-based training recommendations for this phase",
  "recovery_tips": "How recovery capacity changes and practical strategies"
}}

Base responses on sports science research, not general advice.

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

Acknowledge the skip positively and suggest how to proceed based on training principles.

Use British English spelling.

Respond with ONLY the message text."""

    try:
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception as e:
        print(f"Error generating skip message: {e}")
        return "No worries! Rest is part of training. Your body will thank you."
