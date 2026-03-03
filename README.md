# RuggHER

A mobile app designed specifically for female rugby players to optimise training and performance based on their menstrual cycle. RuggHER combines cycle tracking with AI-powered workout generation and injury risk assessment, addressing the unique physiological needs of women in rugby.

## Tech Stack

**Frontend:** React Native, Expo, TypeScript
**Backend:** FastAPI, SQLAlchemy, SQLite
**AI:** Google Gemini API
**Health Integration:** Apple HealthKit (iOS), Google Health Connect (Android)

## Project Structure

```
ruggher-app/                  # Mobile application (React Native / Expo)
├── App.tsx                   # App entry point
├── src/
│   ├── config/               # API configuration
│   ├── navigation/           # App and tab navigation
│   ├── screens/              # All app screens
│   │   ├── HomeScreen.tsx            # Dashboard with injury risk, cycle phase, stats
│   │   ├── CycleScreen.tsx           # Period logging and cycle phase tracking
│   │   ├── WorkoutScreen.tsx         # AI workouts, run/gym logging, rugby events
│   │   ├── InjuryScreen.tsx          # Injury tracking and cycle-based risk assessment
│   │   ├── SafetyScreen.tsx          # Emergency contacts with GPS alerts
│   │   ├── SettingsScreen.tsx        # Profile, notifications, account management
│   │   ├── LoginScreen.tsx           # User login
│   │   ├── SignupScreen.tsx          # Registration
│   │   ├── VerifyEmailScreen.tsx     # Email verification
│   │   ├── ForgotPasswordScreen.tsx  # Password recovery
│   │   ├── ChangePasswordScreen.tsx  # Password change
│   │   ├── EditProfileScreen.tsx     # Profile editing
│   │   ├── NotificationSettingsScreen.tsx  # Push notification preferences
│   │   └── TermsAndConditionsScreen.tsx    # T&Cs
│   ├── services/
│   │   ├── api.ts                    # Axios HTTP client
│   │   ├── healthService.ts          # HealthKit / Health Connect integration
│   │   └── notificationService.ts    # Push notification scheduling
│   ├── utils/
│   │   └── cycleHelpers.ts           # Shared cycle phase calculations
│   ├── theme/                # Colour scheme
│   └── types/                # TypeScript type definitions

ruggher-backend/              # REST API (FastAPI)
├── app/
│   ├── main.py               # FastAPI application entry point
│   ├── database.py           # Database configuration
│   ├── models.py             # SQLAlchemy data models
│   ├── schemas.py            # Pydantic request/response schemas
│   ├── routers/
│   │   ├── auth.py           # Authentication (register, login, email verification)
│   │   ├── cycle.py          # Cycle settings and period logging
│   │   ├── workouts.py       # Workout logging and rugby events
│   │   ├── injuries.py       # Injury tracking
│   │   ├── safety_contacts.py  # Emergency contacts
│   │   ├── users.py          # User profile management
│   │   └── ai.py             # AI workout generation endpoints
│   ├── ai/
│   │   └── gemini_generator.py  # Gemini API integration for workout plans
│   └── utils/
├── alembic/                  # Database migrations
├── create_database.py        # Database initialisation script
└── requirements.txt          # Python dependencies
```

## Features

**Home Dashboard** — Personalised injury risk assessment, weekly training stats, current cycle phase, and upcoming rugby events at a glance.

**Cycle Tracking** — Log periods and view colour-coded cycle phases (Menstrual, Follicular, Ovulation, Luteal). Ovulation is calculated as cycle length minus 14 days, consistent across all screens.

**AI-Powered Workouts** — Gemini AI generates personalised workout plans that adapt to the user's current cycle phase, upcoming rugby events, injury status, and training history. Plans automatically regenerate when relevant data changes (e.g., new rugby event added, cycle phase change, injury logged).

**Workout Logging** — Log runs (distance, time, route) and gym sessions (exercises, sets, reps). Schedule rugby matches and training sessions.

**Injury Tracking** — Record injuries and monitor recovery. View cycle-based injury risk with evidence-based insights (e.g., elevated ACL risk during certain cycle phases).

**Safety** — Store emergency contacts and send SMS alerts with GPS location in emergency situations.

**Push Notifications** — Configurable reminders for workouts, period logging, upcoming rugby events, and cycle phase changes.

**Health Integration** — Syncs with Apple HealthKit (iOS) and Google Health Connect (Android) for step counts, activity data, and health metrics.

**Authentication** — Secure registration with email verification, JWT-based login, password recovery, and account management.

## How to Run

### Backend
```bash
cd ruggher-backend
python3 -m venv venv
source venv/bin/activate
pip3 install -r requirements.txt
python3 create_database.py
python3 -m uvicorn app.main:app --reload --host 0.0.0.0
```
Server runs at `http://0.0.0.0:8000`. API docs available at `http://0.0.0.0:8000/docs`.

### Frontend
```bash
cd ruggher-app
npm install
npm start
```
Scan the QR code with Expo Go (Android) or use a development build (iOS).

**Note:** Update the API base URL in `ruggher-app/src/config/api.ts` to match your backend server address.

### Environment Variables

**Backend** (`ruggher-backend/.env`):
- `SECRET_KEY` — JWT signing key
- `GEMINI_API_KEY` — Google Gemini API key
- `EMAIL_ADDRESS` — SMTP email for verification
- `EMAIL_PASSWORD` — SMTP email password

**Frontend** (`ruggher-app/.env`):
- `EXPO_PUBLIC_API_URL` — Backend API URL

## Database

SQLite database with the following tables: `users`, `cycle_settings`, `period_days`, `workouts`, `rugby_events`, `injuries`, `safety_contacts`

Migrations managed with Alembic.

## API Routes

| Prefix | Description |
|--------|-------------|
| `/auth` | Registration, login, email verification, password reset |
| `/cycle` | Cycle settings, period logging |
| `/workouts` | Workout logging, rugby event scheduling |
| `/injuries` | Injury tracking and history |
| `/safety-contacts` | Emergency contact management |
| `/users` | Profile management |
| `/ai` | AI workout plan generation |

## Author

Leonor Parker — MSc Computer Science, University of Birmingham (2025-26)

Supervisor: Tao Chen
