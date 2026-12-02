import pytest
from unittest.mock import Mock, patch
from rest_framework.test import APIClient

from apps.autenticacion.models import User


@pytest.mark.django_db
def test_admin_manages_another_account_without_losing_access():
    password = "ClaveSegura123!"
    admin = User.objects.create_user("admin", password=password, role="ADMIN", is_email_verified=True)
    other = User.objects.create_user("operador", password=password, is_email_verified=True)
    client = APIClient()

    def login(user):
        return APIClient().post("/api/v1/auth/token/", {"username": user.username, "password": password})

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login(admin).data['access']}")
    own_url = f"/api/v1/auth/users/{admin.pk}/"
    assert client.post(own_url + "toggle_active/").status_code == 400
    assert client.patch(own_url, {"is_active": False}, format="json").status_code == 400
    assert client.patch(own_url, {"role": "VIEWER"}, format="json").status_code == 400

    other_url = f"/api/v1/auth/users/{other.pk}/"
    for active in (False, False, True):
        response = client.patch(other_url, {"is_active": active}, format="json")
        assert response.status_code == 200
        assert response.data["is_active"] is active
        assert login(other).status_code == (200 if active else 401)
        assert client.get("/api/v1/auth/me/").data["id"] == admin.pk
    assert login(admin).status_code == 200


@pytest.mark.django_db
def test_google_admin_can_resume_access_after_reactivation(settings):
    settings.GOOGLE_CLIENT_ID = "siaac-test"
    user = User.objects.create_user("admin-google", email="admin@siaac.test", role="ADMIN", is_active=False)
    verified = Mock(ok=True)
    verified.json.return_value = {"email": user.email, "aud": "siaac-test", "email_verified": "true"}
    client = APIClient()
    with patch("apps.autenticacion.views.requests.get", return_value=verified):
        denied = client.post("/api/v1/auth/google/", {"credential": "test"})
        assert denied.status_code == 403
        assert "access" not in denied.data
        user.is_active = True
        user.save(update_fields=["is_active"])
        login = client.post("/api/v1/auth/google/", {"credential": "test"})
    assert login.status_code == 200
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
    profile = client.get("/api/v1/auth/me/")
    assert profile.status_code == 200
    assert profile.data["id"] == user.pk
    assert profile.data["role"] == "ADMIN"
