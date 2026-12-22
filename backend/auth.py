import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import List
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from dotenv import load_dotenv
from database import get_db
from models import User

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

SECRET_KEY = os.environ.get("HOSPITAL_SECRET_KEY", "aegis-3d-smart-hospital-2026-secret-key")
TOKEN_EXPIRE_SECONDS = 60 * 60 * 24  # 24 hours

security = HTTPBearer(auto_error=False)

ROLE_PERMISSIONS = {
    "admin": [
        "view_3d",
        "view_dashboard",
        "view_patients",
        "register_patient",
        "run_ai_allocation",
        "approve_allocation",
        "transfer_patient",
        "discharge_patient",
        "confirm_cleaning",
        "manage_rooms",
        "view_clinical_notes",
    ],
    "doctor": [
        "view_3d",
        "view_dashboard",
        "view_patients",
        "register_patient",
        "run_ai_allocation",
        "approve_allocation",
        "transfer_patient",
        "discharge_patient",
        "confirm_cleaning",
        "view_clinical_notes",
    ],
    "nurse": [
        "view_3d",
        "view_dashboard",
        "view_patients",
        "register_patient",
        "run_ai_allocation",
        "transfer_patient",
        "confirm_cleaning",
        "view_clinical_notes",
    ],
    "receptionist": [
        "view_3d",
        "view_dashboard",
        "view_patients",
        "register_patient",
        "run_ai_allocation",
    ],
}


def get_role_permissions(role: str) -> List[str]:
    return ROLE_PERMISSIONS.get(role, [])


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, hex_digest = stored_hash.split("$", 1)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
        return hmac.compare_digest(digest.hex(), hex_digest)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user: User) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload_dict = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role,
        "exp": int(time.time()) + TOKEN_EXPIRE_SECONDS,
    }
    payload = _b64url_encode(json.dumps(payload_dict).encode("utf-8"))
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Invalid token format")
        header, payload, signature = parts
        signing_input = f"{header}.{payload}".encode("ascii")
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        if not hmac.compare_digest(_b64url_decode(signature), expected_sig):
            raise ValueError("Invalid token signature")
        payload_data = json.loads(_b64url_decode(payload).decode("utf-8"))
        if payload_data.get("exp", 0) < int(time.time()):
            raise ValueError("Token expired")
        return payload_data
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_access_token(credentials.credentials)
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive",
        )
    return user


def require_permission(permission: str):
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        perms = get_role_permissions(current_user.role)
        if permission not in perms:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current_user.role}' lacks required permission: {permission}",
            )
        return current_user
    return dependency
