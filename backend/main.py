import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy.orm import Session, joinedload

from database import Base, engine, get_db, SessionLocal
from models import (
    User,
    Floor,
    Room,
    Bed,
    Patient,
    AllocationRequest,
    AllocationHistory,
    Notification,
)
from schemas import (
    LoginRequest,
    LoginResponse,
    UserOut,
    FloorOut,
    RoomOut,
    BedOut,
    PatientCreate,
    PatientOut,
    AISuggestionRequest,
    AISuggestionResponse,
    AllocationCreateRequest,
    AllocationApproveRequest,
    AllocationRejectRequest,
    AllocationRequestOut,
    PatientTransferRequest,
    PatientDischargeRequest,
    RoomStatusUpdateRequest,
    AllocationHistoryOut,
    NotificationOut,
)
from auth import (
    verify_password,
    create_access_token,
    get_current_user,
    get_role_permissions,
    require_permission,
)
from ai_allocator import ai_engine
from seed import seed_database
from websocket_manager import ws_manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="AegisMed 3D Smart Hospital API",
    version="1.0.0",
    description="AI-Powered 3D Smart Hospital Management & Patient Room Allocation System",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _utc_now():
    return datetime.now(timezone.utc)


def _serialize_room(room: Room) -> RoomOut:
    beds_out = []
    occupied_count = 0
    reserved_count = 0
    for b in sorted(room.beds, key=lambda x: x.id):
        if b.is_occupied:
            occupied_count += 1
        if b.is_reserved:
            reserved_count += 1
        beds_out.append(
            BedOut(
                id=b.id,
                bed_label=b.bed_label,
                is_occupied=b.is_occupied,
                is_reserved=b.is_reserved,
                patient_id=b.patient_id,
                patient_name=b.patient.name if b.patient else None,
                patient_code=b.patient.patient_code if b.patient else None,
                emergency_level=b.patient.emergency_level if b.patient else None,
            )
        )
    available_count = max(0, room.total_beds - occupied_count - reserved_count)
    try:
        equip = json.loads(room.equipment or "[]")
    except Exception:
        equip = []
    return RoomOut(
        id=room.id,
        room_number=room.room_number,
        name=room.name,
        floor_id=room.floor_id,
        floor_number=room.floor_number,
        department=room.department,
        room_type=room.room_type,
        status=room.status,
        is_allocatable=room.is_allocatable,
        is_isolation=room.is_isolation,
        total_beds=room.total_beds,
        occupied_beds=occupied_count,
        reserved_beds=reserved_count,
        available_beds=available_count if room.status not in ("cleaning", "maintenance") else 0,
        equipment=equip,
        pos_x=room.pos_x,
        pos_z=room.pos_z,
        width=room.width,
        depth=room.depth,
        wing=room.wing,
        beds=beds_out,
    )


def _serialize_patient(patient: Patient, db: Session, show_clinical_notes: bool = True) -> PatientOut:
    bed_label = None
    if patient.assigned_bed_id:
        bed = db.query(Bed).filter(Bed.id == patient.assigned_bed_id).first()
        if bed:
            bed_label = bed.bed_label
    return PatientOut(
        id=patient.id,
        patient_code=patient.patient_code,
        name=patient.name,
        age=patient.age,
        gender=patient.gender,
        medical_condition=patient.medical_condition,
        symptoms=patient.symptoms,
        emergency_level=patient.emergency_level,
        requires_isolation=patient.requires_isolation,
        status=patient.status,
        assigned_room_id=patient.assigned_room_id,
        assigned_room_number=patient.room.room_number if patient.room else None,
        assigned_department=patient.room.department if patient.room else None,
        assigned_bed_id=patient.assigned_bed_id,
        assigned_bed_label=bed_label,
        assigned_floor=patient.assigned_floor,
        admitted_at=patient.admitted_at,
        discharged_at=patient.discharged_at,
        registered_by=patient.registered_by,
        notes=patient.notes if show_clinical_notes else "[Restricted to Clinical Staff]",
        created_at=patient.created_at,
    )


