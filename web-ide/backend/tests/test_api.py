from __future__ import annotations


def test_health_reports_assembler_and_dos(client) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["version"] == "1.0.0"
    assert set(body["assembler"]) >= {
        "detected",
        "executable",
        "output_dir",
        "output_dir_ready",
        "version",
    }
    assert "files" in body["workspace"]
    assert body["limits"]["max_source_bytes"] > 0
    assert body["security"]["arbitrary_paths_accepted"] is False
    assert body["emulator"]["engine"] == "v86"


def test_workspace_endpoints_allowlist_paths(client) -> None:
    listing = client.get("/api/workspace")
    assert listing.status_code == 200
    ids = {item["id"] for item in listing.json()["files"]}
    assert "ascii_tank_game.asm" in ids

    game = client.get("/api/workspace/files/ascii_tank_game.asm")
    assert game.status_code == 200
    payload = game.json()
    assert payload["editable"] is True
    assert "#make_COM#" in payload["content"]
    revision = payload["revision"]

    saved = client.put(
        "/api/workspace/files/ascii_tank_game.asm",
        json={"content": payload["content"] + "\n; saved by test\n"},
    )
    assert saved.status_code == 200
    assert saved.json()["revision"] != revision

    reset = client.post("/api/workspace/files/ascii_tank_game.asm/reset")
    assert reset.status_code == 200
    assert reset.json()["revision"] == revision

    read_only = client.put(
        "/api/workspace/files/README.md", json={"content": "# no\n"}
    )
    assert read_only.status_code == 403
    assert read_only.json()["detail"]["code"] == "read_only"

    missing = client.get("/api/workspace/files/nope.asm")
    assert missing.status_code == 404

    traversal = client.get("/api/workspace/files/..%2FREADME.md")
    assert traversal.status_code == 404


def test_compile_without_make_com_does_not_run_assembler(client) -> None:
    response = client.post(
        "/api/compile",
        json={"source": "ORG 100h\nMOV AX, 4C00h\n", "source_name": "ascii_tank_game.asm"},
    )
    assert response.status_code == 200
    job = response.json()
    assert job["status"] == "error"
    assert job["runnable"] is False
    assert job["com_size"] is None
    assert "#make_COM#" in job["hint"]
    assert "was not started" in job["output"]

    program = client.get(f"/api/jobs/{job['id']}/program.com")
    assert program.status_code == 409
    assert program.json()["detail"]["code"] == "job_not_runnable"

    image = client.get(f"/api/jobs/{job['id']}/dos-image")
    assert image.status_code == 409

    missing_job = client.get("/api/jobs/doesnotexist")
    assert missing_job.status_code == 404
    assert missing_job.json()["detail"]["code"] == "job_not_found"


def test_api_root_and_logs(client) -> None:
    root = client.get("/api")
    assert root.status_code == 200
    assert "EMU8086" in root.json()["assembler"]

    logs = client.get("/api/logs?lines=10")
    assert logs.status_code == 200
    assert isinstance(logs.json()["lines"], list)
