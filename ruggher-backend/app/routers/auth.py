"""
Authentication Router - Handles user registration, login, and JWT token management.
"""

from fastapi import APIRouter, Depends, HTTPException, status, Header, BackgroundTasks
from sqlalchemy.orm import Session
import bcrypt
import re
from jose import JWTError, jwt
from datetime import datetime, timedelta
from typing import Optional
import os
import json
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import secrets
from pydantic import BaseModel

from app.database import get_db
from app.models import User, CycleSettings
from app.schemas import UserCreate, UserLogin, Token

router = APIRouter(prefix="/auth", tags=["Authentication"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

# Email Configuration
SMTP_SERVER = os.getenv("SMTP_SERVER")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:8081")


class VerifyEmailRequest(BaseModel):
    email: str
    code: str


class ResendVerificationRequest(BaseModel):
    email: str

class ForgotPasswordRequest(BaseModel):
    email: str


class VerifyResetCodeRequest(BaseModel):
    email: str
    code: str


class ResetPasswordRequest(BaseModel):
    email: str
    code: str
    new_password: str

def validate_password(password: str) -> None:
    """Validate password meets security requirements"""
    errors = []

    if len(password) < 8:
        errors.append("at least 8 characters")
    if not re.search(r'[A-Z]', password):
        errors.append("one uppercase letter")
    if not re.search(r'[a-z]', password):
        errors.append("one lowercase letter")
    if not re.search(r'[0-9]', password):
        errors.append("one number")
    if not re.search(r'[!@#$%^&*(),.?":{}|<>]', password):
        errors.append("one special character")

    if errors:
        raise HTTPException(
            status_code=400,
            detail=f"Password must contain: {', '.join(errors)}"
        )


def send_verification_email(email: str, token: str):
    """Send verification email to user"""
    try:
        msg = MIMEMultipart()
        msg['From'] = SMTP_USERNAME
        msg['To'] = email
        msg['Subject'] = "Verify your RuggHER account"

        body = f"""
Welcome to RuggHER!

Your verification code is: {token}

Please enter this code in the app to verify your email address.

This code will expire in 24 hours.

If you didn't create this account, please ignore this email.

Best regards,
The RuggHER Team
        """

        msg.attach(MIMEText(body, 'plain'))

        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()

        print(f"✅ Verification email sent to {email}")
    except Exception as e:
        print(f"❌ Failed to send email: {e}")

def send_reset_email(email: str, code: str):
    """Send password reset code to user"""
    try:
        msg = MIMEMultipart()
        msg['From'] = SMTP_USERNAME
        msg['To'] = email
        msg['Subject'] = "RuggHER - Password Reset Code"

        body = f"""
You requested a password reset for your RuggHER account.

Your reset code is: {code}

Enter this code in the app to reset your password.

This code will expire in 1 hour.

If you didn't request this, please ignore this email. Your password will remain unchanged.

Best regards,
The RuggHER Team
        """

        msg.attach(MIMEText(body, 'plain'))

        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()

        print(f"✅ Reset email sent to {email}")
    except Exception as e:
        print(f"❌ Failed to send reset email: {e}")
def hash_password(password: str) -> str:
    """Hash a password using bcrypt"""
    password_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain text password against a bcrypt hash"""
    password_bytes = plain_password.encode('utf-8')
    hashed_bytes = hashed_password.encode('utf-8')
    return bcrypt.checkpw(password_bytes, hashed_bytes)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Create a JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(user_data: UserCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Register a new user account"""
    # Validate password strength
    validate_password(user_data.password)

    # Check if email already exists
    existing_user = db.query(User).filter(User.email == user_data.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Parse date of birth
    try:
        dob = datetime.strptime(user_data.date_of_birth, "%d/%m/%Y").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Expected DD/MM/YYYY"
        )

    # Generate 6-digit verification PIN
    verification_token = str(secrets.randbelow(900000) + 100000)
    token_expires = datetime.utcnow() + timedelta(hours=24)

    # Create new user
    new_user = User(
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        date_of_birth=dob,
        height=user_data.height,
        weight=user_data.weight,
        rugby_position=user_data.rugby_position,
        created_at=datetime.utcnow(),
        email_verified=False,
        verification_token=verification_token,
        verification_token_expires=token_expires
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Parse last period date and calculate current cycle day
    from datetime import date
    from app.models import LoggedPeriodDay

    try:
        last_period = datetime.strptime(user_data.last_period_date, "%d/%m/%Y").date()
        today = date.today()
        days_since_period = (today - last_period).days
        current_cycle_day = (days_since_period % user_data.cycle_length) + 1
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid last period date format. Expected DD/MM/YYYY"
        )

    # Initialize cycle settings with user-provided values
    cycle_settings = CycleSettings(
        user_id=new_user.id,
        cycle_length=user_data.cycle_length,
        period_length=user_data.period_length
    )
    db.add(cycle_settings)
    db.commit()

    # Log the period days from last period
    for i in range(user_data.period_length):
        period_day = last_period + timedelta(days=i)
        if period_day <= today:
            logged_day = LoggedPeriodDay(
                user_id=new_user.id,
                date=period_day
            )
            db.add(logged_day)
    db.commit()

    # Generate initial AI workout plan
    try:
        from app.ai.gemini_generator import generate_4week_workout_plan
        from app.models import WorkoutPlan

        cycle_phase = None
        injury_risk = 0
        recent_workouts = []
        current_injuries = []
        unavailable_days = []

        user_profile = {
            'age': datetime.utcnow().year - dob.year,
            'height': new_user.height,
            'weight': new_user.weight,
            'position': new_user.rugby_position,
        }

        plan_data = generate_4week_workout_plan(
            user_profile=user_profile,
            cycle_phase=cycle_phase,
            current_cycle_day=current_cycle_day,
            cycle_length=user_data.cycle_length,
            period_length=user_data.period_length,
            injury_risk=injury_risk,
            recent_workouts=recent_workouts,
            current_injuries=current_injuries,
            unavailable_days=unavailable_days
        )

        new_plan = WorkoutPlan(
            user_id=new_user.id,
            plan_data=json.dumps(plan_data)
        )
        db.add(new_plan)
        db.commit()
    except Exception as e:
        import traceback
        print(f"❌ AI GENERATION ERROR: {e}")
        print(f"❌ FULL TRACEBACK: {traceback.format_exc()}")

    # Send verification email in background (non-blocking)
    background_tasks.add_task(send_verification_email, new_user.email, verification_token)

    # Generate JWT token (user can browse app but needs to verify email)
    access_token = create_access_token(data={"user_id": new_user.id})

    return {
        "success": True,
        "message": "Account created! Please check your email to verify your account.",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "first_name": new_user.first_name,
            "last_name": new_user.last_name
        },
        "email_verification_required": True
    }


@router.post("/login")
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    """Authenticate user with email and password"""
    user = db.query(User).filter(User.email == credentials.email).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Check if email is verified
    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email before logging in"
        )

    # Generate JWT token
    access_token = create_access_token(data={"user_id": user.id})

    return {
        "success": True,
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name
        }
    }