def _recalculate_room_status(room: Room, db: Session):
    if not room.is_allocatable or room.total_beds == 0:
        return
    if room.status in ("cleaning", "maintenance"):
        return
    beds = db.query(Bed).filter(Bed.room_id == room.id).all()
    if not beds:
        return
    occupied = sum(1 for b in beds if b.is_occupied)
    reserved = sum(1 for b in beds if b.is_reserved)
    if room.is_isolation:
        room.status = "isolation"
    elif occupied >= len(beds):
        room.status = "occupied"
    elif reserved > 0 and occupied == 0:
        room.status = "reserved"
    else:
        room.status = "available"


async def _push_notification(
    db: Session,
    title: str,
    message: str,
    severity: str = "info",
    category: str = "system",
    room_number: Optional[str] = None,
    floor_number: Optional[int] = None,
):
    notif = Notification(
        title=title,
        message=message,
        severity=severity,
        category=category,
        room_number=room_number,
        floor_number=floor_number,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    await ws_manager.broadcast(
        "notification",
        {
            "id": notif.id,
            "title": notif.title,
            "message": notif.message,
            "severity": notif.severity,
            "category": notif.category,
            "room_number": notif.room_number,
            "floor_number": notif.floor_number,
            "is_read": notif.is_read,
            "created_at": notif.created_at.isoformat(),
        },
    )


# ---------------- AUTH ---------------- #

@app.post("/api/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token(user)
    return LoginResponse(
        access_token=token,
        user=UserOut(
            id=user.id,
            username=user.username,
            full_name=user.full_name,
            role=user.role,
            department=user.department,
            permissions=get_role_permissions(user.role),
        ),
    )


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut(
        id=current_user.id,
        username=current_user.username,
        full_name=current_user.full_name,
        role=current_user.role,
        department=current_user.department,
        permissions=get_role_permissions(current_user.role),
    )


# ---------------- FLOORS & ROOMS ---------------- #

@app.get("/api/floors", response_model=List[FloorOut])
def list_floors(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    floors = db.query(Floor).order_by(Floor.floor_number.asc()).all()
    result = []
    for f in floors:
        rooms = db.query(Room).options(joinedload(Room.beds)).filter(Room.floor_id == f.id).all()
        total_beds = sum(r.total_beds for r in rooms)
        occupied_beds = sum(sum(1 for b in r.beds if b.is_occupied) for r in rooms)
        available_beds = sum(
            max(0, r.total_beds - sum(1 for b in r.beds if b.is_occupied or b.is_reserved))
            for r in rooms
            if r.status not in ("cleaning", "maintenance")
        )
        result.append(
            FloorOut(
                id=f.id,
                floor_number=f.floor_number,
                name=f.name,
                subtitle=f.subtitle,
                description=f.description,
                theme_color=f.theme_color,
                total_rooms=len(rooms),
                total_beds=total_beds,
                occupied_beds=occupied_beds,
                available_beds=available_beds,
            )
        )
    return result


@app.get("/api/rooms", response_model=List[RoomOut])
def list_rooms(
    floor_number: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Room).options(joinedload(Room.beds).joinedload(Bed.patient))
    if floor_number is not None:
        q = q.filter(Room.floor_number == floor_number)
    if status:
        q = q.filter(Room.status == status)
    rooms = q.order_by(Room.floor_number.asc(), Room.room_number.asc()).all()
    return [_serialize_room(r) for r in rooms]


@app.get("/api/rooms/{room_id}", response_model=RoomOut)
def get_room(room_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    room = db.query(Room).options(joinedload(Room.beds).joinedload(Bed.patient)).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return _serialize_room(room)


@app.patch("/api/rooms/{room_id}/status", response_model=RoomOut)
async def update_room_status(
    room_id: int,
    payload: RoomStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("manage_rooms")),
):
    valid_statuses = {"available", "reserved", "cleaning", "maintenance", "isolation"}
    if payload.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status must be one of {sorted(valid_statuses)}")
    room = db.query(Room).options(joinedload(Room.beds).joinedload(Bed.patient)).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    occupied_count = sum(1 for b in room.beds if b.is_occupied)
    if occupied_count > 0 and payload.status in ("cleaning", "maintenance"):
        raise HTTPException(
            status_code=400,
            detail="Cannot put an occupied room into cleaning or maintenance. Transfer or discharge patients first.",
        )

    room.status = payload.status
    db.commit()
    db.refresh(room)

    await _push_notification(
        db,
        title=f"Room {room.room_number} Status Updated",
        message=f"Room {room.room_number} (Floor {room.floor_number}) set to '{payload.status}' by {current_user.full_name}.",
        severity="info",
        category="cleaning" if payload.status == "cleaning" else "system",
        room_number=room.room_number,
        floor_number=room.floor_number,
    )
    await ws_manager.broadcast("hospital_update", {"type": "room_status", "room_id": room.id})
    return _serialize_room(room)


@app.post("/api/rooms/{room_id}/confirm-cleaning", response_model=RoomOut)
async def confirm_room_cleaning(
    room_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("confirm_cleaning")),
):
    room = db.query(Room).options(joinedload(Room.beds).joinedload(Bed.patient)).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    room.status = "isolation" if room.is_isolation else "available"
    _recalculate_room_status(room, db)
    db.commit()
    db.refresh(room)

    await _push_notification(
        db,
        title=f"Room {room.room_number} Cleaning Confirmed",
        message=f"Room {room.room_number} (Floor {room.floor_number}) sanitized and ready for allocation (confirmed by {current_user.full_name}).",
        severity="success",
        category="cleaning",
        room_number=room.room_number,
        floor_number=room.floor_number,
    )
    await ws_manager.broadcast("hospital_update", {"type": "cleaning_confirmed", "room_id": room.id})
    return _serialize_room(room)


# ---------------- PATIENTS ---------------- #

@app.get("/api/patients", response_model=List[PatientOut])
def list_patients(
    search: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    floor: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Patient).options(joinedload(Patient.room))
    if status:
        q = q.filter(Patient.status == status)
    if floor is not None:
        q = q.filter(Patient.assigned_floor == floor)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            (Patient.name.ilike(term))
            | (Patient.patient_code.ilike(term))
            | (Patient.medical_condition.ilike(term))
        )
    patients = q.order_by(Patient.created_at.desc()).all()
    can_view_notes = "view_clinical_notes" in get_role_permissions(current_user.role)
    return [_serialize_patient(p, db, show_clinical_notes=can_view_notes) for p in patients]


@app.post("/api/patients", response_model=PatientOut)
async def register_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("register_patient")),
):
    existing_count = db.query(Patient).count()
    patient_code = f"PT-{1001 + existing_count}"
    while db.query(Patient).filter(Patient.patient_code == patient_code).first():
        existing_count += 1
        patient_code = f"PT-{1001 + existing_count}"

    patient = Patient(
        patient_code=patient_code,
        name=payload.name.strip(),
        age=payload.age,
        gender=payload.gender,
        medical_condition=payload.medical_condition.strip(),
        symptoms=payload.symptoms.strip(),
        emergency_level=payload.emergency_level.lower(),
        requires_isolation=payload.requires_isolation,
        status="waiting",
        registered_by=current_user.username,
        notes=payload.notes,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    sev = "critical" if patient.emergency_level == "critical" else "warning" if patient.emergency_level == "high" else "info"
    await _push_notification(
        db,
        title=f"New Patient Registered: {patient.name}",
        message=f"{patient.patient_code} | {patient.medical_condition} ({patient.emergency_level.upper()} priority) registered by {current_user.full_name}.",
        severity=sev,
        category="emergency" if patient.emergency_level in ("critical", "high") else "system",
    )
    await ws_manager.broadcast("hospital_update", {"type": "patient_registered", "patient_id": patient.id})
    return _serialize_patient(patient, db)


# ---------------- AI ROOM ALLOCATION ---------------- #

@app.post("/api/ai/suggest-room", response_model=AISuggestionResponse)
def ai_suggest_room(
    payload: AISuggestionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("run_ai_allocation")),
):
    rooms = db.query(Room).options(joinedload(Room.beds)).all()
    prediction = ai_engine.suggest(payload.model_dump(), rooms)
    return AISuggestionResponse(**prediction)


