"""The engine answers its own page, not other websites.

A website can send requests to 127.0.0.1 from the visitor's browser. With DNS rebinding it
can also give its own name the address 127.0.0.1, and then it reads the answers too.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from youthumber import server


@pytest.fixture
def client(monkeypatch, tmp_path) -> TestClient:
    monkeypatch.setattr(server, "show_presets_path", lambda: tmp_path / "p.json")
    return TestClient(server.create_app(), base_url="http://127.0.0.1:8731")


PRESET = {"preset": {"id": "x", "name": "Show"}}


@pytest.mark.parametrize(
    "host", ["evil.example:8731", "127.0.0.1.evil.example", "", "["]
)
def test_another_name_for_this_computer_is_refused(client, host) -> None:
    assert client.get("/show-presets", headers={"Host": host}).status_code == 403
    same = {"Host": host, "Origin": f"http://{host}"}
    assert client.post("/show-presets", json=PRESET, headers=same).status_code == 403


@pytest.mark.parametrize(
    "host", ["127.0.0.1:8731", "localhost:5055", "[::1]:8731", "192.168.1.5:8731"]
)
def test_an_address_or_localhost_is_answered(client, host) -> None:
    # --host 0.0.0.0 is used by address; rebinding needs a name.
    assert client.get("/health", headers={"Host": host}).status_code == 200


def test_a_name_given_with_host_is_answered() -> None:
    app = server.create_app(host="studio.local")
    client = TestClient(app, base_url="http://studio.local:8731")
    assert client.get("/health").status_code == 200


@pytest.mark.parametrize(
    "origin", ["https://evil.example", "null", "http://192.168.1.9:8731"]
)
def test_another_site_cannot_start_the_model_download(
    client, monkeypatch, origin
) -> None:
    started = []
    monkeypatch.setattr(server.MODEL, "start", lambda: started.append(1))
    answer = client.post("/matting-model/download", headers={"Origin": origin})
    assert answer.status_code == 403
    assert started == []


@pytest.mark.parametrize(
    ("host", "origin"),
    [
        ("127.0.0.1:8731", "http://127.0.0.1:8731"),  # the desktop window
        ("127.0.0.1:5055", "http://localhost:5173"),  # the dev server's page
        ("192.168.1.5:8731", "http://192.168.1.5:8731"),  # --host 0.0.0.0
        ("127.0.0.1:8731", None),  # a script, not a browser
    ],
)
def test_our_own_page_can_write(client, host, origin) -> None:
    headers = {"Host": host} | ({"Origin": origin} if origin else {})
    assert client.post("/show-presets", json=PRESET, headers=headers).status_code == 200


@pytest.fixture
def app_window(monkeypatch, tmp_path) -> TestClient:
    monkeypatch.setattr(server, "show_presets_path", lambda: tmp_path / "p.json")
    app = server.create_app(desktop=True)
    return TestClient(app, base_url="http://127.0.0.1:8731")


@pytest.mark.parametrize("origin", ["http://localhost:3000", "http://localhost:5173"])
def test_the_app_refuses_pages_of_other_local_servers(app_window, origin) -> None:
    # Such as a container's web page. Only the app's own page has business there.
    headers = {"Origin": origin}
    answer = app_window.post("/show-presets", json=PRESET, headers=headers)
    assert answer.status_code == 403
    answer = app_window.get("/show-presets", headers=headers)
    assert "access-control-allow-origin" not in answer.headers


def test_the_app_answers_its_own_page(app_window) -> None:
    headers = {"Origin": "http://127.0.0.1:8731"}
    answer = app_window.post("/show-presets", json=PRESET, headers=headers)
    assert answer.status_code == 200


def test_without_the_window_only_the_dev_server_is_let_in_besides(client) -> None:
    headers = {"Origin": "http://localhost:3000"}
    assert client.post("/show-presets", json=PRESET, headers=headers).status_code == 403


def test_the_web_version_sends_the_same_policy() -> None:
    config = json.loads(Path("vercel.json").read_text())
    sent = {h["key"]: h["value"] for r in config["headers"] for h in r["headers"]}
    page = TestClient(server.create_app(), base_url="http://127.0.0.1").get("/health")
    for name, value in sent.items():
        assert page.headers[name] == value
    assert "Content-Security-Policy" in sent


def test_page_policy_is_the_one_the_browser_tests_use():
    from youthumber.csp import CSP

    def policy(desktop):
        client = TestClient(
            server.create_app(None, desktop), base_url="http://127.0.0.1"
        )
        return client.get("/health").headers["content-security-policy"]

    assert policy(False) == " ".join(CSP.split())
    # pywebview's bridge needs eval in the app's window, and nothing else is let in there.
    assert policy(True).replace(" 'unsafe-eval'", "") == policy(False)
    assert "'unsafe-eval'" in policy(True)