@router.post("/verify-email")
def verify_email(request: VerifyEmailRequest, db: Session = Depends(get_db)):
    """Verify user's email with PIN code"""
    user = db.query(User).filter(User.email == request.email).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.email_verified:
        raise HTTPException(status_code=400, detail="Email already verified")

    if user.verification_token != request.code:
        raise HTTPException(status_code=400, detail="Invalid verification code")

    if user.verification_token_expires < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Verification code expired")

    # Mark as verified
    user.email_verified = True
    user.verification_token = None
    user.verification_token_expires = None
    db.commit()

    return {"success": True, "message": "Email verified successfully!"}


@router.post("/resend-verification")
def resend_verification(request: ResendVerificationRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Resend verification email"""
    user = db.query(User).filter(User.email == request.email).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.email_verified:
        raise HTTPException(status_code=400, detail="Email already verified")

    # Generate new 6-digit PIN
    verification_token = str(secrets.randbelow(900000) + 100000)
    token_expires = datetime.utcnow() + timedelta(hours=24)

    user.verification_token = verification_token
    user.verification_token_expires = token_expires
    db.commit()

    # Send email in background
    background_tasks.add_task(send_verification_email, request.email, verification_token)

    return {"success": True, "message": "Verification code sent"}


@router.get("/me")
def get_current_user(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """Get current authenticated user's profile"""
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = authorization.replace('Bearer ', '')

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "id": user.id,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "date_of_birth": user.date_of_birth,
        "height": user.height,
        "weight": user.weight,
        "rugby_position": user.rugby_position
    }


@router.post("/forgot-password")
def forgot_password(request: ForgotPasswordRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Send password reset code to user's email"""
    user = db.query(User).filter(User.email == request.email).first()

    # Always return success to prevent email enumeration
    if not user:
        return {
            "success": True,
            "message": "If that email exists, a reset code has been sent"
        }

    # Generate 6-digit reset code
    reset_code = str(secrets.randbelow(900000) + 100000)
    user.verification_token = reset_code
    user.verification_token_expires = datetime.utcnow() + timedelta(hours=1)
    db.commit()

    # Send reset email in background
    background_tasks.add_task(send_reset_email, request.email, reset_code)

    return {
        "success": True,
        "message": "If that email exists, a reset code has been sent"
    }


@router.post("/verify-reset-code")
def verify_reset_code(request: VerifyResetCodeRequest, db: Session = Depends(get_db)):
    """Verify the password reset code"""
    user = db.query(User).filter(User.email == request.email).first()

    if not user:
        raise HTTPException(status_code=400, detail="Invalid email or code")

    if not user.verification_token or user.verification_token != request.code:
        raise HTTPException(status_code=400, detail="Invalid reset code")

    if user.verification_token_expires < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Reset code has expired")

    return {"success": True, "message": "Code verified"}


@router.post("/reset-password")
def reset_password(request: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Reset password using verified code"""
    user = db.query(User).filter(User.email == request.email).first()

    if not user:
        raise HTTPException(status_code=400, detail="Invalid request")

    # Verify code again for security
    if not user.verification_token or user.verification_token != request.code:
        raise HTTPException(status_code=400, detail="Invalid reset code")

    if user.verification_token_expires < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Reset code has expired")

    # Validate new password
    validate_password(request.new_password)

    # Update password and clear reset token
    user.hashed_password = hash_password(request.new_password)
    user.verification_token = None
    user.verification_token_expires = None
    db.commit()

    return {"success": True, "message": "Password reset successfully"}


@router.post("/change-password")
def change_password(
        user_id: int,
        current_password: str,
        new_password: str,
        db: Session = Depends(get_db)
):
    """Change user password"""
    validate_password(new_password)

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if not verify_password(current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )

    user.hashed_password = hash_password(new_password)
    db.commit()

    return {
        "success": True,
        "message": "Password changed successfully"
    }