@app.get("/api/allocations/pending", response_model=List[AllocationRequestOut])
def list_pending_allocations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reqs = (
        db.query(AllocationRequest)
        .options(
            joinedload(AllocationRequest.patient),
            joinedload(AllocationRequest.suggested_room),
        )
        .filter(AllocationRequest.status == "pending")
        .order_by(AllocationRequest.created_at.desc())
        .all()
    )
    out = []
    for r in reqs:
        out.append(
            AllocationRequestOut(
                id=r.id,
                patient_id=r.patient_id,
                patient_name=r.patient.name,
                patient_code=r.patient.patient_code,
                patient_condition=r.patient.medical_condition,
                emergency_level=r.patient.emergency_level,
                requires_isolation=r.patient.requires_isolation,
                suggested_room_id=r.suggested_room_id,
                suggested_room_number=r.suggested_room.room_number if r.suggested_room else None,
                suggested_floor=r.suggested_room.floor_number if r.suggested_room else None,
                suggested_department=r.suggested_room.department if r.suggested_room else None,
                selected_room_id=r.selected_room_id,
                ai_score=r.ai_score,
                ai_reasoning=json.loads(r.ai_reasoning or "[]"),
                alternatives=json.loads(r.alternatives_json or "[]"),
                status=r.status,
                requested_by=r.requested_by,
                reviewed_by=r.reviewed_by,
                review_notes=r.review_notes,
                created_at=r.created_at,
                reviewed_at=r.reviewed_at,
            )
        )
    return out


