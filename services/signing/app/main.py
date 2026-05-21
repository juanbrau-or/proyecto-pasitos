from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

import gnupg
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field


APP_NAME = "Pasitos Signing Service"
ALGORITHM = "GPG detached signature / SHA256"


class SignRequest(BaseModel):
    payload: str | dict[str, Any] = Field(..., description="Canonical string or JSON payload")


class SignResponse(BaseModel):
    payload: str
    signature: str
    algorithm: str
    keyFingerprint: str | None
    signedAt: str


class VerifyRequest(BaseModel):
    payload: str | dict[str, Any]
    signature: str


class VerifyResponse(BaseModel):
    valid: bool
    fingerprint: str | None
    status: str


def canonical_payload(payload: str | dict[str, Any]) -> str:
    if isinstance(payload, str):
        return payload
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def require_internal_token(x_signing_token: str | None = Header(default=None)) -> None:
    expected = os.getenv("SIGNING_SERVICE_TOKEN")
    if expected and x_signing_token != expected:
        raise HTTPException(status_code=401, detail="Invalid signing service token")


def gpg_home() -> Path:
    home = Path(os.getenv("GNUPGHOME", "./data/gnupg"))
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

    name = os.getenv("PASITOS_GPG_NAME", "Pasitos Institucional")
    email = os.getenv("PASITOS_GPG_EMAIL", "firma@pasitos.local")
    passphrase = os.getenv("PASITOS_GPG_PASSPHRASE", "dev-gpg-passphrase-change-me")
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
    return {"status": "ok", "fingerprint": fingerprint}


@app.post("/sign", response_model=SignResponse, dependencies=[Depends(require_internal_token)])
def sign(request: SignRequest) -> SignResponse:
    gpg = get_gpg()
    fingerprint = ensure_key()
    payload = canonical_payload(request.payload)
    passphrase = os.getenv("PASITOS_GPG_PASSPHRASE", "dev-gpg-passphrase-change-me")
    signed = gpg.sign(
        payload,
        keyid=fingerprint,
        passphrase=passphrase,
        detach=True,
        clearsign=False,
        extra_args=["--digest-algo", "SHA256"],
    )
    if not signed:
        raise HTTPException(status_code=500, detail=f"GPG signing failed: {signed.status}")

    return SignResponse(
        payload=payload,
        signature=str(signed),
        algorithm=ALGORITHM,
        keyFingerprint=fingerprint,
        signedAt=datetime.now(timezone.utc).isoformat(),
    )


@app.post("/verify-signature", response_model=VerifyResponse, dependencies=[Depends(require_internal_token)])
def verify_signature(request: VerifyRequest) -> VerifyResponse:
    gpg = get_gpg()
    payload = canonical_payload(request.payload)

    with NamedTemporaryFile("w", delete=False) as signature_file:
        signature_file.write(request.signature)
        signature_path = signature_file.name

    try:
        verified = gpg.verify_data(signature_path, payload.encode("utf-8"))
    finally:
        Path(signature_path).unlink(missing_ok=True)

    return VerifyResponse(
        valid=bool(verified),
        fingerprint=getattr(verified, "fingerprint", None) or None,
        status=getattr(verified, "status", "") or ("valid" if verified else "invalid"),
    )


@app.get("/public-key", dependencies=[Depends(require_internal_token)])
def public_key() -> dict[str, str | None]:
    gpg = get_gpg()
    fingerprint = ensure_key()
    exported = gpg.export_keys(fingerprint)
    if not exported:
        raise HTTPException(status_code=404, detail="Public key not found")
    return {"fingerprint": fingerprint, "publicKey": exported}
