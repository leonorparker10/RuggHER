"""
Main FastAPI Application - Entry point for RuggHER backend server.

API Structure:
- /auth - Authentication and user registration
- /cycle - Menstrual cycle tracking
- /users - User profile management
- /workouts - Run, gym, and rugby event tracking
- /injuries - Injury management and risk assessment
- /safety-contacts - Emergency contact management

Configuration:
- CORS enabled for mobile app access (all origins)
- SQLAlchemy database connection
- Automatic API documentation at /docs
"""

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db, engine
from app import models
from app.routers import auth, cycle, users, workouts, injuries, safety_contacts, ai

# Initialize FastAPI application
app = FastAPI(
    title="RuggHER API",
    description="AI-powered women's rugby training app",
    version="1.0.0"
)

# Configure CORS middleware for mobile app access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # Allow all origins (mobile app)
    allow_credentials=True,        # Allow cookies/auth headers
    allow_methods=["*"],           # Allow all HTTP methods
    allow_headers=["*"],           # Allow all headers
)

# Register API routers
app.include_router(auth.router)
app.include_router(cycle.router)
app.include_router(users.router)
app.include_router(workouts.router)
app.include_router(injuries.router)
app.include_router(safety_contacts.router)
app.include_router(ai.router, prefix="/ai", tags=["AI"])

@app.get("/")
def read_root():
    """
    Root endpoint - API status and version information.
    """
    return {
        "message": "RuggHER Backend is running!",
        "version": "1.0.0",
        "status": "Healthy"
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """
    Health check endpoint - verifies API and database connectivity.
    Returns 'healthy' if database connection succeeds, 'unhealthy' otherwise.
    """
    try:
        # Test database connection with simple query
        db.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}


@app.on_event("startup")
def on_startup():
    """Create database tables on startup if they don't exist."""
    models.Base.metadata.create_all(bind=engine)
