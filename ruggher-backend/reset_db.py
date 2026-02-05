from app.database import drop_tables, create_tables

if __name__ == "__main__":
    print("Dropping all tables...")
    drop_tables()
    print("Creating fresh tables...")
    create_tables()
    print("Database reset complete!")
