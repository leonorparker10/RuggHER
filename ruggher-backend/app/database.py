"""
Database Configuration - SQLAlchemy setup for PostgreSQL connection.

Components:
- Engine: Database connection with connection pooling
- SessionLocal: Session factory for database transactions
- Base: Declarative base class for all models
- get_db(): Dependency injection for FastAPI endpoints

Configuration:
Database URL is loaded from .env file (DATABASE_URL environment variable).
Connection pooling configured with health checks and recycling.
"""

from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
import os

# Load environment variables from .env file
load_dotenv()

# Get database URL from environment (format: postgresql://user:pass@host:port/dbname)
DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("DATABASE_URL not found in .env file!")

# Create SQLAlchemy engine with connection pooling
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,    # Check connection health before using
    pool_recycle=3600,     # Recycle connections after 1 hour
)

# Create SessionLocal class for database sessions
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create Base class for models (all models inherit from this)
Base = declarative_base()


def get_db():
    """
    Database session dependency for FastAPI endpoints.

    Usage in endpoints:
        def my_endpoint(db: Session = Depends(get_db)):
            # Use db here

    Automatically closes session after request completes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
    """
    Create all database tables based on models.
    Run this once during initial setup or after model changes.
    """
    Base.metadata.create_all(bind=engine)
    print("All database tables created successfully!")


def drop_tables():
    """
    Drop all database tables and delete all data.
    WARNING: This is destructive and cannot be undone!
    """
    Base.metadata.drop_all(bind=engine)
    print("WARNING: All database tables dropped!")