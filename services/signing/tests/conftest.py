import os
import shutil
import tempfile

import pytest

TEST_TOKEN = "test-internal-token"


@pytest.fixture(scope="session")
def client():
    if shutil.which("gpg") is None:
        pytest.skip("GnuPG (gpg) is not installed")

    # Short path: gpg-agent sockets live inside GNUPGHOME and have a path length limit.
    gnupg_home = tempfile.mkdtemp(prefix="pgpg-")
    previous = {key: os.environ.get(key) for key in _ENV}
    os.environ.update(
        {
            "GNUPGHOME": gnupg_home,
            "SIGNING_SERVICE_TOKEN": TEST_TOKEN,
            "PASITOS_GPG_NAME": "Pasitos Test Key",
            "PASITOS_GPG_EMAIL": "test@pasitos.local",
            "PASITOS_GPG_PASSPHRASE": "test-passphrase",
        }
    )
    os.environ.pop("PASITOS_GPG_FINGERPRINT", None)

    from fastapi.testclient import TestClient

    from app.main import app

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        shutil.rmtree(gnupg_home, ignore_errors=True)


_ENV = (
    "GNUPGHOME",
    "SIGNING_SERVICE_TOKEN",
    "PASITOS_GPG_NAME",
    "PASITOS_GPG_EMAIL",
    "PASITOS_GPG_PASSPHRASE",
    "PASITOS_GPG_FINGERPRINT",
)


@pytest.fixture
def auth_headers():
    return {"x-signing-token": TEST_TOKEN}