@app.post("/api/allocations/request", response_model=AllocationRequestOut)
async def create_allocation_request(
    payload: AllocationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("run_ai_allocation")),
):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    if patient.status == "admitted" and patient.assigned_room_id:
        raise HTTPException(status_code=400, detail="Patient is already admitted to a room. Use transfer instead.")

    target_room_id = payload.selected_room_id or payload.suggested_room_id
    target_room = None
    if target_room_id:
        target_room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == target_room_id).first()
        if not target_room:
            raise HTTPException(status_code=404, detail="Selected room not found")
        free_beds = [b for b in target_room.beds if not b.is_occupied and not b.is_reserved]
        if not free_beds or target_room.status in ("cleaning", "maintenance"):
            raise HTTPException(status_code=400, detail=f"Room {target_room.room_number} has no available beds right now.")

    req = AllocationRequest(
        patient_id=patient.id,
        suggested_room_id=payload.suggested_room_id,
        selected_room_id=target_room_id,
        ai_score=payload.ai_score,
        ai_reasoning=json.dumps(payload.ai_reasoning),
        alternatives_json=json.dumps(payload.alternatives),
        status="pending",
        requested_by=current_user.full_name,
        review_notes=payload.review_notes,
    )
    patient.status = "pending_approval"

    # Reserve a bed while awaiting approval if target_room exists
    if target_room:
        free_bed = next((b for b in target_room.beds if not b.is_occupied and not b.is_reserved), None)
        if free_bed:
            free_bed.is_reserved = True
            _recalculate_room_status(target_room, db)

    db.add(req)
    db.commit()
    db.refresh(req)

    # Check if caller has approval permission AND explicitly requested immediate approval
    can_approve = "approve_allocation" in get_role_permissions(current_user.role)
    if payload.auto_approve and can_approve and target_room:
        return await _execute_approval(req, target_room.id, payload.review_notes, current_user, db)

    await _push_notification(
        db,
        title=f"Staff Approval Required: {patient.name}",
        message=(
            f"AI recommended Room {target_room.room_number} (Floor {target_room.floor_number}) for {patient.name}. "
            f"Awaiting Doctor/Admin approval."
            if target_room
            else f"{patient.name} queued for room allocation approval."
        ),
        severity="warning",
        category="allocation",
        room_number=target_room.room_number if target_room else None,
        floor_number=target_room.floor_number if target_room else None,
    )
    await ws_manager.broadcast("hospital_update", {"type": "allocation_requested", "request_id": req.id})

    return AllocationRequestOut(
        id=req.id,
        patient_id=patient.id,
        patient_name=patient.name,
        patient_code=patient.patient_code,
        patient_condition=patient.medical_condition,
        emergency_level=patient.emergency_level,
        requires_isolation=patient.requires_isolation,
        suggested_room_id=req.suggested_room_id,
        suggested_room_number=target_room.room_number if target_room else None,
        suggested_floor=target_room.floor_number if target_room else None,
        suggested_department=target_room.department if target_room else None,
        selected_room_id=req.selected_room_id,
        ai_score=req.ai_score,
        ai_reasoning=payload.ai_reasoning,
        alternatives=payload.alternatives,
        status=req.status,
        requested_by=req.requested_by,
        created_at=req.created_at,
    )


