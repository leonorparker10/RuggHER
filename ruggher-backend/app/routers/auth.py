"""
Authentication Router - Handles user registration, login, and JWT token management.

Endpoints:
- POST /auth/signup - Register new user with profile data
- POST /auth/login - Authenticate user and return JWT token
- GET /auth/me - Get current user profile from token
- POST /auth/change-password - Update user password
- POST /auth/forgot-password - Initiate password reset (stub)

Security:
- Passwords hashed with bcrypt
- JWT tokens for stateless authentication
- Token expiry: 24 hours (configurable)
"""

from fastapi import APIRouter, Depends, HTTPException, status, Header
from sqlalchemy.orm import Session
import bcrypt
from jose import JWTError, jwt
from datetime import datetime, timedelta
from typing import Optional
import os

from app.database import get_db
from app.models import User, CycleSettings
from app.schemas import UserCreate, UserLogin, Token

router = APIRouter(prefix="/auth", tags=["Authentication"])

# JWT Configuration - Load from environment variables for security
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))  # 24 hours


def hash_password(password: str) -> str:
    """
    Hash a password using bcrypt with automatic salt generation.
    Returns UTF-8 encoded hash string for database storage.
    """
    password_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify a plain text password against a bcrypt hash.
    Returns True if password matches, False otherwise.
    """
    password_bytes = plain_password.encode('utf-8')
    hashed_bytes = hashed_password.encode('utf-8')
    return bcrypt.checkpw(password_bytes, hashed_bytes)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """
    Create a JWT access token with user data and expiration time.
    Default expiry: 24 hours (configurable via ACCESS_TOKEN_EXPIRE_MINUTES).
    """
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(user_data: UserCreate, db: Session = Depends(get_db)):
    """
    Register a new user account.

    Creates user profile, hashes password, initializes default cycle settings (28-day cycle, 5-day period),
    and returns JWT token for immediate authentication.
    """
    # Check if email already exists
    existing_user = db.query(User).filter(User.email == user_data.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Parse date of birth (expects DD/MM/YYYY format from frontend)
    try:
        dob = datetime.strptime(user_data.date_of_birth, "%d/%m/%Y").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Expected DD/MM/YYYY"
        )

    # Create new user with hashed password
    new_user = User(
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        date_of_birth=dob,
        height=user_data.height,
        weight=user_data.weight,
        rugby_position=user_data.rugby_position,
        created_at=datetime.utcnow()
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Initialize default cycle settings (28-day cycle, 5-day period)
    default_cycle_settings = CycleSettings(
        user_id=new_user.id,
        cycle_length=28,
        period_length=5
    )
    db.add(default_cycle_settings)
    db.commit()

    # Generate JWT token for immediate login
    access_token = create_access_token(data={"user_id": new_user.id})

    return {
        "success": True,
        "message": "Account created successfully",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "first_name": new_user.first_name,
            "last_name": new_user.last_name
        }
    }


@router.post("/login")
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    """
    Authenticate user with email and password.

    Verifies credentials against bcrypt hash and returns JWT token on success.
    Returns generic error message for security (don't reveal if email exists).
    """
    # Find user by email
    user = db.query(User).filter(User.email == credentials.email).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Verify password against bcrypt hash
    if not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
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


@router.get("/me")
def get_current_user(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get current authenticated user's profile from JWT token.

    Extracts user_id from JWT token in Authorization header,
    validates token, and returns full user profile.
    """
    # Extract token from Authorization header (format: "Bearer <token>")
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = authorization.replace('Bearer ', '')

    # Decode and validate JWT token
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

    # Fetch user from database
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
def forgot_password(email: str, db: Session = Depends(get_db)):
    """
    Password reset endpoint (currently a stub).

    Always returns success to prevent email enumeration attacks.
    TODO: Implement email sending with reset token.
    """
    user = db.query(User).filter(User.email == email).first()
    # Always return success (security: don't reveal if email exists)
    return {
        "success": True,
        "message": "If that email exists, a reset code has been sent"
    }


@router.post("/change-password")
def change_password(
        user_id: int,
        current_password: str,
        new_password: str,
        db: Session = Depends(get_db)
):
    """
    Change user password after verifying current password.

    Requires current password for security.
    New password is hashed with bcrypt before storage.
    """
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Verify current password before allowing change
    if not verify_password(current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )

    # Hash and save new password
    user.hashed_password = hash_password(new_password)
    db.commit()

    return {
        "success": True,
        "message": "Password changed successfully"
    }