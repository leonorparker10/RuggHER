# create_database.py
"""
Database Table Creation Script - Run once to initialize RuggHER database.

Creates all SQLAlchemy tables defined in app/models.py.
Verifies table creation and provides helpful error messages.

Usage:
    python create_database.py

Prerequisites:
    - PostgreSQL running locally
    - Database 'ruggher' exists
    - DATABASE_URL set in .env file
"""

import sys
from pathlib import Path

# Add parent directory to path for module imports
sys.path.append(str(Path(__file__).parent))

from app.database import create_tables, engine
from app import models  # Import triggers table registration with Base


def main():
    """
    Create all database tables and verify successful creation.

    Prints formatted output showing:
    - Progress during table creation
    - List of created tables
    - Success confirmation or error details
    """
    print("═" * 60)
    print("  CREATING RUGGHER DATABASE TABLES")
    print("═" * 60)
    print()

    try:
        # Create all tables defined in models.py
        create_tables()

        # Verify tables were created successfully
        from sqlalchemy import inspect
        inspector = inspect(engine)
        table_names = inspector.get_table_names()

        # Display created tables
        print(f"\nSuccessfully created {len(table_names)} tables:")
        for table_name in sorted(table_names):
            print(f"   - {table_name}")

        # Success confirmation
        print("\n" + "═" * 60)
        print("  DATABASE SETUP COMPLETE!")
        print("═" * 60)
        print("\nYou can now run: uvicorn app.main:app --reload --host 0.0.0.0")

    except Exception as e:
        # Handle errors with helpful troubleshooting steps
        print(f"\nError creating tables: {e}")
        print("\nPlease check:")
        print("1. PostgreSQL is running")
        print("2. Database 'ruggher' exists")
        print("3. DATABASE_URL in .env is correct")
        sys.exit(1)  # Exit with error code


if __name__ == "__main__":
    main()