async def _execute_approval(
    req: AllocationRequest,
    room_id: int,
    review_notes: Optional[str],
    reviewer: User,
    db: Session,
) -> AllocationRequestOut:
    patient = db.query(Patient).filter(Patient.id == req.patient_id).first()
    room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Target room not found")
    if room.status in ("cleaning", "maintenance"):
        raise HTTPException(status_code=400, detail=f"Room {room.room_number} is currently {room.status}")

    # Release any previously reserved bed from suggested_room if switching rooms
    if req.selected_room_id and req.selected_room_id != room.id:
        old_room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == req.selected_room_id).first()
        if old_room:
            reserved_bed = next((b for b in old_room.beds if b.is_reserved and not b.is_occupied), None)
            if reserved_bed:
                reserved_bed.is_reserved = False
                _recalculate_room_status(old_room, db)

    # Claim reserved bed in target room first, or any free bed (prevent double allocation)
    target_bed = next((b for b in room.beds if b.is_reserved and not b.is_occupied), None)
    if not target_bed:
        target_bed = next((b for b in room.beds if not b.is_occupied and not b.is_reserved), None)
    if not target_bed:
        raise HTTPException(status_code=409, detail=f"Double-allocation prevented: No free beds in Room {room.room_number}")

    target_bed.is_reserved = False
    target_bed.is_occupied = True
    target_bed.patient_id = patient.id

    patient.status = "admitted"
    patient.assigned_room_id = room.id
    patient.assigned_bed_id = target_bed.id
    patient.assigned_floor = room.floor_number
    patient.admitted_at = _utc_now()
    patient.discharged_at = None

    _recalculate_room_status(room, db)

    req.status = "approved"
    req.selected_room_id = room.id
    req.reviewed_by = reviewer.full_name
    req.review_notes = review_notes
    req.reviewed_at = _utc_now()

    db.add(
        AllocationHistory(
            patient_id=patient.id,
            patient_name=patient.name,
            patient_code=patient.patient_code,
            room_id=room.id,
            room_number=room.room_number,
            floor_number=room.floor_number,
            department=room.department,
            action="allocated",
            performed_by=reviewer.full_name,
            details=f"Approved AI allocation -> Room {room.room_number} ({target_bed.bed_label}) on Floor {room.floor_number}",
        )
    )
    db.commit()
    db.refresh(req)

    await _push_notification(
        db,
        title=f"Room {room.room_number} Allocated",
        message=f"{patient.name} ({patient.patient_code}) admitted to {room.name} (Bed {target_bed.bed_label}, Floor {room.floor_number}) by {reviewer.full_name}.",
        severity="success",
        category="allocation",
        room_number=room.room_number,
        floor_number=room.floor_number,
    )
    await ws_manager.broadcast(
        "hospital_update",
        {
            "type": "allocation_approved",
            "room_id": room.id,
            "room_number": room.room_number,
            "floor_number": room.floor_number,
            "patient_id": patient.id,
        },
    )

    return AllocationRequestOut(
        id=req.id,
        patient_id=patient.id,
        patient_name=patient.name,
        patient_code=patient.patient_code,
        patient_condition=patient.medical_condition,
        emergency_level=patient.emergency_level,
        requires_isolation=patient.requires_isolation,
        suggested_room_id=req.suggested_room_id,
        suggested_room_number=room.room_number,
        suggested_floor=room.floor_number,
        suggested_department=room.department,
        selected_room_id=room.id,
        ai_score=req.ai_score,
        ai_reasoning=json.loads(req.ai_reasoning or "[]"),
        alternatives=json.loads(req.alternatives_json or "[]"),
        status=req.status,
        requested_by=req.requested_by,
        reviewed_by=req.reviewed_by,
        review_notes=req.review_notes,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
    )


