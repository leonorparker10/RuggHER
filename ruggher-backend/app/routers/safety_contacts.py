"""
Safety Contacts Router - Manages emergency contact information for rugby players.

Endpoints:
- POST /safety-contacts - Create new emergency contact
- GET /safety-contacts - Get all contacts (sorted by priority)
- PUT /safety-contacts/{id} - Update contact information
- DELETE /safety-contacts/{id} - Delete contact

Purpose:
Emergency contacts for contact sports safety. Enables quick calling in case of:
- On-field injuries during matches/training
- Medical emergencies
- Incident reporting

Contacts are prioritized (1 = highest priority) for quick access during emergencies.
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from typing import Optional, List
from pydantic import BaseModel
import os
from jose import jwt, JWTError
from ..database import get_db
from ..models import SafetyContact

router = APIRouter(prefix="/safety-contacts", tags=["safety_contacts"])

# JWT Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this")
ALGORITHM = "HS256"


def get_current_user_id(authorization: Optional[str] = Header(None)) -> int:
    """
    Extract and validate user_id from JWT token.
    Returns user_id if token is valid, raises 401 error otherwise.
    """
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = authorization.replace('Bearer ', '')
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


# Pydantic Models for request/response validation
class SafetyContactCreate(BaseModel):
    """Request schema for creating an emergency contact"""
    name: str                    # Contact's full name
    phone: str                   # Phone number (validated on frontend)
    contact_relationship: str    # e.g., "Parent", "Partner", "Coach", "Doctor"
    priority: int                # 1 = highest priority (for ordering)


class SafetyContactUpdate(BaseModel):
    """Request schema for updating a contact (all fields optional)"""
    name: Optional[str] = None
    phone: Optional[str] = None
    contact_relationship: Optional[str] = None
    priority: Optional[int] = None


class SafetyContactResponse(BaseModel):
    """Response schema for emergency contact data"""
    id: int
    name: str
    phone: str
    contact_relationship: str
    priority: int

    class Config:
        from_attributes = True


@router.post("/", response_model=SafetyContactResponse)
def create_contact(
        contact: SafetyContactCreate,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Create a new emergency contact.
    Phone validation (format, length) is handled on frontend.
    """
    user_id = get_current_user_id(authorization)

    new_contact = SafetyContact(
        user_id=user_id,
        name=contact.name,
        phone=contact.phone,
        contact_relationship=contact.contact_relationship,
        priority=contact.priority
    )

    db.add(new_contact)
    db.commit()
    db.refresh(new_contact)

    return new_contact


@router.get("/", response_model=List[SafetyContactResponse])
def get_contacts(
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Get all emergency contacts for the user, sorted by priority.
    Priority 1 = highest priority (called first in emergencies).
    """
    user_id = get_current_user_id(authorization)

    # Fetch contacts sorted by priority (1, 2, 3, etc.)
    contacts = db.query(SafetyContact).filter(
        SafetyContact.user_id == user_id
    ).order_by(SafetyContact.priority).all()

    return contacts


@router.put("/{contact_id}", response_model=SafetyContactResponse)
def update_contact(
        contact_id: int,
        contact_update: SafetyContactUpdate,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Update an emergency contact (partial updates supported).
    Only provided fields are updated, others remain unchanged.
    """
    user_id = get_current_user_id(authorization)

    # Find contact (ensures user owns this contact)
    contact = db.query(SafetyContact).filter(
        SafetyContact.id == contact_id,
        SafetyContact.user_id == user_id
    ).first()

    if not contact:
        raise HTTPException(status_code=404, detail="Contact not found")

    # Update only provided fields (partial update)
    if contact_update.name is not None:
        contact.name = contact_update.name
    if contact_update.phone is not None:
        contact.phone = contact_update.phone
    if contact_update.contact_relationship is not None:
        contact.contact_relationship = contact_update.contact_relationship
    if contact_update.priority is not None:
        contact.priority = contact_update.priority

    db.commit()
    db.refresh(contact)

    return contact


@router.delete("/{contact_id}")
def delete_contact(
        contact_id: int,
        authorization: Optional[str] = Header(None),
        db: Session = Depends(get_db)
):
    """
    Permanently delete an emergency contact.
    Ensures user can only delete their own contacts.
    """
    user_id = get_current_user_id(authorization)

    # Find contact (ensures user owns this contact)
    contact = db.query(SafetyContact).filter(
        SafetyContact.id == contact_id,
        SafetyContact.user_id == user_id
    ).first()

    if not contact:
        raise HTTPException(status_code=404, detail="Contact not found")

    # Permanently delete from database
    db.delete(contact)
    db.commit()

    return {"message": "Contact deleted successfully"}