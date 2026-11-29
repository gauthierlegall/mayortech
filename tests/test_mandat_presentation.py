import re

from fastapi.testclient import TestClient

from travaux.api import create_app
from travaux.config import Settings


def test_mandat_home_presents_features_and_serves_local_images(tmp_path):
    origin = "https://mandat-ia.com"
    settings = Settings(
        mode="public_demo",
        tenant_id="public-demo-mandat-ia",
        db_path=tmp_path / "mandat.sqlite",
        public_origin=origin,
        allowed_hosts=("mandat-ia.com",),
    )
    with TestClient(create_app(settings), base_url=origin) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert 'id="fonctionnalites"' in page.text
        assert 'href="/connexion.html"' in page.text
        assert 'href="/demo.html#/"' in page.text
        assert "set-cookie" not in page.headers
        assert page.content == client.get("/fonctionnalites").content
        assert page.content == client.get("/fonctionnalites.html").content
        assert page.content != client.get("/connexion.html").content
        images = re.findall(r'<img src="([^"]+\.webp)"', page.text)
        assert len(images) == 2
        for path in images:
            assert path.startswith("/web/product/assets/")
            assert client.get(path).headers["content-type"].startswith("image/webp")


def test_standard_workspace_root_is_still_the_login_route(tmp_path):
    settings = Settings(mode="demo", db_path=tmp_path / "local.sqlite")
    with TestClient(create_app(settings)) as client:
        assert client.get("/").content == client.get("/connexion.html").content
        assert client.get("/fonctionnalites").status_code == 404