@app.post("/api/allocations/approve", response_model=AllocationRequestOut)
async def approve_allocation(
    payload: AllocationApproveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("approve_allocation")),
):
    req = db.query(AllocationRequest).filter(AllocationRequest.id == payload.allocation_request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Allocation request not found")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail=f"Request is already {req.status}")

    room_id = payload.room_id or req.selected_room_id or req.suggested_room_id
    if not room_id:
        raise HTTPException(status_code=400, detail="No target room specified for approval")

    return await _execute_approval(req, room_id, payload.review_notes, current_user, db)


@app.post("/api/allocations/reject")
async def reject_allocation(
    payload: AllocationRejectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("approve_allocation")),
):
    req = db.query(AllocationRequest).filter(AllocationRequest.id == payload.allocation_request_id).first()
    if not req or req.status != "pending":
        raise HTTPException(status_code=404, detail="Pending allocation request not found")

    if req.selected_room_id:
        room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == req.selected_room_id).first()
        if room:
            reserved_bed = next((b for b in room.beds if b.is_reserved and not b.is_occupied), None)
            if reserved_bed:
                reserved_bed.is_reserved = False
                _recalculate_room_status(room, db)

    patient = db.query(Patient).filter(Patient.id == req.patient_id).first()
    if patient and patient.status == "pending_approval":
        patient.status = "waiting"

    req.status = "rejected"
    req.reviewed_by = current_user.full_name
    req.review_notes = payload.review_notes or "Allocation rejected by medical staff"
    req.reviewed_at = _utc_now()
    db.commit()

    await ws_manager.broadcast("hospital_update", {"type": "allocation_rejected", "request_id": req.id})
    return {"status": "rejected", "id": req.id}


# ---------------- PATIENT TRANSFER & DISCHARGE ---------------- #

@app.post("/api/patients/{patient_id}/transfer", response_model=PatientOut)
async def transfer_patient(
    patient_id: int,
    payload: PatientTransferRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("transfer_patient")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient or patient.status != "admitted":
        raise HTTPException(status_code=404, detail="Admitted patient not found")

    target_room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == payload.target_room_id).first()
    if not target_room:
        raise HTTPException(status_code=404, detail="Target room not found")
    if not target_room.is_allocatable or target_room.status in ("cleaning", "maintenance"):
        raise HTTPException(status_code=400, detail=f"Room {target_room.room_number} is currently unavailable ({target_room.status})")
    if patient.assigned_room_id == target_room.id:
        raise HTTPException(status_code=400, detail="Patient is already in that room")

    free_bed = next((b for b in target_room.beds if not b.is_occupied and not b.is_reserved), None)
    if not free_bed:
        raise HTTPException(status_code=409, detail=f"Double-allocation prevented: No free beds in Room {target_room.room_number}")

    old_room_number = "Unassigned"
    old_floor = patient.assigned_floor or 0
    if patient.assigned_bed_id:
        old_bed = db.query(Bed).filter(Bed.id == patient.assigned_bed_id).first()
        if old_bed:
            old_bed.is_occupied = False
            old_bed.patient_id = None
    if patient.assigned_room_id:
        old_room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == patient.assigned_room_id).first()
        if old_room:
            old_room_number = old_room.room_number
            _recalculate_room_status(old_room, db)
            db.add(
                AllocationHistory(
                    patient_id=patient.id,
                    patient_name=patient.name,
                    patient_code=patient.patient_code,
                    room_id=old_room.id,
                    room_number=old_room.room_number,
                    floor_number=old_room.floor_number,
                    department=old_room.department,
                    action="transferred_out",
                    performed_by=current_user.full_name,
                    details=f"Transferred from Room {old_room.room_number} to Room {target_room.room_number}. {payload.reason or ''}",
                )
            )

    free_bed.is_occupied = True
    free_bed.patient_id = patient.id
    patient.assigned_room_id = target_room.id
    patient.assigned_bed_id = free_bed.id
    patient.assigned_floor = target_room.floor_number
    _recalculate_room_status(target_room, db)

    db.add(
        AllocationHistory(
            patient_id=patient.id,
            patient_name=patient.name,
            patient_code=patient.patient_code,
            room_id=target_room.id,
            room_number=target_room.room_number,
            floor_number=target_room.floor_number,
            department=target_room.department,
            action="transferred_in",
            performed_by=current_user.full_name,
            details=f"Transferred in from Room {old_room_number} (F{old_floor}) -> {free_bed.bed_label}",
        )
    )
    db.commit()
    db.refresh(patient)

    await _push_notification(
        db,
        title=f"Patient Transferred: {patient.name}",
        message=f"{patient.name} moved from Room {old_room_number} to Room {target_room.room_number} (Floor {target_room.floor_number}).",
        severity="info",
        category="allocation",
        room_number=target_room.room_number,
        floor_number=target_room.floor_number,
    )
    await ws_manager.broadcast(
        "hospital_update",
        {"type": "patient_transferred", "patient_id": patient.id, "room_id": target_room.id},
    )
    return _serialize_patient(patient, db)


