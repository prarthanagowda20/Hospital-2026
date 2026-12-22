import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from auth import hash_password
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


def seed_database(db: Session):
    if db.query(User).first():
        return

    now = datetime.now(timezone.utc)

    # 1. Seed Users (4 distinct roles)
    users = [
        User(
            username="admin",
            full_name="Dr. Elena Vance (Hospital Director)",
            role="admin",
            department="Executive Administration",
            password_hash=hash_password("admin123"),
        ),
        User(
            username="doctor",
            full_name="Dr. Marcus Sterling, MD",
            role="doctor",
            department="Critical Care & Internal Medicine",
            password_hash=hash_password("doctor123"),
        ),
        User(
            username="nurse",
            full_name="Nurse Priya Sharma, RN",
            role="nurse",
            department="Inpatient Nursing & Triage",
            password_hash=hash_password("nurse123"),
        ),
        User(
            username="reception",
            full_name="Liam Carter (Front Desk Lead)",
            role="receptionist",
            department="Patient Admissions & Reception",
            password_hash=hash_password("reception123"),
        ),
    ]
    db.add_all(users)
    db.flush()

    # 2. Seed 5 Floors
    floor_defs = [
        Floor(
            floor_number=1,
            name="Floor 1 — Emergency & Diagnostics",
            subtitle="Reception, Registration, Emergency & Outpatient",
            description="Main lobby, ambulance bay, triage, emergency resuscitation, outpatient clinics, and CT/MRI/X-Ray diagnostic labs.",
            theme_color="#0ea5e9",
        ),
        Floor(
            floor_number=2,
            name="Floor 2 — General Medicine & Wards",
            subtitle="General Medicine, Multi-Bed Wards & Patient Rooms",
            description="Inpatient general medicine wards, semi-private recovery rooms, and centralized nursing station.",
            theme_color="#10b981",
        ),
        Floor(
            floor_number=3,
            name="Floor 3 — Surgery & Operation Theatres",
            subtitle="Operation Theatres, Pre-Op & Post-Operative Care",
            description="Three modular laminar-flow operation theatres, pre-op preparation suite, PACU recovery, and sterile supply.",
            theme_color="#f59e0b",
        ),
        Floor(
            floor_number=4,
            name="Floor 4 — ICU & Isolation Wing",
            subtitle="Intensive Care, Critical Care & Negative-Pressure Isolation",
            description="High-acuity ICU bays, cardiac critical care units, and airborne negative-pressure isolation suites.",
            theme_color="#ef4444",
        ),
        Floor(
            floor_number=5,
            name="Floor 5 — Speciality & Rehabilitation",
            subtitle="Cardiology, Neurology, VIP Suites & Rehabilitation",
            description="Specialized cardiology, neurology, pediatrics/maternity suites, executive private rooms, and physiotherapy rehab.",
            theme_color="#8b5cf6",
        ),
    ]
    db.add_all(floor_defs)
    db.flush()

    floor_map = {f.floor_number: f for f in floor_defs}

    # 3. Seed Rooms across 5 floors
    room_specs = [
        # FLOOR 1
        ("101", "Main Reception & Lobby", 1, "Admissions & Reception", "reception", "available", False, False, 0, ["Check-In Kiosks", "Smart Queue Display", "Wheelchair Bay"], -10.5, -6.0, 6.4, 7.4, "north"),
        ("102", "Triage & Registration Desk", 1, "Emergency Triage", "opd", "available", True, False, 2, ["Vitals Station", "Pulse Oximeter", "ECG Triage"], -3.5, -6.0, 6.4, 7.4, "north"),
        ("105", "Outpatient Consultation 1", 1, "Outpatient Department (OPD)", "opd", "available", True, False, 2, ["Examination Unit", "Diagnostic Scope", "Oxygen Supply"], 3.5, -6.0, 6.4, 7.4, "north"),
        ("106", "Outpatient Consultation 2", 1, "Outpatient Department (OPD)", "opd", "available", True, False, 2, ["Examination Unit", "Telehealth Terminal"], 10.5, -6.0, 6.4, 7.4, "north"),
        ("103", "Emergency Trauma Bay A", 1, "Emergency & Trauma", "emergency", "available", True, False, 3, ["Crash Cart", "Defibrillator", "Oxygen Supply", "Trauma Monitor"], -10.5, 6.0, 6.4, 7.4, "south"),
        ("104", "Emergency Resuscitation B", 1, "Emergency & Trauma", "emergency", "available", True, False, 2, ["Defibrillator", "Ventilator", "Crash Cart", "Suction Unit"], -3.5, 6.0, 6.4, 7.4, "south"),
        ("107", "Diagnostic Imaging Suite", 1, "Diagnostic Imaging", "diagnostic", "available", True, False, 1, ["CT/MRI/X-Ray Imaging", "Contrast Injector", "Shielded Booth"], 3.5, 6.0, 6.4, 7.4, "south"),
        ("108", "Pathology & Blood Lab", 1, "Diagnostics & Lab", "diagnostic", "available", False, False, 0, ["Automated Analyzer", "Centrifuge", "PCR Diagnostics"], 10.5, 6.0, 6.4, 7.4, "south"),

        # FLOOR 2
        ("201", "General Medicine Ward A", 2, "General Medicine", "ward", "available", True, False, 4, ["Oxygen Supply", "Vital Monitor", "Infusion Stand"], -9.0, -6.0, 9.4, 7.4, "north"),
        ("202", "General Medicine Ward B", 2, "General Medicine", "ward", "available", True, False, 4, ["Oxygen Supply", "Vital Monitor", "Nurse Call System"], 1.0, -6.0, 9.4, 7.4, "north"),
        ("208", "Nursing & Medication Hub", 2, "Inpatient Nursing", "support", "available", False, False, 0, ["Automated Med Dispenser", "Central Vitals Board"], 10.2, -6.0, 7.0, 7.4, "north"),
        ("203", "Semi-Private Ward 203", 2, "General Medicine", "ward", "available", True, False, 2, ["Oxygen Supply", "Vital Monitor", "Smart Bed"], -10.5, 6.0, 6.4, 7.4, "south"),
        ("204", "Semi-Private Ward 204", 2, "General Medicine", "ward", "available", True, False, 2, ["Oxygen Supply", "Vital Monitor", "Smart Bed"], -3.5, 6.0, 6.4, 7.4, "south"),
        ("205", "Inpatient Room 205", 2, "General Medicine", "private", "available", True, False, 1, ["Smart Bed", "Vital Monitor", "Oxygen Supply"], 3.5, 6.0, 6.4, 7.4, "south"),
        ("206", "Inpatient Room 206", 2, "General Medicine", "private", "cleaning", True, False, 1, ["Smart Bed", "Vital Monitor", "Oxygen Supply"], 10.5, 6.0, 6.4, 7.4, "south"),

        # FLOOR 3
        ("301", "Pre-Op Preparation Suite", 3, "Surgery & Pre-Op", "pacu", "available", True, False, 2, ["Pre-Op Monitor", "IV Warmer", "Oxygen Supply"], -10.5, -6.0, 6.4, 7.4, "north"),
        ("302", "Operation Theatre 1", 3, "Surgery & Operation Theatres", "ot", "available", True, False, 1, ["Anesthesia Workstation", "Surgical Lighting", "Vital Monitor", "Electrocautery"], -3.5, -6.0, 6.4, 7.4, "north"),
        ("303", "Operation Theatre 2", 3, "Surgery & Operation Theatres", "ot", "available", True, False, 1, ["Anesthesia Workstation", "Surgical Lighting", "Vital Monitor", "Robotic Arm"], 3.5, -6.0, 6.4, 7.4, "north"),
        ("304", "Operation Theatre 3 (ER)", 3, "Surgery & Operation Theatres", "ot", "reserved", True, False, 1, ["Anesthesia Workstation", "Surgical Lighting", "Trauma Rig"], 10.5, -6.0, 6.4, 7.4, "north"),
        ("305", "Post-Op Care Unit (PACU A)", 3, "Post-Operative Care (PACU)", "pacu", "available", True, False, 4, ["Post-Op Telemetry", "Oxygen Supply", "Suction Unit"], -8.5, 6.0, 10.4, 7.4, "south"),
        ("306", "Post-Op Care Unit (PACU B)", 3, "Post-Operative Care (PACU)", "pacu", "available", True, False, 3, ["Post-Op Telemetry", "Oxygen Supply", "Pain PCA Pump"], 1.5, 6.0, 8.4, 7.4, "south"),
        ("307", "Sterile Supply & Scrub", 3, "Surgical Operations", "support", "available", False, False, 0, ["Autoclave Sterilizer", "Surgical Scrub Bay"], 10.2, 6.0, 7.0, 7.4, "south"),

        # FLOOR 4
        ("401", "ICU Bay 401", 4, "ICU & Critical Care", "icu", "available", True, False, 2, ["Mechanical Ventilator", "Multi-Parameter ICU Monitor", "Infusion Pumps"], -10.5, -6.0, 6.4, 7.4, "north"),
        ("402", "ICU Bay 402", 4, "ICU & Critical Care", "icu", "available", True, False, 2, ["Mechanical Ventilator", "Multi-Parameter ICU Monitor", "Dialysis Port"], -3.5, -6.0, 6.4, 7.4, "north"),
        ("403", "Cardiac Critical Care (CCU)", 4, "ICU & Critical Care", "icu", "available", True, False, 2, ["Mechanical Ventilator", "Cardiac Telemetry", "Defibrillator"], 3.5, -6.0, 6.4, 7.4, "north"),
        ("404", "ICU Central Command", 4, "Critical Care Monitoring", "support", "available", False, False, 0, ["Central Telemetry Wall", "Code Blue Alert Panel"], 10.5, -6.0, 6.4, 7.4, "north"),
        ("405", "Negative-Pressure Isolation A", 4, "Isolation & Infectious Control", "isolation", "isolation", True, True, 1, ["Negative Pressure HVAC", "HEPA Filtration", "Isolation Monitor", "Ventilator"], -10.5, 6.0, 6.4, 7.4, "south"),
        ("406", "Negative-Pressure Isolation B", 4, "Isolation & Infectious Control", "isolation", "isolation", True, True, 1, ["Negative Pressure HVAC", "HEPA Filtration", "Isolation Monitor"], -3.5, 6.0, 6.4, 7.4, "south"),
        ("407", "Airborne Quarantine Suite C", 4, "Isolation & Infectious Control", "isolation", "isolation", True, True, 1, ["Negative Pressure HVAC", "HEPA Filtration", "Isolation Monitor"], 3.5, 6.0, 6.4, 7.4, "south"),
        ("408", "High-Dependency Step-Down", 4, "ICU & Critical Care", "icu", "available", True, False, 2, ["Multi-Parameter ICU Monitor", "Oxygen Supply", "Infusion Pumps"], 10.5, 6.0, 6.4, 7.4, "south"),

        # FLOOR 5
        ("501", "Cardiology Specialty Suite", 5, "Cardiology Specialty", "specialty", "available", True, False, 2, ["Cardiac Telemetry", "ECG Monitor", "Echo Portable"], -10.5, -6.0, 6.4, 7.4, "north"),
        ("502", "Neurology & Stroke Unit", 5, "Neurology & Stroke Unit", "specialty", "available", True, False, 2, ["Neuro Telemetry", "EEG Monitor", "Oxygen Supply"], -3.5, -6.0, 6.4, 7.4, "north"),
        ("503", "Pediatrics & Maternity Suite", 5, "Pediatrics & Maternity", "specialty", "available", True, False, 2, ["Pediatric/Maternity Monitor", "Incubator Support", "Oxygen Supply"], 3.5, -6.0, 6.4, 7.4, "north"),
        ("507", "Physiotherapy & Rehab Gym", 5, "Rehabilitation & Physiotherapy", "rehab", "available", True, False, 2, ["Physiotherapy Rig", "Mobility Support", "Gait Trainer"], 10.5, -6.0, 6.4, 7.4, "north"),
        ("504", "VIP Private Suite 504", 5, "Private Patient Suites", "private", "available", True, False, 1, ["Smart Bed", "Vital Monitor", "Oxygen Supply", "Family Lounge"], -10.5, 6.0, 6.4, 7.4, "south"),
        ("505", "VIP Private Suite 505", 5, "Private Patient Suites", "private", "available", True, False, 1, ["Smart Bed", "Vital Monitor", "Oxygen Supply"], -3.5, 6.0, 6.4, 7.4, "south"),
        ("506", "Executive Suite 506", 5, "Private Patient Suites", "private", "maintenance", True, False, 1, ["Smart Bed", "Vital Monitor", "Telehealth Wall"], 3.5, 6.0, 6.4, 7.4, "south"),
        ("508", "Restorative Rehab Suite", 5, "Rehabilitation & Physiotherapy", "rehab", "available", True, False, 2, ["Physiotherapy Rig", "Mobility Support", "Hydro-Therapy"], 10.5, 6.0, 6.4, 7.4, "south"),
    ]

    room_map = {}
    for spec in room_specs:
        (
            r_num, name, f_num, dept, r_type, r_status,
            is_alloc, is_iso, total_beds, equip, px, pz, w, d, wing
        ) = spec
        room = Room(
            room_number=r_num,
            name=name,
            floor_id=floor_map[f_num].id,
            floor_number=f_num,
            department=dept,
            room_type=r_type,
            status=r_status,
            is_allocatable=is_alloc,
            is_isolation=is_iso,
            total_beds=total_beds,
            equipment=json.dumps(equip),
            pos_x=px,
            pos_z=pz,
            width=w,
            depth=d,
            wing=wing,
        )
        db.add(room)
        db.flush()
        room_map[r_num] = room

        for idx in range(1, total_beds + 1):
            bed = Bed(
                room_id=room.id,
                bed_label=f"{r_num}-B{idx}",
                is_occupied=False,
                is_reserved=(r_status == "reserved" and idx == 1),
            )
            db.add(bed)
    db.flush()

    # Helper to assign seeded admitted patients cleanly
    def admit_sample(code, name, age, gender, condition, symptoms, emergency, iso, room_num, hours_ago, notes=""):
        room = room_map[room_num]
        free_bed = db.query(Bed).filter(Bed.room_id == room.id, Bed.is_occupied == False, Bed.is_reserved == False).first()
        patient = Patient(
            patient_code=code,
            name=name,
            age=age,
            gender=gender,
            medical_condition=condition,
            symptoms=symptoms,
            emergency_level=emergency,
            requires_isolation=iso,
            status="admitted",
            assigned_room_id=room.id,
            assigned_bed_id=free_bed.id if free_bed else None,
            assigned_floor=room.floor_number,
            admitted_at=now - timedelta(hours=hours_ago),
            registered_by="doctor",
            notes=notes,
        )
        db.add(patient)
        db.flush()
        if free_bed:
            free_bed.is_occupied = True
            free_bed.patient_id = patient.id
        # Update room status
        all_beds = db.query(Bed).filter(Bed.room_id == room.id).all()
        if room.is_isolation:
            room.status = "isolation"
        elif all(b.is_occupied for b in all_beds):
            room.status = "occupied"
        else:
            room.status = "available"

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
                performed_by="Dr. Marcus Sterling, MD",
                details=f"AI-guided admission to {room.name} ({free_bed.bed_label if free_bed else 'N/A'})",
                timestamp=now - timedelta(hours=hours_ago),
            )
        )
        return patient

    admit_sample("PT-1001", "Aarav Mehta", 54, "Male", "Acute Trauma & Rib Contusion", "Road accident trauma, shortness of breath, chest bruising", "high", False, "103", 3, "Stabilized in Trauma Bay A")
    admit_sample("PT-1002", "Sophia Bennett", 38, "Female", "Pneumonia & Moderate Fever", "Persistent cough, fever 101.8F, mild hypoxia", "moderate", False, "201", 12, "On supplemental O2 & IV antibiotics")
    admit_sample("PT-1003", "Rohan Kulkarni", 67, "Male", "Type 2 Diabetes & Hypertension", "Dizziness, elevated blood glucose, fatigue", "low", False, "201", 18, "Routine inpatient stabilization")
    admit_sample("PT-1004", "Emily Thompson", 29, "Female", "Appendectomy (Active Surgery)", "Acute RLQ pain, laparoscopic appendectomy in progress", "high", False, "302", 1, "In Operation Theatre 1")
    admit_sample("PT-1005", "David Chen", 46, "Male", "Post-Op Orthopedic Knee Repair", "Anesthesia recovery, stable vitals post ACL reconstruction", "moderate", False, "305", 4, "Monitoring in PACU A")
    admit_sample("PT-1006", "Fatima Al-Mansoor", 72, "Female", "Septic Shock & Respiratory Failure", "Low BP, sepsis markers elevated, ventilator support", "critical", False, "401", 9, "Intubated, continuous vasopressors")
    admit_sample("PT-1007", "Noah Williams", 61, "Male", "Acute Myocardial Infarction", "Severe chest pain, ST elevation, critical cardiac monitoring", "critical", False, "403", 6, "Post-stent CCU observation")
    admit_sample("PT-1008", "Zara Patel", 33, "Female", "Suspected Tuberculosis / Airborne", "Chronic cough, hemoptysis, infectious airborne risk", "high", True, "405", 14, "Negative-pressure isolation active")
    admit_sample("PT-1009", "Lucas Fernandez", 58, "Male", "Atrial Fibrillation", "Palpitations, irregular heartbeat, telemetry monitoring", "moderate", False, "501", 10, "Cardiology telemetry active")
    admit_sample("PT-1010", "Hannah Kim", 44, "Female", "Post-Stroke Mobility Rehab", "Left-side weakness recovery, physiotherapy gait training", "low", False, "507", 24, "Daily PT sessions")
    admit_sample("PT-1011", "Vikram Singh", 51, "Male", "Executive Cardiac Check & Recovery", "Controlled hypertension, private suite observation", "low", False, "504", 20, "VIP Suite 504 occupied")

    # Seed 1 waiting patient with a Pending AI Allocation Approval Request
    pending_patient = Patient(
        patient_code="PT-1012",
        name="Chloe O'Connor",
        age=26,
        gender="Female",
        medical_condition="Suspected Viral Meningitis",
        symptoms="High fever, neck stiffness, photophobia, infectious airborne precaution",
        emergency_level="high",
        requires_isolation=True,
        status="pending_approval",
        registered_by="reception",
        notes="Awaiting physician approval for Negative-Pressure Isolation Suite",
        created_at=now - timedelta(minutes=18),
    )
    db.add(pending_patient)
    db.flush()

    iso_b = room_map["406"]
    db.add(
        AllocationRequest(
            patient_id=pending_patient.id,
            suggested_room_id=iso_b.id,
            selected_room_id=iso_b.id,
            ai_score=96.5,
            ai_reasoning=json.dumps([
                "Negative-pressure isolation room matches infectious containment protocol",
                "Room type 'ISOLATION' aligns with Airborne/Infectious Containment",
                "Located on optimal Floor 4 (Isolation & Infectious Control)",
                "Equipped with required: Negative Pressure HVAC, HEPA Filtration, Isolation Monitor",
                "1 of 1 bed(s) immediately available",
            ]),
            alternatives_json=json.dumps([
                {"room_id": room_map["407"].id, "room_number": "407", "floor_number": 4, "department": "Isolation & Infectious Control", "score": 95.0, "available_beds": 1}
            ]),
            status="pending",
            requested_by="Liam Carter (Front Desk Lead)",
            created_at=now - timedelta(minutes=18),
        )
    )

    # Seed 2 discharged patients for realistic discharge history
    discharged_1 = Patient(
        patient_code="PT-0998",
        name="Oliver Grant",
        age=49,
        gender="Male",
        medical_condition="Mild Dehydration & Viral Fever",
        symptoms="Fever resolved, vitals normalized",
        emergency_level="low",
        requires_isolation=False,
        status="discharged",
        assigned_floor=2,
        admitted_at=now - timedelta(days=2),
        discharged_at=now - timedelta(hours=2),
        registered_by="reception",
        notes="Discharged in stable condition; room 206 undergoing sanitization",
    )
    discharged_2 = Patient(
        patient_code="PT-0999",
        name="Maya Lin",
        age=35,
        gender="Female",
        medical_condition="Minor Orthopedic Sprain",
        symptoms="Ankle swelling reduced, ambulatory",
        emergency_level="low",
        requires_isolation=False,
        status="discharged",
        assigned_floor=1,
        admitted_at=now - timedelta(days=1, hours=8),
        discharged_at=now - timedelta(hours=5),
        registered_by="doctor",
        notes="Outpatient follow-up in 7 days",
    )
    db.add_all([discharged_1, discharged_2])
    db.flush()

    db.add_all([
        AllocationHistory(
            patient_id=discharged_1.id,
            patient_name=discharged_1.name,
            patient_code=discharged_1.patient_code,
            room_id=room_map["206"].id,
            room_number="206",
            floor_number=2,
            department="General Medicine",
            action="discharged",
            performed_by="Dr. Marcus Sterling, MD",
            details="Patient discharged; Room 206 transitioned to cleaning queue",
            timestamp=now - timedelta(hours=2),
        ),
        AllocationHistory(
            patient_id=discharged_2.id,
            patient_name=discharged_2.name,
            patient_code=discharged_2.patient_code,
            room_id=room_map["105"].id,
            room_number="105",
            floor_number=1,
            department="Outpatient Department (OPD)",
            action="discharged",
            performed_by="Dr. Marcus Sterling, MD",
            details="Outpatient discharge completed; room sanitized & available",
            timestamp=now - timedelta(hours=5),
        ),
    ])

    # Seed Real-Time Notifications
    db.add_all([
        Notification(
            title="Pending AI Isolation Approval",
            message="Chloe O'Connor (PT-1012) requires Physician approval for Room 406 (Floor 4 Isolation).",
            severity="warning",
            category="allocation",
            room_number="406",
            floor_number=4,
            created_at=now - timedelta(minutes=18),
        ),
        Notification(
            title="Critical ICU Admission Active",
            message="Fatima Al-Mansoor (PT-1006) stabilized on ventilator in ICU Bay 401 (Floor 4).",
            severity="critical",
            category="emergency",
            room_number="401",
            floor_number=4,
            created_at=now - timedelta(hours=1),
        ),
        Notification(
            title="Room 206 Cleaning Required",
            message="Oliver Grant discharged from Room 206 (Floor 2). Awaiting housekeeping cleaning confirmation.",
            severity="info",
            category="cleaning",
            room_number="206",
            floor_number=2,
            created_at=now - timedelta(hours=2),
        ),
        Notification(
            title="OT-3 Reserved for Trauma",
            message="Operation Theatre 3 (304, Floor 3) reserved for incoming emergency surgical standby.",
            severity="info",
            category="allocation",
            room_number="304",
            floor_number=3,
            created_at=now - timedelta(hours=3),
        ),
    ])

    db.commit()
