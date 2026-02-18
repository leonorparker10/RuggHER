# app/models.py
"""
Database Models - SQLAlchemy ORM models for RuggHER application.

Models:
- User: Core user account, authentication, and profile data
- CycleSettings: Menstrual cycle tracking configuration (one-to-one with User)
- LoggedPeriodDay: Individual period day logs for cycle tracking
- Workout: Exercise records (runs, gym sessions, rugby events)
- Injury: Injury tracking and recovery monitoring
- SafetyContact: Emergency contact information with priority ordering

All models use SQLAlchemy's declarative base and include relationships for data integrity.
Indexed fields enable fast queries on email, user_id lookups.
"""

from sqlalchemy import Column, Integer, String, Date, ForeignKey, DateTime, Text, Boolean, Float, Time
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base


class User(Base):
    """
    User account and profile information.
    Central table with one-to-many relationships to all user-specific data.
    """
    __tablename__ = "users"

    # Primary key and authentication
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)  # Unique login identifier
    hashed_password = Column(String)  # Bcrypt hash, never store plain text
    email_verified = Column(Boolean, default=False, nullable=False)
    verification_token = Column(String, nullable=True)
    verification_token_expires = Column(DateTime, nullable=True)
    # Personal information
    first_name = Column(String)
    last_name = Column(String)
    date_of_birth = Column(Date, nullable=True)  # Optional for privacy

    # Physical profile for health calculations
    height = Column(Float)  # Centimeters
    weight = Column(Float)  # Kilograms
    rugby_position = Column(String)  # Primary playing position

    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships - User owns all related data
    cycle_settings = relationship("CycleSettings", back_populates="user", uselist=False)  # One-to-one
    logged_period_days = relationship("LoggedPeriodDay", back_populates="user")
    workouts = relationship("Workout", back_populates="user")
    injuries = relationship("Injury", back_populates="user")
    safety_contacts = relationship("SafetyContact", back_populates="user")
    unavailable_days = relationship("UnavailableDay", back_populates="user")
    workout_plans = relationship("WorkoutPlan", back_populates="user")


class CycleSettings(Base):
    """
    Menstrual cycle configuration for accurate phase calculations.
    One-to-one relationship with User (each user has exactly one config).
    """
    __tablename__ = "cycle_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))

    # Customizable cycle parameters
    cycle_length = Column(Integer, default=28)  # Full cycle length (day 1 to day 1)
    period_length = Column(Integer, default=5)  # Duration of menstruation

    user = relationship("User", back_populates="cycle_settings")


class LoggedPeriodDay(Base):
    """
    Individual period day records for cycle tracking.
    Multiple records per user create period history for predictions.
    """
    __tablename__ = "logged_period_days"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    date = Column(Date)  # Date when period was logged

    user = relationship("User", back_populates="logged_period_days")


class Workout(Base):
    """
    Exercise and training session records.
    Polymorphic model supporting three types: runs, gym sessions, rugby events.
    Fields conditionally populated based on workout type.
    """
    __tablename__ = "workouts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    type = Column(String)  # 'run', 'gym', or 'rugby'
    date = Column(Date)  # Workout date

    # Run-specific fields (populated when type='run')
    distance = Column(Float, nullable=True)  # Kilometers
    duration = Column(String, nullable=True)  # HH:MM:SS format
    pace = Column(String, nullable=True)  # Calculated: min/km or min/mile

    # Gym-specific fields (populated when type='gym')
    exercises = Column(Text, nullable=True)  # JSON string: [{"name": "...", "sets": 3, "reps": 10, "weight": 60}]

    # Rugby-specific fields (populated when type='rugby')
    rugby_type = Column(String, nullable=True)  # 'training' or 'match'
    time = Column(String, nullable=True)  # HH:MM format
    location = Column(String, nullable=True)  # Venue name
    opponent = Column(String, nullable=True)  # For matches only
    duration_minutes = Column(Integer, nullable=True)  # Training duration in minutes
    warmup_time = Column(String, nullable=True)  # Match warm-up time HH:MM
    kickoff_time = Column(String, nullable=True)  # Match kick-off time HH:MM

    # Universal fields (all workout types)
    notes = Column(Text, nullable=True)  # User notes or AI recommendations
    completed = Column(Boolean, default=False)  # True = done, False = scheduled/skipped
    is_skipped = Column(Boolean, default=False)  # True if user skipped this workout
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="workouts")


class Injury(Base):
    """
    Injury tracking and recovery monitoring.
    Tracks injury history, severity, and recovery status for risk assessment.
    """
    __tablename__ = "injuries"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))

    # Injury details
    name = Column(String)  # Injury type (e.g., "ACL Tear", "Hamstring Strain")
    body_part = Column(String)  # Affected area (e.g., "Knee", "Ankle")
    date_occurred = Column(Date)  # When injury happened
    date_recovered = Column(Date, nullable=True)  # Recovery date (NULL if still injured)

    # Classification
    severity = Column(String)  # "Minor", "Moderate", or "Severe"
    status = Column(String, default="current")  # "current" or "recovered"

    # Additional information
    notes = Column(Text, nullable=True)  # Treatment notes, physio recommendations
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="injuries")


class SafetyContact(Base):
    """
    Emergency contact information with priority ordering.
    Contacts can be messaged automatically in emergency situations.
    """
    __tablename__ = "safety_contacts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))

    # Contact information
    name = Column(String)  # Full name
    phone = Column(String)  # Phone number for emergency SMS
    contact_relationship = Column(String)  # Relationship type (renamed to avoid SQLAlchemy keyword conflict)
    priority = Column(Integer)  # 1 = primary, 2 = secondary, etc.

    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="safety_contacts")

class UnavailableDay(Base):
    """Days when user cannot train."""
    __tablename__ = "unavailable_days"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    date = Column(Date)
    reason = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="unavailable_days")


class WorkoutPlan(Base):
    """AI-generated 4-week workout plans."""
    __tablename__ = "workout_plans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    plan_data = Column(Text)

    user = relationship("User", back_populates="workout_plans")