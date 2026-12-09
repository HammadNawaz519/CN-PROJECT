import os, socket, base64
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Text, text
from sqlalchemy.orm import sessionmaker, declarative_base, Session
import bcrypt, jwt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def load_env(path=".env"):
    if os.path.exists(path):
        with open(path) as f:
            for line in f:
                if "=" in line and not line.startswith("#"):
                    k, v = line.strip().split("=", 1)
                    os.environ.setdefault(k, v)

load_env()
DB_URL = os.environ["DB_URL"]
JWT_SECRET = os.environ["JWT_SECRET"]
AES_KEY = bytes.fromhex(os.environ["AES_KEY_HEX"])
LAB_IP = os.environ.get("LAB_IP", "192.168.59.20")

engine = create_engine(DB_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(16), default="user", nullable=False)

class StudentRecord(Base):
    __tablename__ = "records"
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    department = Column(String(80), nullable=False)
    encrypted_phone = Column(Text, nullable=False)
    owner_username = Column(String(64), nullable=False)

Base.metadata.create_all(bind=engine)

def encrypt_field(plain: str) -> str:
    nonce = os.urandom(12)
    ct = AESGCM(AES_KEY).encrypt(nonce, plain.encode(), None)
    return base64.b64encode(nonce + ct).decode()

def decrypt_field(token: str) -> str:
    raw = base64.b64decode(token)
    return AESGCM(AES_KEY).decrypt(raw[:12], raw[12:], None).decode()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

app = FastAPI(title="CN Lab API")

class AuthIn(BaseModel):
    username: str
    password: str
    role: Optional[str] = "user"

class PassChangeIn(BaseModel):
    old_password: str
    new_password: str

class RecordIn(BaseModel):
    full_name: str
    department: str
    phone: str

def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin role required")
    return user

@app.get("/api/v1/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    return {"hostname": socket.gethostname(), "ip": LAB_IP, "database_reachable": db_ok}

@app.post("/api/v1/auth/register", status_code=201)
def register(data: AuthIn, db: Session = Depends(get_db)):
    if len(data.username) < 3 or len(data.password) < 4:
        raise HTTPException(status_code=400, detail="Invalid input length")
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(status_code=400, detail="Username exists")
    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    role = "admin" if data.role == "admin" else "user"
    u = User(username=data.username, password_hash=hashed, role=role)
    db.add(u)
    db.commit()
    return {"message": "Registered", "username": u.username, "role": u.role}

@app.post("/api/v1/auth/login")
def login(data: AuthIn, response: Response, db: Session = Depends(get_db)):
    u = db.query(User).filter(User.username == data.username).first()
    if not u or not bcrypt.checkpw(data.password.encode(), u.password_hash.encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    exp = datetime.now(timezone.utc) + timedelta(minutes=30)
    token = jwt.encode({"sub": u.username, "role": u.role, "exp": exp}, JWT_SECRET, algorithm="HS256")
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=1800,
        path="/"
    )
    return {"message": "Logged in", "username": u.username, "role": u.role}

@app.post("/api/v1/auth/logout")
def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"message": "Logged out"}

@app.get("/api/v1/auth/me")
def me(user: dict = Depends(get_current_user)):
    return {"username": user["sub"], "role": user["role"]}

@app.put("/api/v1/auth/change-password")
def change_password(data: PassChangeIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    u = db.query(User).filter(User.username == user["sub"]).first()
    if not u or not bcrypt.checkpw(data.old_password.encode(), u.password_hash.encode()):
        raise HTTPException(status_code=401, detail="Wrong old password")
    u.password_hash = bcrypt.hashpw(data.new_password.encode(), bcrypt.gensalt()).decode()
    db.commit()
    return {"message": "Password updated"}

@app.post("/api/v1/records", status_code=201)
def create_record(data: RecordIn, user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not data.full_name.strip() or not data.department.strip() or not data.phone.strip():
        raise HTTPException(status_code=400, detail="All 3 fields required")
    rec = StudentRecord(
        full_name=data.full_name.strip(),
        department=data.department.strip(),
        encrypted_phone=encrypt_field(data.phone.strip()),
        owner_username=user["sub"]
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "full_name": rec.full_name, "department": rec.department, "phone": data.phone.strip()}

@app.get("/api/v1/records")
def list_records(user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(StudentRecord).all()
    return [
        {"id": r.id, "full_name": r.full_name, "department": r.department, "phone": decrypt_field(r.encrypted_phone), "owner": r.owner_username}
        for r in rows
    ]

@app.delete("/api/v1/records/{rec_id}")
def delete_record(rec_id: int, user: dict = Depends(require_admin), db: Session = Depends(get_db)):
    rec = db.query(StudentRecord).filter(StudentRecord.id == rec_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Record not found")
    db.delete(rec)
    db.commit()
    return {"message": "Deleted by admin"}

@app.get("/api/v1/admin/users")
def list_users(user: dict = Depends(require_admin), db: Session = Depends(get_db)):
    return [{"id": u.id, "username": u.username, "role": u.role} for u in db.query(User).all()]
