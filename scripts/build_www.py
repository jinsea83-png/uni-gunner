#!/usr/bin/env python3
"""Capacitor webDir(www) 생성 — index.html·assets 를 복사하고 서버 주소(config.js)를 주입한다.

사용:
    python3 scripts/build_www.py --api https://uni-gunner.onrender.com/api
    API_BASE=https://my-server.example/api python3 scripts/build_www.py
    python3 scripts/build_www.py                 # 기본값
"""
import argparse
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WWW = os.path.join(ROOT, "www")
DEFAULT_API = "https://uni-gunner.onrender.com/api"


def write_config(path, api):
    body = (
        "/* 빌드 시 생성 — 택티컬 땅땅 특공대 독립 서버 API 주소 */\n"
        "window.UNI_GUNNER_API = %s;\n" % __import__("json").dumps(api, ensure_ascii=False)
    )
    with open(path, "w", encoding="utf-8") as f:
        f.write(body)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default=os.environ.get("API_BASE") or DEFAULT_API,
                    help="독립 서버 API 주소 (…/api)")
    a = ap.parse_args()
    api = (a.api or DEFAULT_API).strip().rstrip("/")

    if os.path.isdir(WWW):
        shutil.rmtree(WWW)
    os.makedirs(WWW)

    idx = os.path.join(ROOT, "index.html")
    if not os.path.exists(idx):
        print("!! index.html 이 없습니다:", idx)
        return 2
    shutil.copy2(idx, os.path.join(WWW, "index.html"))

    src_assets = os.path.join(ROOT, "assets")
    if os.path.isdir(src_assets):
        shutil.copytree(src_assets, os.path.join(WWW, "assets"),
                        ignore=shutil.ignore_patterns("raw", "app-icon*"))

    write_config(os.path.join(WWW, "config.js"), api)
    # 브라우저에서 저장소 루트를 그대로 열어 시험할 때도 같은 주소를 쓰게 한다
    write_config(os.path.join(ROOT, "config.js"), api)

    total = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(WWW) for f in fs)
    print("www 생성 완료:", WWW)
    print("  API:", api)
    print("  용량: %.1f MB" % (total / 1024 / 1024))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
