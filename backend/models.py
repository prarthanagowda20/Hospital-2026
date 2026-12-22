from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
)
from sqlalchemy.orm import relationship
from database import Base


def utc_now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(128), nullable=False)
    role = Column(String(32), nullable=False)  # admin, doctor, nurse, receptionist
    department = Column(String(128), nullable=True)
    password_hash = Column(String(256), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)


class Floor(Base):
    __tablename__ = "floors"

    id = Column(Integer, primary_key=True, index=True)
    floor_number = Column(Integer, unique=True, nullable=False, index=True)
    name = Column(String(128), nullable=False)
    subtitle = Column(String(256), nullable=False)
    description = Column(Text, nullable=False)
    theme_color = Column(String(32), nullable=False, default="#0ea5e9")

    rooms = relationship("Room", back_populates="floor", cascade="all, delete-orphan")


class Room(Base):
    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True, index=True)
    room_number = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(128), nullable=False)
    floor_id = Column(Integer, ForeignKey("floors.id", ondelete="CASCADE"), nullable=False)
    floor_number = Column(Integer, nullable=False, index=True)
    department = Column(String(128), nullable=False, index=True)
    room_type = Column(String(64), nullable=False)  # reception, emergency, opd, diagnostic, ward, private, ot, pacu, icu, isolation, specialty, rehab, support
    # Status: available (Green), occupied (Red), reserved (Yellow), cleaning (Blue), maintenance (Blue), isolation (Purple)
    status = Column(String(32), nullable=False, default="available")
    is_allocatable = Column(Boolean, default=True)
    is_isolation = Column(Boolean, default=False)
    total_beds = Column(Integer, nullable=False, default=1)
    equipment = Column(Text, nullable=False, default="[]")  # JSON string list
    # 3D Layout Coordinates relative to floor center
    pos_x = Column(Float, nullable=False, default=0.0)
    pos_z = Column(Float, nullable=False, default=0.0)
    width = Column(Float, nullable=False, default=4.0)
    depth = Column(Float, nullable=False, default=4.0)
    wing = Column(String(32), nullable=False, default="north")  # north, south, east, west, center

    floor = relationship("Floor", back_populates="rooms")
    beds = relationship("Bed", back_populates="room", cascade="all, delete-orphan")
    patients = relationship("Patient", back_populates="room")


class Bed(Base):
    __tablename__ = "beds"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False)
    bed_label = Column(String(32), nullable=False)
    is_occupied = Column(Boolean, default=False)
    is_reserved = Column(Boolean, default=False)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, unique=True)

    room = relationship("Room", back_populates="beds")
    patient = relationship("Patient", foreign_keys=[patient_id])


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    patient_code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(128), nullable=False, index=True)
    age = Column(Integer, nullable=False)
    gender = Column(String(32), nullable=False)
    medical_condition = Column(String(256), nullable=False)
    symptoms = Column(Text, nullable=False)
    emergency_level = Column(String(32), nullable=False, default="moderate")  # low, moderate, high, critical
    requires_isolation = Column(Boolean, default=False)
    status = Column(String(32), nullable=False, default="waiting")  # waiting, pending_approval, admitted, discharged
    assigned_room_id = Column(Integer, ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    assigned_bed_id = Column(Integer, nullable=True)
    assigned_floor = Column(Integer, nullable=True)
    admitted_at = Column(DateTime, nullable=True)
    discharged_at = Column(DateTime, nullable=True)
    registered_by = Column(String(64), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    room = relationship("Room", back_populates="patients", foreign_keys=[assigned_room_id])


class AllocationRequest(Base):
    __tablename__ = "allocation_requests"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    suggested_room_id = Column(Integer, ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    selected_room_id = Column(Integer, ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    ai_score = Column(Float, nullable=False, default=0.0)
    ai_reasoning = Column(Text, nullable=False, default="[]")  # JSON list of reasons
    alternatives_json = Column(Text, nullable=False, default="[]")
    status = Column(String(32), nullable=False, default="pending")  # pending, approved, rejected
    requested_by = Column(String(64), nullable=True)
    reviewed_by = Column(String(64), nullable=True)
    review_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)
    reviewed_at = Column(DateTime, nullable=True)

    patient = relationship("Patient")
    suggested_room = relationship("Room", foreign_keys=[suggested_room_id])
    selected_room = relationship("Room", foreign_keys=[selected_room_id])


class AllocationHistory(Base):
    __tablename__ = "allocation_history"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    patient_name = Column(String(128), nullable=False)
    patient_code = Column(String(32), nullable=False)
    room_id = Column(Integer, ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    room_number = Column(String(32), nullable=False)
    floor_number = Column(Integer, nullable=False)
    department = Column(String(128), nullable=False)
    action = Column(String(64), nullable=False)  # allocated, transferred_in, transferred_out, discharged, cleaning_confirmed
    performed_by = Column(String(64), nullable=False)
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=utc_now)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String(32), nullable=False, default="info")  # info, success, warning, critical
    category = Column(String(64), nullable=False, default="system")  # allocation, emergency, discharge, cleaning, alert
    room_number = Column(String(32), nullable=True)
    floor_number = Column(Integer, nullable=True)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)
