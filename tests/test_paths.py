"""Where the app finds its frontend and icon, and where it keeps its own data."""

from pathlib import Path

import pytest

from youthumber import paths


@pytest.fixture
def frozen(monkeypatch, tmp_path):
    """The packaged app: its files are in `_MEIPASS`, its executable beside them."""
    bundle = tmp_path / "Frameworks"
    executable = tmp_path / "MacOS" / "YouThumber"
    bundle.mkdir()
    executable.parent.mkdir()
    monkeypatch.setattr(paths.sys, "frozen", True, raising=False)
    monkeypatch.setattr(paths.sys, "_MEIPASS", str(bundle), raising=False)
    monkeypatch.setattr(paths.sys, "executable", str(executable))
    return bundle, executable.parent


def test_the_packaged_app_serves_the_frontend_in_its_bundle(frozen) -> None:
    bundle, beside = frozen
    (bundle / "dist").mkdir()
    (beside / "dist").mkdir()
    assert paths.get_project_root() == bundle
    assert paths.get_dist_dir() == bundle / "dist"


def test_a_frontend_beside_the_executable_is_the_second_choice(frozen) -> None:
    _, beside = frozen
    (beside / "dist").mkdir()
    assert paths.get_dist_dir() == (beside / "dist").resolve()


def test_from_source_the_frontend_is_in_the_repository() -> None:
    root = Path(__file__).resolve().parents[1]
    assert paths.get_project_root() == root
    assert paths.get_dist_dir() == root / "dist"


def test_the_icon_comes_from_public_then_dist(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr(paths, "get_project_root", lambda: tmp_path)
    assert paths.get_app_icon_path() is None
    for folder in ("dist", "public"):
        icon = tmp_path / folder / "favicon.png"
        icon.parent.mkdir()
        icon.touch()
        assert paths.get_app_icon_path() == icon


@pytest.mark.parametrize(
    ("platform", "expected"),
    [
        ("darwin", "Library/Application Support/YouThumber"),
        ("linux", ".local/share/youthumber"),
    ],
)
def test_own_data_is_in_the_users_folder_for_the_system(
    monkeypatch, tmp_path, platform, expected
) -> None:
    monkeypatch.setattr(paths.sys, "platform", platform)
    monkeypatch.setattr(paths.Path, "home", lambda: tmp_path)
    monkeypatch.delenv("XDG_DATA_HOME", raising=False)
    path = paths.get_user_data_dir()
    assert path == tmp_path / expected
    assert path.is_dir()


def test_linux_honours_xdg_data_home(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr(paths.sys, "platform", "linux")
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path / "data"))
    assert paths.get_user_data_dir() == tmp_path / "data" / "youthumber"
