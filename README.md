# RuggHER:

Mobile app for women rugby players to optimise training and performance based on menstrual cycle and track injury risk.


## Tech Stack

**Frontend:** React Native, Expo, TypeScript  
**Backend:** FastAPI, PostgreSQL

## Project Structure

- `ruggher-app/` - Mobile application
- `ruggher-backend/` - REST API

## How to Run

### Backend
```bash
cd ruggher-backend
pip3 install -r requirements.txt
python3 create_database.py
python3 -m uvicorn app.main:app --reload --host 0.0.0.0
```

Server: `http://0.0.0.0:8000`

### Frontend
```bash
cd ruggher-app
npm install
npm start
```

Scan QR code with Expo Go app.

Update IP address in `ruggher-app/src/services/api.ts`

## Features

**Home** - Injury risk assessment, weekly stats, cycle phase, next event

**Cycle** - Period logging with colour-coded phases (Menstrual, Follicular, Ovulation, Luteal)

**Workouts** - Log runs and gym sessions, schedule rugby events

**Injuries** - Track injuries and recovery, view risk based on cycle and training load

**Safety** - Emergency contacts with GPS alert system

**Settings** - Profile, password, cycle settings, account management

## Database Tables

users, cycle_settings, period_days, workouts, rugby_events, injuries, safety_contacts

## API Routes

`/auth` `/cycle` `/workouts` `/injuries` `/safety-contacts` `/users`

`/auth` `/cycle` `/workouts` `/injuries` `/safety-contacts` `/users`