@app.post("/api/patients/{patient_id}/discharge", response_model=PatientOut)
async def discharge_patient(
    patient_id: int,
    payload: PatientDischargeRequest = PatientDischargeRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("discharge_patient")),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    if patient.status == "discharged":
        raise HTTPException(status_code=400, detail="Patient is already discharged")

    freed_room = None
    if patient.assigned_bed_id:
        bed = db.query(Bed).filter(Bed.id == patient.assigned_bed_id).first()
        if bed:
            bed.is_occupied = False
            bed.is_reserved = False
            bed.patient_id = None

    if patient.assigned_room_id:
        freed_room = db.query(Room).options(joinedload(Room.beds)).filter(Room.id == patient.assigned_room_id).first()
        if freed_room:
            remaining_occupied = sum(1 for b in freed_room.beds if b.is_occupied)
            if payload.require_cleaning and remaining_occupied == 0:
                freed_room.status = "cleaning"
            else:
                _recalculate_room_status(freed_room, db)

            db.add(
                AllocationHistory(
                    patient_id=patient.id,
                    patient_name=patient.name,
                    patient_code=patient.patient_code,
                    room_id=freed_room.id,
                    room_number=freed_room.room_number,
                    floor_number=freed_room.floor_number,
                    department=freed_room.department,
                    action="discharged",
                    performed_by=current_user.full_name,
                    details=payload.discharge_notes
                    or (
                        f"Discharged; Room {freed_room.room_number} set to cleaning"
                        if freed_room.status == "cleaning"
                        else f"Discharged; bed freed in Room {freed_room.room_number}"
                    ),
                )
            )

    patient.status = "discharged"
    patient.discharged_at = _utc_now()
    patient.assigned_room_id = None
    patient.assigned_bed_id = None
    if payload.discharge_notes:
        patient.notes = payload.discharge_notes

    db.commit()
    db.refresh(patient)

    if freed_room:
        msg = (
            f"{patient.name} ({patient.patient_code}) discharged from Room {freed_room.room_number}. "
            + ("Room marked for cleaning." if freed_room.status == "cleaning" else "Bed availability updated.")
        )
        await _push_notification(
            db,
            title=f"Patient Discharged: {patient.name}",
            message=msg,
            severity="info",
            category="discharge",
            room_number=freed_room.room_number,
            floor_number=freed_room.floor_number,
        )

    await ws_manager.broadcast("hospital_update", {"type": "patient_discharged", "patient_id": patient.id})
    return _serialize_patient(patient, db)


# ---------------- DASHBOARD, HISTORY & NOTIFICATIONS ---------------- #

