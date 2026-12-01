import json
from hashlib import sha256

PAYLOAD = json.dumps(
    {
        "certificateId": "ABCDEFGHJKLMNPQR",
        "course": "Puericultura",
        "studentName": "Ana López",
        "version": "certificate-v2",
    },
    ensure_ascii=False,
    separators=(",", ":"),
    sort_keys=True,
)


def sign(client, auth_headers, payload=PAYLOAD):
    response = client.post("/sign", json={"payload": payload}, headers=auth_headers)
    assert response.status_code == 200, response.text
    return response.json()


def verify(client, auth_headers, payload, signature):
    response = client.post(
        "/verify-signature",
        json={"payload": payload, "signature": signature},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_health_reports_ok_and_fingerprint(client):
    response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert len(body["fingerprint"]) == 40


def test_sign_returns_detached_signature_over_exact_utf8_bytes(client, auth_headers):
    signed = sign(client, auth_headers)

    assert signed["mode"] == "detached"
    assert signed["payload"] == PAYLOAD
    assert signed["signature"].startswith("-----BEGIN PGP SIGNATURE-----")
    assert signed["payloadHash"] == sha256(PAYLOAD.encode("utf-8")).hexdigest()
    assert signed["payloadBytes"] == len(PAYLOAD.encode("utf-8"))
    assert signed["keyFingerprint"] == client.get("/health").json()["fingerprint"]


def test_signed_payload_verifies(client, auth_headers):
    signed = sign(client, auth_headers)

    result = verify(client, auth_headers, PAYLOAD, signed["signature"])

    assert result["valid"] is True
    assert result["fingerprint"] == signed["keyFingerprint"]


def test_tampered_payload_is_rejected(client, auth_headers):
    signed = sign(client, auth_headers)
    tampered = PAYLOAD.replace("Puericultura", "Primeros auxilios")

    result = verify(client, auth_headers, tampered, signed["signature"])

    assert result["valid"] is False
    assert result["ok"] is False


def test_single_byte_change_is_rejected(client, auth_headers):
    signed = sign(client, auth_headers)

    result = verify(client, auth_headers, PAYLOAD + " ", signed["signature"])

    assert result["valid"] is False


def test_sign_requires_internal_token(client):
    assert client.post("/sign", json={"payload": PAYLOAD}).status_code == 401
    assert (
        client.post("/sign", json={"payload": PAYLOAD}, headers={"x-signing-token": "wrong"}).status_code
        == 401
    )


def test_other_internal_endpoints_require_token(client):
    assert client.post("/verify-signature", json={"payload": PAYLOAD, "signature": "x"}).status_code == 401
    assert client.get("/fingerprint").status_code == 401
    assert client.get("/public-key").status_code == 401


def test_public_key_is_exported_with_token(client, auth_headers):
    response = client.get("/public-key", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["publicKey"].startswith("-----BEGIN PGP PUBLIC KEY BLOCK-----")
