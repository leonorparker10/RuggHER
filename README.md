# RuggHER

A mobile app designed specifically for female rugby players to optimise training and performance based on their menstrual cycle. RuggHER combines cycle tracking with AI-powered workout generation and injury risk assessment.

## 🏉 Live Application

- **iOS TestFlight**: [https://testflight.apple.com/join/ByQjSVkE](https://testflight.apple.com/join/ByQjSVkE)
- **Android APK**: [https://expo.dev/accounts/leonorparker/projects/ruggher-app/builds/3eca2c87-747b-49a2-b8c5-842521b28bc3](https://expo.dev/accounts/leonorparker/projects/ruggher-app/builds/3eca2c87-747b-49a2-b8c5-842521b28bc3)
- **Backend API**: [https://ruggher-backend.onrender.com](https://ruggher-backend.onrender.com)
- **API Documentation**: [https://ruggher-backend.onrender.com/docs](https://ruggher-backend.onrender.com/docs)

## 🚀 Tech Stack

- **Frontend**: React Native, Expo (SDK 53), TypeScript
- **Backend**: FastAPI, SQLAlchemy, PostgreSQL
- **AI**: Anthropic Claude API (Claude Sonnet 4)
- **Health Integration**: Apple HealthKit (iOS), Google Health Connect (Android)
- **Deployment**:
    - Backend: Render with PostgreSQL database
    - iOS: EAS Build → TestFlight
    - Android: EAS Build (APK distribution)

## 📁 Project Structure

```
RuggHER/
├── ruggher-app/                  # Mobile application
│   ├── App.tsx                   # App entry point
│   ├── app.json                  # Expo configuration
│   ├── eas.json                  # EAS Build configuration
│   └── src/
│       ├── screens/              # App screens (Home, Cycle, Workout, Injury, Safety, Settings)
│       ├── navigation/           # Navigation configuration
│       ├── services/             # API client, health integration, notifications
│       ├── utils/                # Cycle phase calculations (cycleHelpers.ts)
│       └── theme/                # Colours and styling
│
├── ruggher-backend/              # REST API
│   ├── app/
│   │   ├── main.py               # FastAPI application
│   │   ├── database.py           # PostgreSQL configuration
│   │   ├── models.py             # Database models
│   │   ├── routers/              # API endpoints (auth, cycle, workouts, injuries, ai)
│   │   └── ai/
│   │       └── gemini_generator.py  # Claude API integration
│   └── requirements.txt
│
├── dissertation/
│   └── masters_project.pdf       # Final dissertation (20 pages)
│
├── testing/
│   └── RuggHER_Testing.xlsx      # Test cases and user questionnaire
│
└── user-evaluation/
    └── RuggHER.csv               # Raw user evaluation responses (n=17)
```

## ✨ Features

### 🏠 Home Dashboard
Personalised injury risk assessment based on current cycle phase, weekly training statistics, and upcoming rugby events.

### 🩸 Cycle Tracking
- Log periods with interactive calendar
- View colour-coded cycle phases: Menstrual, Follicular, Ovulation, Luteal
- Scientifically accurate predictions (ovulation = cycle length − 14 days)
- Phase-specific training recommendations

### 🤖 AI-Powered Workouts
- **Claude Sonnet 4** generates personalised 4-week workout plans (28 days)
- Plans adapt to:
    - Current cycle phase with intensity modulation
    - Upcoming rugby matches and training sessions
    - Active injuries and recovery status
    - User's playing position with position-specific exercises
- Automatic plan regeneration when circumstances change
- Rugby event differentiation:
    - **Match days**: Complete rest
    - **Day before match**: Light activation (15-20 mins)
    - **Day after match**: Recovery focus
    - **Training days**: Lighter supplementary work (30-40 mins)

### 🏋️ Workout Logging
- **Run tracking**: Distance (km), duration (HH:MM:SS), auto-calculated pace
- **Gym sessions**: Multiple exercises with sets, reps, and weight (kg)
- **Rugby events**: Training sessions and matches with configurable times
- Mark workouts as complete or skip with automatic plan updates

### 🩹 Injury Tracking
- Log injuries with type, severity, and affected body part
- Track recovery progress
- Cycle-based injury risk assessment with evidence-based insights
- AI automatically adjusts workout plans for active injuries

### 🚨 Safety Features
- Store multiple emergency contacts
- Send SMS alerts with GPS location in emergencies
- Quick access emergency alert system

### 🔔 Push Notifications
- Daily workout reminders (8:00 AM)
- Period logging reminders (9:00 PM)
- Rugby event notifications
- Configurable notification preferences

### 📊 Health Integration
- Syncs with **Apple HealthKit** (iOS) for heart rate, steps, active energy
- Syncs with **Google Health Connect** (Android) for heart rate, steps, active energy
- **Note**: Requires development build (not available in Expo Go)

### 🔐 Authentication & Security
- Email verification with 6-digit codes
- JWT-based authentication
- Password recovery functionality
- Password visibility toggles
- GDPR-compliant data handling

## ⚠️ Important Usage Notes

### First-Time Registration
**CRITICAL**: When creating a new account, **do not navigate away from the registration screen** while "Creating your account..." is displayed. The app is generating your personalized 4-week AI workout plan, which takes 15-30 seconds.

- ✅ Wait for the "Account created successfully!" message
- ❌ Do not press back, close the app, or switch screens during registration
- If interrupted, the AI plan generation may fail and require account deletion + re-registration

### Known Limitations
- **Android Calendar Bug**: Some Android devices experience date picker scrolling issues (affects ~29% of Android users, primarily device/version-specific)
- **Health Data**: Requires development build (EAS Build), not available in Expo Go
- **First Login Delay**: Initial AI plan generation takes 15-30 seconds on signup


## 🛠️ Development Setup

### Backend

```bash
cd ruggher-backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Create .env file with:
# SECRET_KEY=your_jwt_secret_key
# ANTHROPIC_API_KEY=sk-ant-api03-your_key
# SMTP_USERNAME=your_email@gmail.com
# SMTP_PASSWORD=your_gmail_app_password
# DATABASE_URL=postgresql://user:password@host:port/database

python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Local server: `http://localhost:8000`  
API docs: `http://localhost:8000/docs`

### Frontend

```bash
cd ruggher-app
npm install

# Create .env file with:
# EXPO_PUBLIC_API_URL=https://ruggher-backend.onrender.com

npx expo start
```

**Important**: Update `src/config/api.ts` to point to correct backend URL (local or production).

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

## 🌍 Environment Variables

### Backend (`ruggher-backend/.env`)

```bash
SECRET_KEY=your_jwt_secret_key_here
ANTHROPIC_API_KEY=sk-ant-api03-your_anthropic_key
SMTP_USERNAME=your_gmail@gmail.com
SMTP_PASSWORD=your_gmail_app_password
DATABASE_URL=postgresql://user:password@host:port/database
```

**Note**: `DATABASE_URL` is automatically set by Render in production.

### Frontend (`ruggher-app/.env`)

```bash
EXPO_PUBLIC_API_URL=https://ruggher-backend.onrender.com
```

## 🗄️ Database

- **Production**: PostgreSQL hosted on Render
- **Tables**: `users`, `cycle_settings`, `logged_period_days`, `workouts`, `injuries`, `safety_contacts`, `workout_plans`, `unavailable_days`
- **Note**: Rugby events are stored in the `workouts` table with a `rugby_type` field (Training/Match)

## 📡 API Routes

| Prefix | Description |
|--------|-------------|
| `/auth` | Registration, login, email verification, password reset |
| `/cycle` | Cycle settings, period logging, phase retrieval |
| `/workouts` | Workout logging, rugby event scheduling, completion/skip |
| `/injuries` | Injury tracking, recovery status, history |
| `/safety-contacts` | Emergency contact management |
| `/users` | Profile management, password change, account deletion |
| `/ai` | AI workout plan generation, regeneration, unavailable days |

## 🔄 Deployment

### Backend (Render)

```bash
cd ~/Desktop/RuggHER/ruggher-backend
git push github main
```

Automatically deploys to: [https://ruggher-backend.onrender.com](https://ruggher-backend.onrender.com)

### Frontend (EAS Build)

**iOS**: Builds are automatically submitted to TestFlight.  
**Android**: Builds generate APK files for direct installation.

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

## 📝 Important Notes

### Cycle Phase Calculation
- **Ovulation**: Always calculated as `cycle length − 14 days` before next period
- **Implementation**: Centralized in `src/utils/cycleHelpers.ts` for consistency across all screens
- **Next Period Prediction**: `last period start date + cycle length`

### Health Data Integration
- Requires **development build** for HealthKit (iOS) and Health Connect (Android) access
- **Not available** in Expo Go
- Must build with EAS Build to enable health features

### Date Formats
- **User-facing dates**: DD/MM/YYYY (British format)
- **API/Database**: YYYY-MM-DD (ISO format)
- **Time**: HH:MM (24-hour format)

### AI Workout Generation
- Plans regenerate automatically when rugby events, injuries, or availability changes
- First-time plan generates during signup (15-30 seconds)
- Intensity rules: Menstrual = low, Follicular = high, Ovulation = high, Luteal = moderate

## 📊 User Evaluation

- **Participants**: 17 female rugby players
- **Platforms**: 58.8% iOS, 41.2% Android
- **Experience**: 58.8% with 5+ years rugby experience
- **Key Results**:
  - 88.2% strongly agree app is needed for female rugby players
  - 82.4% would recommend to teammates
  - 94.2% rated recommendation positively (4 or 5/5)
  - 82.4% reported injury risk feature taught them something new

## 👩‍💻 Author

**Léonor Parker**  
MSci Computer Science, University of Birmingham (2025-26)  
Student ID: 2484502  
**Supervisor**: Dr Tao Chen  
**Submission Deadline**: March 27, 2026

## 🙏 Acknowledgements

- **Anthropic** for Claude API
- **Render** for backend hosting
- **Expo & EAS Build** for cross-platform development
- **University of Birmingham School of Computer Science**
- **17 female rugby players** who participated in user evaluation

---

**Note**: This is a research project developed for educational purposes. The app is not a medical device and should not be used as a substitute for professional medical advice.
