# reset_database.py
"""
Database Reset Script - Drops and recreates all tables with fresh schema.

WARNING: This is a DESTRUCTIVE operation that deletes ALL data permanently.
Use only for development or when schema changes require a full reset.

Usage:
    python reset_database.py

What it does:
    1. Prompts for confirmation (requires typing "yes")
    2. Drops all existing tables with CASCADE (handles foreign keys)
    3. Creates all tables from current models.py definitions
    4. Verifies successful creation

Prerequisites:
    - PostgreSQL running locally
    - DATABASE_URL set in .env file
"""

import sys
from pathlib import Path

# Add parent directory to path for module imports
sys.path.append(str(Path(__file__).parent))

from app.database import Base, engine
from app import models  # Import triggers table registration with Base
from sqlalchemy import text


def main():
    """
    Drop all tables and recreate with current schema.

    Requires explicit user confirmation before proceeding.
    Uses CASCADE to handle foreign key dependencies automatically.
    """
    print("=" * 60)
    print("  WARNING: DROPPING ALL TABLES")
    print("=" * 60)
    print()

    # Require explicit confirmation to prevent accidental data loss
    response = input("This will DELETE ALL DATA. Continue? (yes/no): ")

    if response.lower() != "yes":
        print("Cancelled")
        return

    try:
        # Drop all existing tables with CASCADE for foreign key handling
        print("\nDropping all tables with CASCADE...")

        with engine.connect() as conn:
            # Query PostgreSQL system tables for all user tables
            result = conn.execute(text("""
                SELECT tablename FROM pg_tables 
                WHERE schemaname = 'public'
            """))
            tables = [row[0] for row in result]

            if tables:
                print(f"   Found {len(tables)} existing tables to drop")
                for table in tables:
                    # DROP CASCADE removes dependent objects automatically
                    conn.execute(text(f'DROP TABLE IF EXISTS "{table}" CASCADE'))
                    print(f"   Dropped {table}")
                conn.commit()
            else:
                print("   No existing tables found")

        print("All old tables dropped")

        # Create all tables from current models.py definitions
        print("\nCreating new tables...")
        Base.metadata.create_all(bind=engine)

        # Verify tables were created successfully
        from sqlalchemy import inspect
        inspector = inspect(engine)
        table_names = inspector.get_table_names()

        print(f"\nSuccessfully created {len(table_names)} tables:")
        for table_name in sorted(table_names):
            print(f"   - {table_name}")

        # Success confirmation
        print("\n" + "=" * 60)
        print("  DATABASE RESET COMPLETE!")
        print("=" * 60)
        print("\nYou can now run: uvicorn app.main:app --reload --host 0.0.0.0")

    except Exception as e:
        # Handle errors with error message
        print(f"\nError: {e}")
        sys.exit(1)  # Exit with error code


if __name__ == "__main__":
    main()