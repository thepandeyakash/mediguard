def test_health_returns_service_status(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "mediguard-backend"}


def test_health_works_without_ocr_configuration(unconfigured_client):
    response = unconfigured_client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health_does_not_expose_configuration(unconfigured_client):
    body = unconfigured_client.get("/health").text.lower()

    assert "key" not in body
    assert "gemini" not in body
    assert "ocr_space" not in body
