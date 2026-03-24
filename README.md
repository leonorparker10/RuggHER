# RuggHER

A mobile application designed specifically for female rugby players to optimise training and performance based on their menstrual cycle. RuggHER combines cycle tracking with AI-powered workout generation and injury risk assessment.

## Live Application

- **iOS TestFlight:** https://testflight.apple.com/join/ByQjSVkE
- **Android APK:** https://expo.dev/accounts/leonorparker/projects/ruggher-app/builds/3eca2c87-747b-49a2-b8c5-842521b28bc3
- **Backend API:** https://ruggher-backend.onrender.com
- **API Documentation:** https://ruggher-backend.onrender.com/docs

## Technology Stack

**Frontend:**
- React Native with Expo (SDK 53)
- TypeScript
- Platform-specific native modules for health integration

**Backend:**
- FastAPI (Python)
- SQLAlchemy ORM
- PostgreSQL database
- Deployed on Render

**AI Integration:**
- Anthropic Claude API (Claude Sonnet 4)

**Health Platforms:**
- Apple HealthKit (iOS)
- Google Health Connect (Android) - removed due to stability issues

**Deployment:**
- Backend: Render with PostgreSQL
- iOS: EAS Build with TestFlight distribution
- Android: EAS Build with APK distribution

## Project Structure

```
RuggHER/
├── ruggher-app/                  # Mobile application
│   ├── App.tsx                   # Application entry point
│   ├── app.json                  # Expo configuration
│   ├── eas.json                  # EAS Build configuration
│   └── src/
│       ├── screens/              # Application screens
│       ├── navigation/           # Navigation configuration
│       ├── services/             # API client, health integration, notifications
│       ├── utils/                # Utility functions (cycleHelpers.ts)
│       └── theme/                # Styling and colors
│
├── ruggher-backend/              # REST API
│   ├── app/
│   │   ├── main.py               # FastAPI application
│   │   ├── database.py           # Database configuration
│   │   ├── models.py             # Database models
│   │   ├── routers/              # API endpoints
│   │   └── ai/                   # AI integration
│   └── requirements.txt
│
├── report/
│   ├── masters_project.pdf       # Final dissertation
│   └── screenshots/              # Application screenshots
│
├── testing/
│   └── RuggHER_Testing.xlsx      # Test cases and user questionnaire
│
└── user-evaluation/
    └── RuggHER.csv               # Raw user evaluation responses (n=17)
```

## Core Features

### Home Dashboard
Personalised injury risk assessment based on current cycle phase, weekly training statistics, and upcoming rugby events.

### Cycle Tracking
- Log periods with interactive calendar
- Colour-coded cycle phases: Menstrual, Follicular, Ovulation, Luteal
- Scientifically accurate predictions (ovulation = cycle length − 14 days)
- Phase-specific training recommendations

### AI-Powered Workout Generation
- Claude Sonnet 4 generates personalised 4-week workout plans (28 days)
- Adapts to current cycle phase with intensity modulation
- Considers upcoming rugby matches and training sessions
- Accounts for active injuries and recovery status
- Position-specific exercises based on user's rugby position
- Automatic plan regeneration when circumstances change

**Rugby Event Differentiation:**
- Match days: Complete rest
- Day before match: Light activation (15-20 minutes)
- Day after match: Recovery focus
- Training days: Lighter supplementary work (30-40 minutes)

### Workout Logging
- Run tracking: Distance (km), duration (HH:MM:SS), auto-calculated pace
- Gym sessions: Multiple exercises with sets, reps, and weight (kg)
- Rugby events: Training sessions and matches with configurable times
- Mark workouts as complete or skip with automatic plan updates

### Injury Tracking
- Log injuries with type, severity, and affected body part
- Track recovery progress
- Cycle-based injury risk assessment with evidence-based insights
- AI automatically adjusts workout plans for active injuries

### Safety Features
- Store multiple emergency contacts
- Send SMS alerts with GPS location in emergencies
- Quick access emergency alert system

### Push Notifications
- Daily workout reminders (8:00 AM)
- Period logging reminders (9:00 PM)
- Rugby event notifications
- Configurable notification preferences

### Health Integration
- Syncs with Apple HealthKit (iOS) for heart rate, steps, and active energy
- Google Health Connect (Android) removed due to library stability issues
- Requires development build (not available in Expo Go)

### Authentication & Security
- Email verification with 6-digit codes
- JWT-based authentication
- Password recovery functionality
- Password visibility toggles
- GDPR-compliant data handling

## Important Usage Notes

### First-Time Registration

**CRITICAL:** When creating a new account, do not navigate away from the registration screen while "Creating your account..." is displayed. The application is generating your personalised 4-week AI workout plan, which takes 15-30 seconds.

- Wait for the "Account created successfully!" message before proceeding
- Do not press back, close the app, or switch screens during registration
- If interrupted, the AI plan generation may fail and require account deletion and re-registration

### Known Limitations

- **Android Calendar Bug:** Some Android devices experience date picker scrolling issues (affects approximately 29% of Android users, primarily device/version-specific)
- **Health Data:** Requires development build (EAS Build), not available in Expo Go
- **Google Health Connect:** Removed from Android build due to critical stability issues with the react-native-health-connect library
- **First Login Delay:** Initial AI plan generation takes 15-30 seconds during signup

## Development Setup

### Backend