@app.get("/api/dashboard/stats")
def get_dashboard_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rooms = db.query(Room).options(joinedload(Room.beds)).all()
    floors = db.query(Floor).order_by(Floor.floor_number.asc()).all()
    patients = db.query(Patient).all()
    pending_count = db.query(AllocationRequest).filter(AllocationRequest.status == "pending").count()

    total_beds = sum(r.total_beds for r in rooms)
    occupied_beds = sum(sum(1 for b in r.beds if b.is_occupied) for r in rooms)
    reserved_beds = sum(sum(1 for b in r.beds if b.is_reserved) for r in rooms)
    available_beds = sum(
        max(0, r.total_beds - sum(1 for b in r.beds if b.is_occupied or b.is_reserved))
        for r in rooms
        if r.status not in ("cleaning", "maintenance")
    )

    icu_rooms = [r for r in rooms if r.room_type == "icu"]
    icu_total_beds = sum(r.total_beds for r in icu_rooms)
    icu_available_beds = sum(
        max(0, r.total_beds - sum(1 for b in r.beds if b.is_occupied or b.is_reserved))
        for r in icu_rooms
        if r.status not in ("cleaning", "maintenance")
    )

    isolation_rooms = [r for r in rooms if r.is_isolation]
    isolation_available = sum(
        max(0, r.total_beds - sum(1 for b in r.beds if b.is_occupied or b.is_reserved))
        for r in isolation_rooms
        if r.status not in ("cleaning", "maintenance")
    )

    emergency_patients = [
        p for p in patients if p.status != "discharged" and p.emergency_level in ("high", "critical")
    ]
    admitted_patients = [p for p in patients if p.status == "admitted"]
    discharged_patients = [p for p in patients if p.status == "discharged"]

    status_counts = {
        "available": sum(1 for r in rooms if r.status == "available"),
        "occupied": sum(1 for r in rooms if r.status == "occupied"),
        "reserved": sum(1 for r in rooms if r.status == "reserved"),
        "cleaning": sum(1 for r in rooms if r.status in ("cleaning", "maintenance")),
        "isolation": sum(1 for r in rooms if r.status == "isolation"),
    }

    floor_occupancy = []
    for f in floors:
        f_rooms = [r for r in rooms if r.floor_number == f.floor_number]
        f_total = sum(r.total_beds for r in f_rooms)
        f_occ = sum(sum(1 for b in r.beds if b.is_occupied) for r in f_rooms)
        f_avail = sum(
            max(0, r.total_beds - sum(1 for b in r.beds if b.is_occupied or b.is_reserved))
            for r in f_rooms
            if r.status not in ("cleaning", "maintenance")
        )
        pct = round((f_occ / f_total) * 100, 1) if f_total > 0 else 0.0
        floor_occupancy.append(
            {
                "floor_number": f.floor_number,
                "name": f.name,
                "total_rooms": len(f_rooms),
                "total_beds": f_total,
                "occupied_beds": f_occ,
                "available_beds": f_avail,
                "occupancy_pct": pct,
                "theme_color": f.theme_color,
            }
        )

    return {
        "total_registered_patients": len(patients),
        "admitted_patients": len(admitted_patients),
        "discharged_patients": len(discharged_patients),
        "waiting_patients": sum(1 for p in patients if p.status in ("waiting", "pending_approval")),
        "emergency_patients_count": len(emergency_patients),
        "total_beds": total_beds,
        "occupied_beds": occupied_beds,
        "reserved_beds": reserved_beds,
        "available_beds": available_beds,
        "icu_total_beds": icu_total_beds,
        "icu_available_beds": icu_available_beds,
        "isolation_available_beds": isolation_available,
        "pending_approvals_count": pending_count,
        "room_status_counts": status_counts,
        "floor_occupancy": floor_occupancy,
    }


@app.get("/api/allocations/history", response_model=List[AllocationHistoryOut])
def get_allocation_history(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.query(AllocationHistory).order_by(AllocationHistory.timestamp.desc()).limit(limit).all()
    return rows


@app.get("/api/notifications", response_model=List[NotificationOut])
def list_notifications(
    limit: int = 40,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(Notification).order_by(Notification.created_at.desc()).limit(limit).all()


@app.post("/api/notifications/mark-read")
def mark_notifications_read(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db.query(Notification).filter(Notification.is_read == False).update({"is_read": True})
    db.commit()
    return {"ok": True}


# ---------------- WEBSOCKET ---------------- #

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


# ---------------- HEALTH & FRONTEND SPA FALLBACK ---------------- #

@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "AegisMed 3D Smart Hospital API"}


FRONTEND_DIST = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "dist")
if os.path.isdir(FRONTEND_DIST):
    assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_frontend_root():
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend_spa(full_path: str):
        if full_path.startswith(("api/", "ws", "docs", "redoc", "openapi.json")):
            raise HTTPException(status_code=404, detail="Not Found")
        file_path = os.path.join(FRONTEND_DIST, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))
else:
    @app.get("/", include_in_schema=False)
    def redirect_to_frontend():
        return RedirectResponse(url="http://127.0.0.1:5173")
