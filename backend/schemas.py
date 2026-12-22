from datetime import datetime
from typing import List, Optional, Any
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    department: Optional[str] = None
    permissions: List[str] = []


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class BedOut(BaseModel):
    id: int
    bed_label: str
    is_occupied: bool
    is_reserved: bool
    patient_id: Optional[int] = None
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    emergency_level: Optional[str] = None


class RoomOut(BaseModel):
    id: int
    room_number: str
    name: str
    floor_id: int
    floor_number: int
    department: str
    room_type: str
    status: str
    is_allocatable: bool
    is_isolation: bool
    total_beds: int
    occupied_beds: int
    reserved_beds: int
    available_beds: int
    equipment: List[str]
    pos_x: float
    pos_z: float
    width: float
    depth: float
    wing: str
    beds: List[BedOut] = []


class FloorOut(BaseModel):
    id: int
    floor_number: int
    name: str
    subtitle: str
    description: str
    theme_color: str
    total_rooms: int
    total_beds: int
    occupied_beds: int
    available_beds: int


class PatientCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    age: int = Field(..., ge=0, le=130)
    gender: str = Field(..., min_length=1, max_length=32)
    medical_condition: str = Field(..., min_length=2, max_length=256)
    symptoms: str = Field(..., min_length=2)
    emergency_level: str = Field(default="moderate")  # low, moderate, high, critical
    requires_isolation: bool = False
    notes: Optional[str] = None


class PatientOut(BaseModel):
    id: int
    patient_code: str
    name: str
    age: int
    gender: str
    medical_condition: str
    symptoms: str
    emergency_level: str
    requires_isolation: bool
    status: str
    assigned_room_id: Optional[int] = None
    assigned_room_number: Optional[str] = None
    assigned_department: Optional[str] = None
    assigned_bed_id: Optional[int] = None
    assigned_bed_label: Optional[str] = None
    assigned_floor: Optional[int] = None
    admitted_at: Optional[datetime] = None
    discharged_at: Optional[datetime] = None
    registered_by: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime


class AISuggestionRequest(BaseModel):
    patient_id: Optional[int] = None
    name: Optional[str] = None
    age: int = 40
    gender: str = "Other"
    medical_condition: str
    symptoms: str
    emergency_level: str = "moderate"
    requires_isolation: bool = False


class RoomCandidateOut(BaseModel):
    room_id: int
    room_number: str
    room_name: str
    floor_number: int
    department: str
    room_type: str
    status: str
    is_isolation: bool
    available_beds: int
    total_beds: int
    equipment: List[str]
    score: float
    confidence: int
    reasons: List[str]
    warnings: List[str] = []


class AISuggestionResponse(BaseModel):
    recommended_room: Optional[RoomCandidateOut] = None
    alternatives: List[RoomCandidateOut] = []
    inferred_isolation: bool
    inferred_department: str
    target_floor: int
    clinical_summary: str
    no_suitable_room: bool = False
    alert_message: Optional[str] = None
    model_version: str


class AllocationCreateRequest(BaseModel):
    patient_id: int
    suggested_room_id: Optional[int] = None
    selected_room_id: Optional[int] = None
    ai_score: float = 0.0
    ai_reasoning: List[str] = []
    alternatives: List[Any] = []
    auto_approve: bool = False
    review_notes: Optional[str] = None


class AllocationApproveRequest(BaseModel):
    allocation_request_id: int
    room_id: Optional[int] = None
    review_notes: Optional[str] = None


class AllocationRejectRequest(BaseModel):
    allocation_request_id: int
    review_notes: Optional[str] = None


class AllocationRequestOut(BaseModel):
    id: int
    patient_id: int
    patient_name: str
    patient_code: str
    patient_condition: str
    emergency_level: str
    requires_isolation: bool
    suggested_room_id: Optional[int] = None
    suggested_room_number: Optional[str] = None
    suggested_floor: Optional[int] = None
    suggested_department: Optional[str] = None
    selected_room_id: Optional[int] = None
    ai_score: float
    ai_reasoning: List[str]
    alternatives: List[Any]
    status: str
    requested_by: Optional[str] = None
    reviewed_by: Optional[str] = None
    review_notes: Optional[str] = None
    created_at: datetime
    reviewed_at: Optional[datetime] = None


class PatientTransferRequest(BaseModel):
    target_room_id: int
    reason: Optional[str] = None


class PatientDischargeRequest(BaseModel):
    discharge_notes: Optional[str] = None
    require_cleaning: bool = True


class RoomStatusUpdateRequest(BaseModel):
    status: str  # available, reserved, cleaning, maintenance, isolation


class AllocationHistoryOut(BaseModel):
    id: int
    patient_id: int
    patient_name: str
    patient_code: str
    room_id: Optional[int] = None
    room_number: str
    floor_number: int
    department: str
    action: str
    performed_by: str
    details: Optional[str] = None
    timestamp: datetime


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    severity: str
    category: str
    room_number: Optional[str] = None
    floor_number: Optional[int] = None
    is_read: bool
    created_at: datetime
