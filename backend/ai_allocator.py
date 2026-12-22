import json
from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Tuple
from models import Room


class BaseAllocationPredictor(ABC):
    """
    Extensible interface for AI patient-to-room allocation.
    Allows swapping or ensembling rule-based medical triage with trained ML models.
    """

    model_version: str = "base-v1"

    @abstractmethod
    def predict(self, patient_profile: dict, rooms: List[Room]) -> dict:
        raise NotImplementedError


class RuleBasedMedicalAllocator(BaseAllocationPredictor):
    """
    Intelligent clinical rule-based & multi-factor weighted scoring allocator.
    Evaluates:
      1. Isolation / airborne containment rules
      2. Emergency severity & acuity level
      3. Clinical condition & symptom keyword matching -> Target Floor & Room Type
      4. Required medical equipment availability
      5. Live bed availability & room readiness (excludes cleaning/maintenance/full rooms)
    """

    model_version = "AegisMed-RuleEngine-v2.4 (ML-Extensible)"

    ISOLATION_KEYWORDS = {
        "covid", "tuberculosis", "tb", "infectious", "contagious", "airborne",
        "measles", "ebola", "mers", "sars", "influenza", "isolation", "quarantine",
        "mrsa", "chickenpox", "meningitis", "highly infectious", "viral hemorrhagic"
    }

    CRITICAL_ICU_KEYWORDS = {
        "icu", "sepsis", "septic shock", "respiratory failure", "ventilator",
        "multi-organ", "coma", "critical", "cardiac arrest", "anaphylaxis",
        "severe trauma", "intubation", "acute distress", "ards", "shock"
    }

    SURGERY_KEYWORDS = {
        "surgery", "surgical", "appendicitis", "hernia", "fracture repair",
        "bypass", "cholecystectomy", "tumor resection", "laparotomy",
        "craniotomy", "operation", "pre-op", "post-op", "post operative",
        "cesarean", "trauma surgery", "internal bleeding"
    }

    PACU_KEYWORDS = {
        "post-op", "post operative", "post-operative", "recovery", "anesthesia recovery", "pacu"
    }

    EMERGENCY_KEYWORDS = {
        "emergency", "accident", "trauma", "burn", "gunshot", "stab",
        "overdose", "poisoning", "acute chest pain", "severe bleeding",
        "hemorrhage", "unconscious", "concussion", "ambulance", "er"
    }

    CARDIOLOGY_KEYWORDS = {
        "cardiac", "heart", "arrhythmia", "angina", "myocardial", "hypertension",
        "coronary", "heart failure", "chest pain", "palpitation", "pacemaker"
    }

    NEUROLOGY_KEYWORDS = {
        "stroke", "neuro", "neurology", "seizure", "epilepsy", "migraine",
        "brain", "aneurysm", "paralysis", "parkinson", "tia"
    }

    PEDIATRIC_MATERNITY_KEYWORDS = {
        "pediatric", "child", "infant", "newborn", "maternity", "pregnancy",
        "obstetric", "labor", "delivery", "neonatal"
    }

    REHAB_KEYWORDS = {
        "rehab", "rehabilitation", "physiotherapy", "physical therapy",
        "mobility", "stroke recovery", "prosthetic", "orthopedic recovery"
    }

    DIAGNOSTIC_KEYWORDS = {
        "mri", "ct scan", "x-ray", "imaging", "diagnostic", "ultrasound", "biopsy"
    }

    OUTPATIENT_KEYWORDS = {
        "checkup", "consultation", "mild fever", "sprain", "rash", "outpatient",
        "follow-up", "follow up", "minor", "headache", "flu-like"
    }

    VIP_PRIVATE_KEYWORDS = {
        "private", "vip", "executive", "observation", "rest", "single room"
    }

    def _detect_clinical_intent(self, profile: dict) -> dict:
        text = f"{profile.get('medical_condition', '')} {profile.get('symptoms', '')}".lower()
        emergency = profile.get("emergency_level", "moderate").lower()
        explicit_iso = bool(profile.get("requires_isolation", False))
        age = int(profile.get("age", 40))

        iso_hits = [kw for kw in self.ISOLATION_KEYWORDS if kw in text]
        inferred_isolation = explicit_iso or len(iso_hits) > 0

        required_equipment: List[str] = []
        preferred_types: List[str] = []
        target_floor = 2
        inferred_department = "General Medicine"
        rationale_tag = "General Inpatient Care"

        if inferred_isolation:
            target_floor = 4
            inferred_department = "Isolation & Infectious Control"
            preferred_types = ["isolation", "icu"]
            required_equipment = ["Negative Pressure HVAC", "HEPA Filtration", "Isolation Monitor"]
            rationale_tag = "Airborne/Infectious Containment"
        elif any(kw in text for kw in self.SURGERY_KEYWORDS) and not any(kw in text for kw in self.PACU_KEYWORDS):
            target_floor = 3
            inferred_department = "Surgery & Operation Theatres"
            preferred_types = ["ot", "pacu"]
            required_equipment = ["Anesthesia Workstation", "Surgical Lighting", "Vital Monitor"]
            rationale_tag = "Surgical Intervention"
        elif any(kw in text for kw in self.PACU_KEYWORDS):
            target_floor = 3
            inferred_department = "Post-Operative Care (PACU)"
            preferred_types = ["pacu", "ward"]
            required_equipment = ["Post-Op Telemetry", "Oxygen Supply"]
            rationale_tag = "Post-Operative Recovery"
        elif emergency == "critical" or any(kw in text for kw in self.CRITICAL_ICU_KEYWORDS):
            target_floor = 4
            inferred_department = "ICU & Critical Care"
            preferred_types = ["icu", "emergency"]
            required_equipment = ["Mechanical Ventilator", "Multi-Parameter ICU Monitor", "Infusion Pumps"]
            rationale_tag = "Critical Care Stabilization"
        elif emergency == "high" or any(kw in text for kw in self.EMERGENCY_KEYWORDS):
            target_floor = 1
            inferred_department = "Emergency & Trauma"
            preferred_types = ["emergency", "icu"]
            required_equipment = ["Crash Cart", "Defibrillator", "Oxygen Supply"]
            rationale_tag = "Immediate Emergency Triage"
        elif any(kw in text for kw in self.CARDIOLOGY_KEYWORDS):
            target_floor = 5
            inferred_department = "Cardiology Specialty"
            preferred_types = ["specialty", "icu", "private"]
            required_equipment = ["Cardiac Telemetry", "ECG Monitor"]
            rationale_tag = "Specialized Cardiac Monitoring"
        elif any(kw in text for kw in self.NEUROLOGY_KEYWORDS):
            target_floor = 5
            inferred_department = "Neurology & Stroke Unit"
            preferred_types = ["specialty", "icu"]
            required_equipment = ["Neuro Telemetry", "Oxygen Supply"]
            rationale_tag = "Neurological Care"
        elif any(kw in text for kw in self.PEDIATRIC_MATERNITY_KEYWORDS) or age <= 12:
            target_floor = 5
            inferred_department = "Pediatrics & Maternity"
            preferred_types = ["specialty", "private", "ward"]
            required_equipment = ["Pediatric/Maternity Monitor"]
            rationale_tag = "Pediatric / Maternal Specialty Care"
        elif any(kw in text for kw in self.REHAB_KEYWORDS):
            target_floor = 5
            inferred_department = "Rehabilitation & Physiotherapy"
            preferred_types = ["rehab", "private"]
            required_equipment = ["Physiotherapy Rig", "Mobility Support"]
            rationale_tag = "Restorative Rehabilitation"
        elif any(kw in text for kw in self.DIAGNOSTIC_KEYWORDS):
            target_floor = 1
            inferred_department = "Diagnostic Imaging"
            preferred_types = ["diagnostic", "opd"]
            required_equipment = ["CT/MRI/X-Ray Imaging"]
            rationale_tag = "Diagnostic Evaluation"
        elif emergency == "low" and any(kw in text for kw in self.OUTPATIENT_KEYWORDS):
            target_floor = 1
            inferred_department = "Outpatient Department (OPD)"
            preferred_types = ["opd", "ward"]
            required_equipment = ["Examination Unit"]
            rationale_tag = "Outpatient Consultation"
        elif any(kw in text for kw in self.VIP_PRIVATE_KEYWORDS):
            target_floor = 5
            inferred_department = "Private Patient Suites"
            preferred_types = ["private", "ward"]
            required_equipment = ["Smart Bed", "Vital Monitor"]
            rationale_tag = "Private Suite Care"
        else:
            target_floor = 2
            inferred_department = "General Medicine"
            preferred_types = ["ward", "private"]
            required_equipment = ["Oxygen Supply", "Vital Monitor"]
            rationale_tag = "General Medical Admission"

        return {
            "inferred_isolation": inferred_isolation,
            "iso_hits": iso_hits,
            "target_floor": target_floor,
            "inferred_department": inferred_department,
            "preferred_types": preferred_types,
            "required_equipment": required_equipment,
            "rationale_tag": rationale_tag,
            "emergency": emergency,
        }

    def _score_room(self, room: Room, intent: dict) -> Tuple[float, List[str], List[str]]:
        if not room.is_allocatable:
            return -1.0, [], []

        free_beds = sum(1 for b in room.beds if not b.is_occupied and not b.is_reserved)
        if free_beds <= 0:
            return -1.0, [], []

        if room.status in ("cleaning", "maintenance", "occupied"):
            return -1.0, [], []

        # Strict isolation safety guard: isolation patients should only go to isolation rooms unless none exist (handled via fallback)
        score = 0.0
        reasons: List[str] = []
        warnings: List[str] = []

        # 1. Isolation compatibility (huge weight)
        if intent["inferred_isolation"]:
            if room.is_isolation or room.room_type == "isolation":
                score += 45.0
                reasons.append("Negative-pressure isolation room matches infectious containment protocol")
            else:
                # Non-isolation room for isolation patient is penalized heavily (only emergency fallback)
                score -= 40.0
                warnings.append("Not a dedicated isolation room (emergency overflow fallback only)")
        else:
            if room.is_isolation or room.room_type == "isolation":
                score -= 25.0
                warnings.append("Reserved primarily for infectious isolation cases")

        # 2. Room type match
        preferred_types = intent["preferred_types"]
        if room.room_type in preferred_types:
            rank = preferred_types.index(room.room_type)
            pts = 30.0 - (rank * 7.0)
            score += pts
            reasons.append(f"Room type '{room.room_type.upper()}' aligns with {intent['rationale_tag']}")
        else:
            score += 4.0
            warnings.append(f"Alternative room type ({room.room_type}) outside primary specialty")

        # 3. Floor alignment
        if room.floor_number == intent["target_floor"]:
            score += 15.0
            reasons.append(f"Located on optimal Floor {room.floor_number} ({intent['inferred_department']})")
        else:
            dist = abs(room.floor_number - intent["target_floor"])
            score += max(0.0, 6.0 - dist * 1.5)

        # 4. Equipment match
        try:
            room_equip = json.loads(room.equipment or "[]")
        except Exception:
            room_equip = []
        room_equip_lower = " ".join(room_equip).lower()
        matched_equip = []
        for req in intent["required_equipment"]:
            first_word = req.lower().split()[0]
            if first_word in room_equip_lower or req.lower() in room_equip_lower:
                matched_equip.append(req)
        if intent["required_equipment"]:
            equip_ratio = len(matched_equip) / len(intent["required_equipment"])
            score += equip_ratio * 12.0
            if matched_equip:
                reasons.append(f"Equipped with required: {', '.join(matched_equip)}")

        # 5. Emergency readiness & bed availability
        if room.status == "reserved":
            score -= 18.0
            warnings.append("Room currently has a pending reservation")
        else:
            score += 8.0

        bed_ratio = free_beds / max(1, room.total_beds)
        score += bed_ratio * 6.0
        reasons.append(f"{free_beds} of {room.total_beds} bed(s) immediately available")

        if intent["emergency"] == "critical" and room.room_type in ("icu", "emergency", "isolation"):
            score += 8.0
            reasons.append("Prioritized for Critical emergency acuity")
        elif intent["emergency"] == "high" and room.floor_number in (1, 3, 4):
            score += 5.0
            reasons.append("Fast-response clinical floor for High priority patient")

        return round(score, 1), reasons, warnings

    def predict(self, patient_profile: dict, rooms: List[Room]) -> dict:
        intent = self._detect_clinical_intent(patient_profile)
        candidates = []

        for room in rooms:
            score, reasons, warnings = self._score_room(room, intent)
            if score <= 0:
                continue

            free_beds = sum(1 for b in room.beds if not b.is_occupied and not b.is_reserved)
            try:
                equip_list = json.loads(room.equipment or "[]")
            except Exception:
                equip_list = []

            confidence = int(min(99, max(35, round((score / 100.0) * 100))))
            candidates.append({
                "room_id": room.id,
                "room_number": room.room_number,
                "room_name": room.name,
                "floor_number": room.floor_number,
                "department": room.department,
                "room_type": room.room_type,
                "status": room.status,
                "is_isolation": room.is_isolation,
                "available_beds": free_beds,
                "total_beds": room.total_beds,
                "equipment": equip_list,
                "score": score,
                "confidence": confidence,
                "reasons": reasons,
                "warnings": warnings,
            })

        candidates.sort(key=lambda c: (-c["score"], -c["available_beds"], c["floor_number"]))

        recommended = candidates[0] if candidates else None
        alternatives = candidates[1:5] if len(candidates) > 1 else []

        no_suitable_room = recommended is None
        alert_message = None

        if no_suitable_room:
            alert_message = (
                f"ALERT: No suitable available beds found for {intent['inferred_department']} "
                f"(Floor {intent['target_floor']}). All compatible rooms are occupied, reserved, or under cleaning/maintenance."
            )
        elif recommended["room_type"] not in intent["preferred_types"] or (
            intent["inferred_isolation"] and not recommended["is_isolation"]
        ):
            alert_message = (
                f"Preferred {intent['inferred_department']} rooms on Floor {intent['target_floor']} are currently unavailable. "
                f"AI suggests safest alternative: Room {recommended['room_number']} (Floor {recommended['floor_number']})."
            )

        clinical_summary = (
            f"AI Triage classified case under '{intent['rationale_tag']}' "
            f"({intent['emergency'].upper()} priority"
            f"{', Isolation Required' if intent['inferred_isolation'] else ''}). "
            f"Optimal target: Floor {intent['target_floor']} — {intent['inferred_department']}."
        )

        return {
            "recommended_room": recommended,
            "alternatives": alternatives,
            "inferred_isolation": intent["inferred_isolation"],
            "inferred_department": intent["inferred_department"],
            "target_floor": intent["target_floor"],
            "clinical_summary": clinical_summary,
            "no_suitable_room": no_suitable_room,
            "alert_message": alert_message,
            "model_version": self.model_version,
        }


class HybridAllocationEngine:
    """
    Wrapper orchestrating the active predictor.
    To integrate a trained scikit-learn/PyTorch predictor in the future,
    pass an instance of BaseAllocationPredictor to set_predictor().
    """

    def __init__(self, predictor: Optional[BaseAllocationPredictor] = None):
        self._predictor: BaseAllocationPredictor = predictor or RuleBasedMedicalAllocator()

    def set_predictor(self, predictor: BaseAllocationPredictor):
        self._predictor = predictor

    def suggest(self, patient_profile: dict, rooms: List[Room]) -> dict:
        return self._predictor.predict(patient_profile, rooms)


ai_engine = HybridAllocationEngine()
