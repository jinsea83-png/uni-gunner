# 택티컬 댕댕 특공대 — 계정·세이브 서버

게임은 계정 없이도 그대로 플레이됩니다(기기 저장). 앱의 **계정 · 클라우드 세이브** 화면에서
아이디를 만들면 지금까지의 진행이 계정에 올라가고, 다른 기기에서 로그인해 이어서 할 수 있습니다.

- 서버 파일: `app.py`(Flask + SQLite 한 파일), `wsgi.py`, `requirements.txt`, `Dockerfile`, `Procfile`, `render.yaml`
- 데이터: `DATA_DIR/uni-gunner.db` (기본 `./uni-gunner.db`)
- 앱 기본 서버 주소: `https://uni-gunner.onrender.com/api` (빌드 입력 `api_base` 또는 앱 설정의 "서버 주소"로 바꿀 수 있음)

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태 확인 |
| POST | `/api/auth/register` | `{username, password}` → `{token, account}` |
| POST | `/api/auth/login` | `{username, password}` → `{token, account, save}` |
| GET | `/api/auth/me` | 토큰 확인 → `{account, save:{rev,updatedAt,size}}` |
| POST | `/api/auth/logout` | 세션 종료 |
| POST | `/api/auth/password` | `{oldPassword, newPassword}` (다른 기기 세션은 끊김) |
| GET | `/api/save` | `{save:{rev,updatedAt,size,data}}` |
| POST | `/api/save` | `{rev, data}` → 성공 `{rev}` / rev 불일치 **409 conflict** + 서버 세이브 |
| GET | `/api/save/prev` | 직전(덮어쓰기 전) 세이브 |
| POST | `/api/save/restore_prev` | 직전 세이브로 되돌리기 |

인증은 `Authorization: Bearer <token>`. `X-User` 헤더는 기기 식별용(세션 기록)입니다.

- 아이디: 영문 소문자·숫자·밑줄 3~20자 / 비밀번호: 6자 이상
- 비밀번호는 PBKDF2-SHA256(120,000회, 계정별 salt) 해시로만 저장합니다.
- 세이브는 계정당 JSON 한 벌(최대 2MB). 두 기기가 동시에 저장하면 rev가 낮은 쪽이 409를 받고,
  앱이 "서버 세이브 불러오기 / 이 기기 세이브로 덮어쓰기"를 사용자에게 물어봅니다.

## 배포

### Render (가장 빠름)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/jinsea83-png/uni-gunner)

위 버튼(또는 https://render.com/deploy?repo=https://github.com/jinsea83-png/uni-gunner)을 열고 Render 계정으로 이 저장소를 고르면 `render.yaml` 로 서비스가 만들어집니다. 배포가 끝나면 `https://<서비스>.onrender.com/api/health` 가 `{"ok":true,...}` 를 돌려줍니다.

### Render (Docker 수동)
1. New → Web Service → 이 저장소 연결, Runtime **Docker** 선택.
2. 환경 변수 `DATA_DIR=/data`, Health Check Path `/api/health`.
3. 세이브를 재시작 뒤에도 유지하려면 **Disk** 를 추가해 `/data` 에 붙입니다(유료 플랜).
   무료 플랜은 파일 시스템이 임시라 재배포 때 세이브가 사라집니다.
4. 배포 후 `https://<서비스>.onrender.com/api/health` 가 `{"ok":true,...}` 를 돌려주면 정상.
   무료 플랜은 15분 미사용 시 잠들어 첫 요청이 30초쯤 걸릴 수 있습니다(앱은 실패 시 오프라인으로 계속).

`render.yaml` 을 쓰면 Blueprint 로 한 번에 만들 수 있습니다.

### Docker / 직접 실행
```bash
docker build -t uni-gunner .
docker run -p 8000:8000 -v uni-gunner-data:/data uni-gunner

# 또는
pip install -r requirements.txt
DATA_DIR=. python3 app.py
```

### Heroku / Railway
`Procfile`(`web: gunicorn wsgi:app ...`)을 그대로 인식합니다. `DATA_DIR` 은 볼륨 경로로 지정하세요.

## 앱 빌드와 서버 주소
GitHub Actions(`android-apk`)가 `scripts/ci_android.sh` 로 APK를 만듭니다.
워크플로를 수동 실행할 때 `api_base` 입력에 서버 주소를 넣으면 그 주소가 `www/config.js` 에 박힙니다.
비워 두면 기본값 `https://uni-gunner.onrender.com/api` 입니다.

앱 안에서도 **계정 · 클라우드 세이브 → 서버 주소(고급)** 에서 바꿀 수 있습니다(기기에 저장).