```bash
cd ruggher-backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

Create `.env` file:
```
SECRET_KEY=your_jwt_secret_key
ANTHROPIC_API_KEY=sk-ant-api03-your_key
SMTP_USERNAME=your_email@gmail.com
SMTP_PASSWORD=your_gmail_app_password
DATABASE_URL=postgresql://user:password@host:port/database
```

Run development server:
```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- Local server: http://localhost:8000
- API documentation: http://localhost:8000/docs

### Frontend

```bash
cd ruggher-app
npm install
```

Create `.env` file:
```
EXPO_PUBLIC_API_URL=https://ruggher-backend.onrender.com
```

Run development server:
```bash
npx expo start
```

**Important:** Update `src/config/api.ts` to point to correct backend URL (local or production).

### iOS Build (TestFlight)

```bash
cd ruggher-app
eas build --platform ios --profile production --non-interactive
```

Builds are automatically submitted to TestFlight.

### Android Build (APK)

```bash
cd ruggher-app
eas build --platform android --profile preview --non-interactive
```

Use `--profile preview` to generate APK (not AAB).

## Environment Variables

### Backend (ruggher-backend/.env)

```
SECRET_KEY=your_jwt_secret_key_here
ANTHROPIC_API_KEY=sk-ant-api03-your_anthropic_key
SMTP_USERNAME=your_gmail@gmail.com
SMTP_PASSWORD=your_gmail_app_password
DATABASE_URL=postgresql://user:password@host:port/database
```

**Note:** DATABASE_URL is automatically set by Render in production.

### Frontend (ruggher-app/.env)

```
EXPO_PUBLIC_API_URL=https://ruggher-backend.onrender.com
```

## Database

- **Production:** PostgreSQL hosted on Render
- **Tables:** users, cycle_settings, logged_period_days, workouts, injuries, safety_contacts, workout_plans, unavailable_days
- **Note:** Rugby events are stored in the workouts table with a rugby_type field (Training/Match)

## API Routes

| Prefix | Description |
|--------|-------------|
| `/auth` | Registration, login, email verification, password reset |
| `/cycle` | Cycle settings, period logging, phase retrieval |
| `/workouts` | Workout logging, rugby event scheduling, completion/skip |
| `/injuries` | Injury tracking, recovery status, history |
| `/safety-contacts` | Emergency contact management |
| `/users` | Profile management, password change, account deletion |
| `/ai` | AI workout plan generation, regeneration, unavailable days |

## Deployment

### Backend (Render)

```bash
cd ~/Desktop/RuggHER/ruggher-backend
git push github main
```

Automatically deploys to: https://ruggher-backend.onrender.com

### Frontend (EAS Build)

- **iOS:** Builds are automatically submitted to TestFlight
- **Android:** Builds generate APK files for direct installation

### Git Workflow

```bash
# Push to GitLab (main repository)
cd ~/Desktop/RuggHER
git add .
git commit -m "commit message"
git push origin main

# Push backend to GitHub (triggers Render deploy)
cd ~/Desktop/RuggHER/ruggher-backend
git push github main
```

## Technical Implementation Notes

### Cycle Phase Calculation

- **Ovulation:** Always calculated as cycle length − 14 days before next period
- **Implementation:** Centralised in `src/utils/cycleHelpers.ts` for consistency across all screens
- **Next Period Prediction:** last period start date + cycle length

### Health Data Integration

- Requires development build for HealthKit (iOS) and Health Connect (Android) access
- Not available in Expo Go
- Must build with EAS Build to enable health features
- Google Health Connect removed from Android due to library instability

### Date Formats

- **User-facing dates:** DD/MM/YYYY (British format)
- **API/Database:** YYYY-MM-DD (ISO format)
- **Time:** HH:MM (24-hour format)

### AI Workout Generation

- Plans regenerate automatically when rugby events, injuries, or availability changes
- First-time plan generates during signup (15-30 seconds)
- Intensity rules: Menstrual = low, Follicular = high, Ovulation = high, Luteal = moderate

## User Evaluation

- **Participants:** 17 female rugby players
- **Platforms:** 58.8% iOS, 41.2% Android
- **Experience:** 58.8% with 5+ years rugby experience

### Key Results

- 88.2% strongly agree app is needed for female rugby players
- 82.4% would recommend to teammates
- 94.2% rated recommendation positively (4 or 5/5)
- 82.4% reported injury risk feature taught them something new

## Testing

- **Test Cases:** 63 comprehensive test cases across 10 feature areas
- **Pass Rate:** 98% (62 passed, 1 N/A due to HealthKit simulator limitation)
- **Platform:** Tested on iOS physical device (iPhone 15, iOS 18.3)
- **Note:** No physical Android device was available for systematic testing. Platform-specific Android issues were only identified during user evaluation with participants' personal devices, highlighting the importance of real-world device testing across both platforms.

## Author

**Léonor Parker**  
MSci Computer Science, University of Birmingham (2025-26)  
Student ID: 2484502  
Supervisor: Dr Tao Chen  
Submission Deadline: March 27, 2026

## Acknowledgements

- Anthropic for Claude API
- Render for backend hosting
- Expo & EAS Build for cross-platform development
- University of Birmingham School of Computer Science
- 17 female rugby players who participated in user evaluation

---

**Note:** This is a research project developed for educational purposes. The application is not a medical device and should not be used as a substitute for professional medical advice.
