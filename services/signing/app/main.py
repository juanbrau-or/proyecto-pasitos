from __future__ import annotations

import os
from hashlib import sha256
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile

import gnupg
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field


APP_NAME = "Pasitos Signing Service"
ALGORITHM = "GPG detached signature / SHA256"
SIGNATURE_MODE = "detached"


class SignRequest(BaseModel):
    payload: str = Field(..., description="Exact canonical UTF-8 text to sign")


class SignResponse(BaseModel):
    ok: bool = True
    payload: str
    signature: str
    algorithm: str
    keyFingerprint: str | None
    fingerprint: str | None = None
    signedAt: str
    mode: str = SIGNATURE_MODE
    payloadHash: str
    payloadBytes: int


class VerifyRequest(BaseModel):
    payload: str
    signature: str


class VerifyResponse(BaseModel):
    ok: bool
    valid: bool
    fingerprint: str | None
    status: str
    mode: str = SIGNATURE_MODE
    payloadHash: str
    payloadBytes: int
    detail: str | None = None


def payload_bytes(payload: str) -> bytes:
    return payload.encode("utf-8")


def payload_digest(payload: str) -> str:
    return sha256(payload_bytes(payload)).hexdigest()


def require_internal_token(x_signing_token: str | None = Header(default=None)) -> None:
    expected = os.getenv("SIGNING_SERVICE_TOKEN")
    if expected and x_signing_token != expected:
        raise HTTPException(status_code=401, detail="Invalid signing service token")


def gpg_home() -> Path:
    home = Path(os.getenv("GNUPGHOME") or os.getenv("GPG_HOME") or "./data/gnupg")
    home.mkdir(parents=True, exist_ok=True)
    os.chmod(home, 0o700)
    return home


def get_gpg() -> gnupg.GPG:
    return gnupg.GPG(gnupghome=str(gpg_home()))


def ensure_key() -> str:
    gpg = get_gpg()
    configured = os.getenv("PASITOS_GPG_FINGERPRINT")
    if configured:
        return configured

    keys = gpg.list_keys(secret=True)
    if keys:
        return keys[0]["fingerprint"]

    name = os.getenv("PASITOS_GPG_NAME") or os.getenv("GPG_KEY_NAME") or "Pasitos Institucional"
    email = os.getenv("PASITOS_GPG_EMAIL") or os.getenv("GPG_KEY_EMAIL") or "firma@pasitos.local"
    passphrase = os.getenv("PASITOS_GPG_PASSPHRASE") or os.getenv("GPG_PASSPHRASE") or "pasitos-dev-gpg-passphrase-change-me"
    key_input = gpg.gen_key_input(
        name_real=name,
        name_email=email,
        passphrase=passphrase,
        key_type="RSA",
        key_length=3072,
        expire_date="2y",
    )
    key = gpg.gen_key(key_input)
    if not key.fingerprint:
        raise RuntimeError("Could not generate institutional GPG key")
    return key.fingerprint


app = FastAPI(title=APP_NAME, version="1.0.0")


@app.on_event("startup")
def startup() -> None:
    ensure_key()


@app.get("/health")
def health() -> dict[str, str]:
    fingerprint = ensure_key()
    return {"status": "ok", "fingerprint": fingerprint, "gnupgHome": str(gpg_home())}


@app.get("/fingerprint", dependencies=[Depends(require_internal_token)])
def fingerprint() -> dict[str, str]:
    return {"fingerprint": ensure_key()}


@app.post("/sign", response_model=SignResponse, dependencies=[Depends(require_internal_token)])
def sign(request: SignRequest) -> SignResponse:
    gpg = get_gpg()
    fingerprint = ensure_key()
    payload = request.payload
    payload_data = payload_bytes(payload)
    passphrase = os.getenv("PASITOS_GPG_PASSPHRASE") or os.getenv("GPG_PASSPHRASE") or "pasitos-dev-gpg-passphrase-change-me"

    with NamedTemporaryFile("wb", delete=False) as payload_file:
        payload_file.write(payload_data)
        payload_path = payload_file.name

    try:
        with open(payload_path, "rb") as payload_file:
            signed = gpg.sign_file(
                payload_file,
                keyid=fingerprint,
                passphrase=passphrase,
                detach=True,
                clearsign=False,
                binary=False,
                extra_args=["--pinentry-mode", "loopback", "--digest-algo", "SHA256"],
            )
    finally:
        Path(payload_path).unlink(missing_ok=True)

    if not signed:
        raise HTTPException(status_code=500, detail=f"GPG detached signing failed: {signed.status}")

    return SignResponse(
        ok=True,
        payload=payload,
        signature=str(signed),
        algorithm=ALGORITHM,
        keyFingerprint=fingerprint,
        fingerprint=fingerprint,
        signedAt=datetime.now(timezone.utc).isoformat(),
        mode=SIGNATURE_MODE,
        payloadHash=payload_digest(payload),
        payloadBytes=len(payload_data),
    )


@app.post("/verify-signature", response_model=VerifyResponse, dependencies=[Depends(require_internal_token)])
def verify_signature(request: VerifyRequest) -> VerifyResponse:
    gpg = get_gpg()
    payload = request.payload
    payload_data = payload_bytes(payload)

    with NamedTemporaryFile("w", delete=False, encoding="utf-8") as signature_file:
        signature_file.write(request.signature)
        signature_path = signature_file.name

    try:
        verified = gpg.verify_data(signature_path, payload_data)
    finally:
        Path(signature_path).unlink(missing_ok=True)

    status = getattr(verified, "status", "") or ("signature valid" if verified else "signature bad")
    return VerifyResponse(
        ok=bool(verified),
        valid=bool(verified),
        fingerprint=getattr(verified, "fingerprint", None) or None,
        status=status,
        mode=SIGNATURE_MODE,
        payloadHash=payload_digest(payload),
        payloadBytes=len(payload_data),
        detail=getattr(verified, "stderr", None) or None,
    )


@app.get("/public-key", dependencies=[Depends(require_internal_token)])
def public_key() -> dict[str, str | None]:
    gpg = get_gpg()
    fingerprint = ensure_key()
    exported = gpg.export_keys(fingerprint)
    if not exported:
        raise HTTPException(status_code=404, detail="Public key not found")
    return {"fingerprint": fingerprint, "publicKey": exported}
