import json
import os
import secrets
import smtplib
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, create_engine, select, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'reboot_recycle.db'}")
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
password_hash = PasswordHash.recommended()

app = FastAPI(title="Reboot Recycle", version="1.0.0")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    phone: Mapped[str] = mapped_column(String(30))
    cep: Mapped[str] = mapped_column(String(12))
    address: Mapped[str] = mapped_column(String(240))
    password_hash: Mapped[str] = mapped_column(String(500))
    role: Mapped[str] = mapped_column(String(20), default="citizen")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class SessionToken(Base):
    __tablename__ = "sessions"
    token: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime)


class PickupDate(Base):
    __tablename__ = "pickup_dates"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    pickup_date: Mapped[date] = mapped_column(Date, unique=True, index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    note: Mapped[str] = mapped_column(String(240), default="")


class Schedule(Base):
    __tablename__ = "schedules"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    pickup_date: Mapped[date] = mapped_column(Date)
    materials: Mapped[str] = mapped_column(Text)
    quantities: Mapped[str] = mapped_column(Text)
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="Agendado")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    customer: Mapped[User] = relationship()


class StatusHistory(Base):
    __tablename__ = "status_history"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    schedule_id: Mapped[int] = mapped_column(ForeignKey("schedules.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(String(240))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PasswordReset(Base):
    __tablename__ = "password_resets"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    token: Mapped[str] = mapped_column(String(100), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class RegisterData(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=30)
    cep: str = Field(min_length=8, max_length=12)
    address: str = Field(min_length=5, max_length=240)
    password: str = Field(min_length=8, max_length=100)


class LoginData(BaseModel):
    email: EmailStr
    password: str


class ScheduleData(BaseModel):
    pickup_date: date
    materials: list[str] = Field(min_length=1)
    quantities: dict[str, int]
    notes: str = Field(default="", max_length=1000)


class StatusData(BaseModel):
    status: str


class PickupDateData(BaseModel):
    pickup_date: date
    active: bool = True
    note: str = Field(default="", max_length=240)


class ManagedUserData(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=30)
    cep: str = Field(default="-", max_length=12)
    address: str = Field(default="-", max_length=240)
    password: str = Field(min_length=8, max_length=100)
    role: str


class ResetPasswordData(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=100)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def serialize_user(user):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}


def current_user(authorization: str | None = Header(default=None), db=Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Entre na sua conta para continuar.")
    token = authorization[7:]
    session = db.get(SessionToken, token)
    if not session or session.expires_at < datetime.utcnow():
        raise HTTPException(401, "Sua sessão expirou. Entre novamente.")
    user = db.get(User, session.user_id)
    if not user:
        raise HTTPException(401, "Conta não encontrada.")
    return user


def allow_roles(*roles):
    def check(user=Depends(current_user)):
        if user.role not in roles:
            raise HTTPException(403, "Seu perfil não tem acesso a esta função.")
        return user
    return check


def schedule_dict(row):
    return {
        "id": row.id,
        "user_id": row.user_id,
        "customer_name": row.customer.name if row.customer else "",
        "pickup_date": row.pickup_date.isoformat(),
        "materials": json.loads(row.materials),
        "quantities": json.loads(row.quantities),
        "notes": row.notes,
        "status": row.status,
        "created_at": row.created_at.isoformat(),
    }


def send_recovery_email(email: str, token: str):
    host = os.getenv("SMTP_HOST")
    if not host:
        return False
    message = EmailMessage()
    message["Subject"] = "Recuperação de senha — Reboot Recycle"
    message["From"] = os.getenv("SMTP_FROM", "no-reply@rebootrecycle.com")
    message["To"] = email
    reset_url = os.getenv("APP_PUBLIC_URL", "http://127.0.0.1:8000") + f"/?reset={token}"
    message.set_content(
        "Recebemos uma solicitação para redefinir sua senha do Reboot Recycle.\n\n"
        f"Acesse este endereço para continuar: {reset_url}\n"
        "Se você não solicitou a alteração, ignore esta mensagem."
    )
    with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587"))) as smtp:
        smtp.starttls()
        smtp.login(os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASSWORD", ""))
        smtp.send_message(message)
    return True


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.email == os.getenv("ADMIN_EMAIL", "admin@rebootrecycle.com")))
        if not admin:
            db.add(User(
                name="Administrador Reboot Recycle",
                email=os.getenv("ADMIN_EMAIL", "admin@rebootrecycle.com"),
                phone="-", cep="-", address="-",
                password_hash=password_hash.hash(os.getenv("ADMIN_PASSWORD", "Admin@123")),
                role="admin",
            ))
            db.commit()


@app.get("/")
def index():
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/manifest.webmanifest")
def manifest():
    return FileResponse(BASE_DIR / "static" / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/service-worker.js")
def service_worker():
    return FileResponse(BASE_DIR / "static" / "service-worker.js", media_type="application/javascript")


@app.post("/api/register")
def register(data: RegisterData, db=Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Este e-mail já está cadastrado.")
    user = User(
        name=data.name.strip(), email=email, phone=data.phone, cep=data.cep,
        address=data.address, password_hash=password_hash.hash(data.password), role="citizen",
    )
    db.add(user)
    db.commit()
    return {"message": "Cadastro realizado. Você já pode entrar."}


@app.post("/api/login")
def login(data: LoginData, db=Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not password_hash.verify(data.password, user.password_hash):
        raise HTTPException(401, "E-mail ou senha incorretos.")
    token = secrets.token_urlsafe(40)
    db.add(SessionToken(token=token, user_id=user.id, expires_at=datetime.utcnow() + timedelta(days=7)))
    db.commit()
    return {"token": token, "user": serialize_user(user)}


@app.post("/api/logout")
def logout(authorization: str | None = Header(default=None), db=Depends(get_db)):
    if authorization and authorization.startswith("Bearer "):
        session = db.get(SessionToken, authorization[7:])
        if session:
            db.delete(session)
            db.commit()
    return {"message": "Sessão encerrada."}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return serialize_user(user)


@app.post("/api/password-recovery")
def password_recovery(payload: dict, db=Depends(get_db)):
    email = str(payload.get("email", "")).strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    # A resposta é genérica para não revelar quais endereços possuem cadastro.
    if user:
        token = secrets.token_urlsafe(32)
        db.add(PasswordReset(user_id=user.id, token=token, expires_at=datetime.utcnow() + timedelta(minutes=30)))
        db.commit()
        try:
            sent = send_recovery_email(email, token)
        except Exception:
            sent = False
        if not sent and os.getenv("APP_ENV") == "development":
            return {"message": "SMTP não configurado. Para testes locais, use o token exibido no terminal do servidor.", "development_token": token}
    return {"message": "Se o e-mail estiver cadastrado, as instruções de recuperação serão enviadas."}


@app.post("/api/password-reset")
def password_reset(data: ResetPasswordData, db=Depends(get_db)):
    reset = db.scalar(select(PasswordReset).where(PasswordReset.token == data.token))
    if not reset or reset.used or reset.expires_at < datetime.utcnow():
        raise HTTPException(400, "Link inválido ou expirado. Solicite uma nova recuperação.")
    user = db.get(User, reset.user_id)
    user.password_hash = password_hash.hash(data.password)
    reset.used = True
    db.commit()
    return {"message": "Senha alterada. Você já pode entrar."}


@app.get("/api/available-dates")
def available_dates(month: str, db=Depends(get_db)):
    try:
        year, month_number = map(int, month.split("-"))
        date(year, month_number, 1)
    except Exception:
        raise HTTPException(400, "Informe o mês no formato AAAA-MM.")
    first = date(year, month_number, 1)
    next_month = date(year + (month_number == 12), month_number % 12 + 1, 1)
    rows = db.scalars(
        select(PickupDate).where(
            PickupDate.active.is_(True),
            PickupDate.pickup_date >= max(first, date.today()),
            PickupDate.pickup_date < next_month,
        ).order_by(PickupDate.pickup_date)
    ).all()
    return {"dates": [row.pickup_date.isoformat() for row in rows]}


@app.get("/api/cooperative/pickup-dates")
def list_pickup_dates(user=Depends(allow_roles("cooperative", "admin")), db=Depends(get_db)):
    rows = db.scalars(select(PickupDate).order_by(PickupDate.pickup_date)).all()
    return [{"id": x.id, "pickup_date": x.pickup_date.isoformat(), "active": x.active, "note": x.note} for x in rows]


@app.post("/api/cooperative/pickup-dates")
def save_pickup_date(data: PickupDateData, user=Depends(allow_roles("cooperative", "admin")), db=Depends(get_db)):
    if data.pickup_date < date.today():
        raise HTTPException(400, "A data precisa ser hoje ou futura.")
    row = db.scalar(select(PickupDate).where(PickupDate.pickup_date == data.pickup_date))
    if row:
        row.active, row.note = data.active, data.note
    else:
        row = PickupDate(pickup_date=data.pickup_date, active=data.active, note=data.note)
        db.add(row)
    db.commit()
    return {"message": "Disponibilidade atualizada."}


@app.post("/api/schedules")
def create_schedule(data: ScheduleData, user=Depends(current_user), db=Depends(get_db)):
    if data.pickup_date < date.today():
        raise HTTPException(400, "Escolha uma data futura.")
    available = db.scalar(select(PickupDate).where(
        PickupDate.pickup_date == data.pickup_date, PickupDate.active.is_(True)
    ))
    if not available:
        raise HTTPException(400, "Esta data não está disponível para coleta.")
    allowed_materials = {
        "Celulares", "Computadores", "Notebooks", "Tablets",
        "Carregadores", "Pilhas e baterias", "Cabos e acessórios", "Outros eletrônicos",
    }
    if not set(data.materials).issubset(allowed_materials):
        raise HTTPException(400, "Foi informado um material não reconhecido.")
    if set(data.quantities) != set(data.materials) or any(q < 1 or q > 999 for q in data.quantities.values()):
        raise HTTPException(400, "Informe uma quantidade válida para cada material.")
    row = Schedule(
        user_id=user.id, pickup_date=data.pickup_date,
        materials=json.dumps(data.materials, ensure_ascii=False),
        quantities=json.dumps(data.quantities, ensure_ascii=False),
        notes=data.notes.strip(), status="Agendado",
    )
    db.add(row)
    db.flush()
    db.add(StatusHistory(schedule_id=row.id, status="Agendado", message="Solicitação registrada."))
    db.commit()
    return {"id": row.id, "message": "Sua coleta foi agendada."}


@app.get("/api/schedules")
def list_schedules(user=Depends(current_user), db=Depends(get_db)):
    query = select(Schedule).order_by(Schedule.pickup_date.desc(), Schedule.id.desc())
    if user.role == "citizen":
        query = query.where(Schedule.user_id == user.id)
    rows = db.scalars(query).all()
    return [schedule_dict(row) for row in rows]


@app.post("/api/schedules/{schedule_id}/cancel")
def cancel_schedule(schedule_id: int, user=Depends(current_user), db=Depends(get_db)):
    row = db.get(Schedule, schedule_id)
    if not row or (user.role == "citizen" and row.user_id != user.id):
        raise HTTPException(404, "Agendamento não encontrado.")
    if row.status != "Agendado":
        raise HTTPException(400, "Este agendamento não pode mais ser cancelado.")
    row.status = "Cancelado"
    db.add(StatusHistory(schedule_id=row.id, status="Cancelado", message="Agendamento cancelado."))
    db.commit()
    return {"message": "Agendamento cancelado."}


@app.patch("/api/schedules/{schedule_id}/status")
def update_status(schedule_id: int, data: StatusData, user=Depends(allow_roles("cooperative", "admin")), db=Depends(get_db)):
    allowed = {"Confirmado", "Em andamento", "Concluído", "Cancelado"}
    if data.status not in allowed:
        raise HTTPException(400, "Status inválido.")
    row = db.get(Schedule, schedule_id)
    if not row:
        raise HTTPException(404, "Agendamento não encontrado.")
    row.status = data.status
    db.add(StatusHistory(schedule_id=row.id, status=data.status, message=f"Status atualizado para {data.status}."))
    db.commit()
    return {"message": "Status atualizado."}


@app.get("/api/notifications")
def notifications(user=Depends(current_user), db=Depends(get_db)):
    query = select(StatusHistory).join(Schedule).where(Schedule.user_id == user.id).order_by(StatusHistory.created_at.desc())
    rows = db.scalars(query).all()
    return [{"id": x.id, "schedule_id": x.schedule_id, "status": x.status, "message": x.message, "created_at": x.created_at.isoformat()} for x in rows]


@app.get("/api/admin/users")
def list_users(user=Depends(allow_roles("admin")), db=Depends(get_db)):
    rows = db.scalars(select(User).order_by(User.name)).all()
    return [{"id": x.id, "name": x.name, "email": x.email, "phone": x.phone, "role": x.role} for x in rows]


@app.post("/api/admin/users")
def create_managed_user(data: ManagedUserData, user=Depends(allow_roles("admin")), db=Depends(get_db)):
    if data.role not in {"cooperative", "admin"}:
        raise HTTPException(400, "Perfil inválido para esta operação.")
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(409, "Este e-mail já está cadastrado.")
    row = User(
        name=data.name, email=data.email.lower(), phone=data.phone, cep=data.cep,
        address=data.address, password_hash=password_hash.hash(data.password), role=data.role,
    )
    db.add(row)
    db.commit()
    return {"message": "Usuário criado."}


@app.get("/api/admin/report")
def report(user=Depends(allow_roles("admin")), db=Depends(get_db)):
    total = db.scalar(select(func.count(Schedule.id))) or 0
    status_rows = db.execute(select(Schedule.status, func.count(Schedule.id)).group_by(Schedule.status)).all()
    material_rows = db.scalars(select(Schedule.materials)).all()
    totals = {}
    for value in material_rows:
        for material in json.loads(value):
            totals[material] = totals.get(material, 0) + 1
    return {
        "total": total,
        "status": [{"status": status, "total": count} for status, count in status_rows],
        "materials": [{"material": name, "total": count} for name, count in sorted(totals.items())],
    }
