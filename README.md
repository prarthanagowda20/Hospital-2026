# AegisMed 3D — AI-Powered 3D Smart Hospital Management & Patient Room Allocation System

A complete, full-stack prototype featuring an interactive **5-floor 3D hospital digital twin** built with **React Three Fiber / Three.js**, **Python FastAPI**, **SQLite (SQLAlchemy)**, **WebSockets** for real-time updates, **Role-Based Access Control (JWT)**, and an **AI-powered Clinical Room Allocation Engine**.

---

## Key Features

1. **Interactive 5-Floor 3D Hospital Visualization (`Three.js` / `React Three Fiber`)**
   - Full 5-storey hospital building with exterior ambulance bay, rooftop helipad, moving glass elevators, staircases, central corridors, and 38 detailed rooms.
   - Rotate, zoom, pan, isolate individual floors (`Floor 1`–`Floor 5`), toggle per-floor visibility (Show/Hide), and switch to **Exploded View**.
   - Live room status colors:
     - **Green**: Available rooms
     - **Red**: Occupied rooms
     - **Yellow**: Reserved rooms (pending staff approval / standby)
     - **Blue**: Cleaning or Maintenance
     - **Purple**: Isolation rooms
   - Live 3D hospital beds inside rooms showing individual occupied vs. free beds, surgical tables & lights in OTs, CT/MRI scanners in Diagnostics, and reception desks.
   - Click any room to open the **Room Inspector** with live bed occupancy, equipment, discharge, transfer, and cleaning confirmation actions.

2. **AI-Based Patient Room Allocation (`backend/ai_allocator.py`)**
   - Evaluates medical condition, symptoms, emergency severity (`low`, `moderate`, `high`, `critical`), isolation/airborne risk, equipment requirements, and live bed availability.
   - Suggests optimal floor, department, and room with explainable scoring reasons + alternative rooms.
   - Emits shortage/fallback alerts when preferred rooms are full.
   - Enforces **Medical Staff Approval** before confirming bed occupancy and prevents double allocation.
   - Smoothly flies the 3D camera directly to the allocated room.

3. **5-Floor Architecture**
   - **Floor 1**: Main Reception, Triage, Emergency Trauma Bays, Outpatient Clinics (OPD), Diagnostic Imaging & Pathology Lab.
   - **Floor 2**: General Medicine Wards, Semi-Private & Inpatient Rooms, Nursing Hub.
   - **Floor 3**: Pre-Op Suite, Operation Theatres (OT-1, OT-2, OT-3), Post-Operative Care Units (PACU), Sterile Supply.
   - **Floor 4**: ICU Bays, Cardiac Critical Care (CCU), Negative-Pressure Isolation Wing, Central Monitoring.
   - **Floor 5**: Cardiology, Neurology & Stroke, Pediatrics & Maternity, VIP Private Suites, Rehabilitation & Physiotherapy.

4. **Role-Based Access Control (4 User Roles)**
   - **Hospital Administrator**: `admin` / `admin123`
   - **Doctor**: `doctor` / `doctor123`
   - **Nurse**: `nurse` / `nurse123`
   - **Receptionist**: `reception` / `reception123`

---

## Setup & Run Instructions (Windows / macOS / Linux)

### 1. Backend Setup (FastAPI + SQLite)
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
The SQLite database (`backend/hospital.db`) is automatically created and seeded with 5 floors, 38 rooms, beds, realistic sample patients, allocation history, and notifications on first startup.

### 2. Frontend Setup (React + Vite + Three.js)
In a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Open **http://127.0.0.1:5173** in your browser.

### One-Command Launch on Windows
From the project root:
```powershell
.\start.ps1
```
