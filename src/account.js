/* =========================================================
   part 1b : 계정 · 클라우드 세이브 (uni-gunner 독립 서버)
   · 로그인 전에는 지금까지처럼 기기(localStorage) 세이브로 플레이합니다.
   · 로그인/가입하면 이 기기의 진행을 계정에 올리고, 이후 자동으로 동기화합니다.
   · 서버가 꺼져 있거나 인터넷이 없으면 안내만 하고 로컬로 계속 플레이합니다.
   ========================================================= */
const ACCT_KEY = 'cmbg_acct_v1';
const DEVICE_LS = 'cmbg_device_v1';
const API_LS = 'cmbg_api_base';
const FLASH_LS = 'cmbg_flash';
const DEFAULT_API = 'https://uni-gunner.onrender.com/api';

const Account = {
  token: '', username: '', rev: 0,
  online: null,            // null=아직 모름, true/false
  conflict: null,          // rev 충돌 시 서버 세이브 {rev, updatedAt, data}
  syncing: false, dirty: false, lastPushAt: 0, lastPushOk: 0,
  _timer: null, _booted: false, _offlineWarned: false, adopting: false, _log: [],
  note(what) {
    try {
      this._log.push(what);
      if (this._log.length > 30) this._log.shift();
    } catch (e) { /* ignore */ }
  },

  /* ---------- 설정 / 저장소 ---------- */
  base() {
    let v = '';
    try { v = localStorage.getItem(API_LS) || ''; } catch (e) { v = ''; }
    if (!v && typeof window !== 'undefined' && window.UNI_GUNNER_API) v = window.UNI_GUNNER_API;
    v = String(v || DEFAULT_API).trim();
    return v.replace(/\/+$/, '');
  },
  setBase(v) {
    const nv = String(v || '').trim().replace(/\/+$/, '');
    try {
      if (nv) localStorage.setItem(API_LS, nv);
      else localStorage.removeItem(API_LS);
    } catch (e) { /* private mode */ }
  },
  device() {
    let d = '';
    try { d = localStorage.getItem(DEVICE_LS) || ''; } catch (e) { d = ''; }
    if (!d) {
      d = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      try { localStorage.setItem(DEVICE_LS, d); } catch (e) { /* ignore */ }
    }
    return d;
  },
  restore() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(ACCT_KEY) || 'null'); } catch (e) { o = null; }
    if (o && typeof o === 'object') {
      this.token = String(o.token || '');
      this.username = String(o.username || '');
      this.rev = parseInt(o.rev, 10) || 0;
    }
    this.device();
  },
  persist() {
    try {
      localStorage.setItem(ACCT_KEY, JSON.stringify({ token: this.token, username: this.username, rev: this.rev }));
    } catch (e) { /* ignore */ }
  },
  clear() {
    this.token = ''; this.username = ''; this.rev = 0; this.conflict = null;
    this.dirty = false;
    try { localStorage.removeItem(ACCT_KEY); } catch (e) { /* ignore */ }
  },
  loggedIn() { return !!this.token; },
  /* 아직 의미 있는 진행이 없는 세이브인가 — 새 기기에서 로그인했을 때 서버 세이브를 그냥 불러오기 위한 판단 */
  isTrivialLocal() {
    try {
      if (!S) return true;
      const g = Number(S.gold || 0);
      const st = Number(S.bestStage || S.stage || 1);
      const kills = Number((S.stats_total && S.stats_total.kills) || 0);
      const pres = Number(S.prestigeCount || 0);
      return st <= 1 && g < 5000 && kills < 40 && pres === 0;
    } catch (e) { return true; }
  },
  localRaw() {
    try { return localStorage.getItem(SAVE_KEY) || ''; } catch (e) { return ''; }
  },

  /* ---------- 통신 ---------- */
  async req(path, opts) {
    opts = opts || {};
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) { /* ignore */ } }, opts.timeout || 12000);
    const headers = { 'Content-Type': 'application/json', 'X-User': this.device(), 'X-App': 'uni-gunner' };
    if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
    const init = {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    };
    if (ctl) init.signal = ctl.signal;
    if (opts.keepalive) init.keepalive = true;
    try {
      const res = await fetch(this.base() + path, init);
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      this.online = true;
      if (this._offlineWarned) { this._offlineWarned = false; }
      return { ok: res.ok, status: res.status, data: data || {} };
    } catch (e) {
      this.online = false;
      return { ok: false, status: 0, data: { ok: false, error: 'network' }, network: true };
    } finally {
      clearTimeout(timer);
    }
  },
  errText(code) {
    const map = {
      bad_username: '아이디는 영문 소문자·숫자 3~20자입니다',
      weak_password: '비밀번호는 6자 이상으로 정해 주세요',
      username_taken: '이미 사용 중인 아이디입니다',
      bad_credentials: '아이디 또는 비밀번호가 맞지 않습니다',
      too_many_requests: '요청이 너무 많습니다 · 잠시 뒤 다시 시도해 주세요',
      unauthorized: '로그인이 만료되었습니다 · 다시 로그인해 주세요',
      too_large: '세이브가 서버 한도(2MB)를 넘었습니다',
      bad_data: '세이브 형식이 올바르지 않습니다',
      no_prev: '되돌릴 이전 세이브가 없습니다',
    };
    return t(map[code] || '서버에 연결할 수 없습니다 · 오프라인으로 계속 플레이합니다');
  },

  /* ---------- 화면 밖 알림(로그인 뒤 새로고침에 대비) ---------- */
  flash(msg) {
    try { sessionStorage.setItem(FLASH_LS, msg); } catch (e) { /* ignore */ }
  },
  takeFlash() {
    let v = '';
    try {
      v = sessionStorage.getItem(FLASH_LS) || '';
      if (v) sessionStorage.removeItem(FLASH_LS);
    } catch (e) { v = ''; }
    return v;
  },

  /* ---------- 세이브 적용 ---------- */
  applyServer(data, msg, reload) {
    if (!data || typeof data !== 'object') return false;
    const raw = JSON.stringify(data);
    try {
      const cur = localStorage.getItem(SAVE_KEY);
      if (cur && cur !== raw) localStorage.setItem(SAVE_KEY + '_backup', cur);
      localStorage.setItem(SAVE_KEY, raw);
    } catch (e) {
      toast(t('이 기기에 세이브를 저장하지 못했습니다 (저장 공간 부족)'));
      return false;
    }
    if (reload) {
      /* 곹 서버 세이브를 받아들이는 중 — pagehide 플러시가 옛 메모리 상태를 덮어쓰지 않도록 막는다 */
      this.adopting = true; this.dirty = false; clearTimeout(this._timer); this._timer = null;
      this.flash(msg || '서버 세이브를 불러왔습니다');
      setTimeout(() => { try { location.reload(); } catch (e) { /* ignore */ } }, 120);
      return true;
    }
    this.conflict = null;
    load();
    this.rev = Math.max(0, parseInt(this.rev, 10) || 0);
    try { UI && UI.syncAll && UI.syncAll(); } catch (e) { /* ignore */ }
    try { Battle && Battle.resetStage && Battle.resetStage(); } catch (e) { /* ignore */ }
    if (msg) toast(msg);
    return true;
  },

  /* ---------- 기동 : 토큰이 있으면 서버 세이브를 먼저 확인 ---------- */
  async boot() {
    this.restore();
    this._booted = true;
    this.adopting = false;
    this.mark();
    const flash = this.takeFlash();
    if (flash) setTimeout(() => { try { toast(flash, 2600); } catch (e) { /* ignore */ } }, 1400);
    if (!this.token) return false;
    const me = await this.req('/auth/me', { timeout: 6000 });
    if (me.status === 401) {
      this.clear(); this.mark();
      setTimeout(() => { try { toast(t('로그인이 만료되었습니다 · 다시 로그인해 주세요'), 2400); } catch (e) { /* ignore */ } }, 1400);
      return false;
    }
    if (me.network) return false;                      // 오프라인 — 로컬 세이브로 계속
    if (me.data && me.data.account) this.username = me.data.account.username || this.username;
    const meta = me.data && me.data.save;
    if (meta && meta.rev) this.rev = meta.rev;
    this.persist();
    if (!meta) {                                        // 서버에 세이브가 아직 없다 → 기기 세이브를 올린다
      save();
      await this.pushNow(true);
      return true;
    }
    const got = await this.req('/save', { timeout: 6000 });
    if (got.network) return false;
    const srv = got.data && got.data.save;
    if (!srv || !srv.data) { save(); await this.pushNow(true); return true; }
    this.rev = srv.rev || this.rev;
    const sSeen = Number(srv.data.lastSeen || 0);
    const lSeen = Number((S && S.lastSeen) || 0);
    if (!this.localRaw() || sSeen > lSeen + 1500) {
      this.applyServer(srv.data, t('서버 세이브를 불러왔습니다'), false);
    } else if (lSeen > sSeen + 1500) {
      await this.pushNow(true);                         // 이 기기가 더 최신
    }
    this.persist(); this.mark();
    return true;
  },

  /* ---------- 자동 동기화 ---------- */
  touch() {
    if (!this.token || this.adopting) return;
    this.dirty = true;
    if (this.conflict) return;              // 덮어쓰기 전에는 더 밀지 않는다 (사용자 선택 대기)
    if (this._timer) return;                // 이미 예약된 전송이 있으면 그대로 둔다
    this.schedule(9000);
  },
  schedule(ms) {
    if (!this.token) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => { this._timer = null; this.pushNow(false); }, Math.max(1000, ms || 9000));
  },
  async pushNow(force, keepalive) {
    if (!this.token || this.syncing || this.adopting) return;
    if (!force && !this.dirty) return;
    if (!force && this.conflict) return;
    const now = Date.now();
    if (!force && this.lastPushAt && now - this.lastPushAt < 8000) { this.schedule(8000 - (now - this.lastPushAt)); return; }
    this.syncing = true;
    this._timer = null;
    this.lastPushAt = now;
    let payload = null;
    try { payload = JSON.parse(JSON.stringify(S)); } catch (e) { payload = null; }
    if (!payload) { this.syncing = false; return; }
    const r = await this.req('/save', { method: 'POST', body: { rev: this.rev, data: payload }, timeout: 15000, keepalive: !!keepalive });
    this.syncing = false;
    this.note('push rev=' + this.rev + ' → ' + (r.status || 'net'));
    if (r.network) {
      this.dirty = true;
      if (this._offlineWarned !== true) { this._offlineWarned = true; try { toast(t('동기화 실패 · 서버에 연결할 수 없습니다'), 2200); } catch (e) { /* ignore */ } }
      this.mark();
      return;
    }
    if (r.status === 401) {
      this.clear(); this.mark();
      try { toast(t('로그인이 만료되었습니다 · 다시 로그인해 주세요'), 2400); } catch (e) { /* ignore */ }
      return;
    }
    if (r.status === 409) {
      const srv = r.data && r.data.save;
      this.conflict = srv && srv.data ? { rev: srv.rev, data: srv.data, updatedAt: srv.updatedAt, reason: 'sync' } : null;
      this.dirty = true;
      if (srv && srv.rev) this.rev = srv.rev;
      try { toast(t('다른 기기에서 더 최근 저장이 있습니다'), 2600); } catch (e) { /* ignore */ }
      this.mark();
      return;
    }
    if (r.ok) {
      this.rev = parseInt(r.data && r.data.rev, 10) || this.rev;
      this.dirty = false; this.conflict = null; this.lastPushOk = Date.now();
      this.persist(); this.mark();
    }
  },

  /* ---------- 로그인 / 가입 / 로그아웃 ---------- */
  formUser() {
    const el = $('#acctUser');
    return el ? String(el.value || '').trim().toLowerCase() : '';
  },
  formPass() {
    const el = $('#acctPass');
    return el ? String(el.value || '') : '';
  },
  async doAuth(kind) {
    const u = this.formUser(), p = this.formPass();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) { toast(t('아이디는 영문 소문자·숫자 3~20자입니다')); return; }
    if (p.length < 6) { toast(t('비밀번호는 6자 이상으로 정해 주세요')); return; }
    const btns = $$('#overlay [data-act="acctLogin"], #overlay [data-act="acctRegister"]');
    btns.forEach(b => { b.disabled = true; });
    const r = await this.req('/auth/' + kind, { method: 'POST', body: { username: u, password: p, device: this.device() }, timeout: 20000 });
    if (!r.ok) {
      btns.forEach(b => { b.disabled = false; });
      const code = (r.data && r.data.error) || 'network';
      if (r.network && this._offlineWarned !== true) this._offlineWarned = true;
      toast(this.errText(code), 2600);
      this.render();
      return;
    }
    this.token = String((r.data && r.data.token) || '');
    this.username = String((r.data && r.data.account && r.data.account.username) || u);
    this.rev = 0;
    this.persist();
    await this.afterLogin(kind);
  },
  async afterLogin(kind) {
    const me = await this.req('/auth/me', { timeout: 15000 });
    const meta = me.data && me.data.save;
    const localRaw = this.localRaw();
    if (meta && meta.rev) {
      this.rev = meta.rev;
      const got = await this.req('/save', { timeout: 15000 });
      const srv = got.data && got.data.save;
      if (srv && srv.data) {
        // 새 기기(진행이 거의 없는 세이브)라면 서버 진행을 그대로 불러온다
        if (!localRaw || this.isTrivialLocal()) {
          this.applyServer(srv.data, t('서버 세이브를 불러왔습니다'), true);
          return;
        }
        // 양쪽 다 의미 있는 진행 → 덮어쓰지 않고 사용자에게 고르게 한다
        this.conflict = { rev: srv.rev || this.rev, data: srv.data, updatedAt: srv.updatedAt, reason: 'login' };
        this.persist(); this.mark(); this.render();
        toast(t('서버에 저장된 진행이 있습니다. 어느 쪽을 남길지 골라 주세요.'), 3000);
        return;
      }
    }
    // 서버에 세이브가 없으면 이 기기의 진행을 그대로 계정에 올린다
    if (localRaw) {
      await this.pushNow(true);
      this.flash(kind === 'register' ? t('계정을 만들었습니다 · 기기 세이브를 올렸습니다') : t('기기 세이브를 계정에 올렸습니다'));
      setTimeout(() => { try { location.reload(); } catch (e) { /* ignore */ } }, 120);
      return;
    }
    save();
    await this.pushNow(true);
    this.persist(); this.mark();
    toast(kind === 'register' ? t('계정을 만들었습니다') : t('로그인했습니다'), 2200);
    this.render();
  },
  async logout() {
    await this.req('/auth/logout', { method: 'POST', timeout: 8000 });
    this.clear(); this.mark();
    toast(t('로그아웃했습니다 · 진행은 이 기기에 남습니다'), 2400);
    closeSheet();
  },
  /* ---------- 수동 동기화 ---------- */
  async manualSync() {
    if (!this.token) return;
    clearTimeout(this._timer);
    this.dirty = true;
    this.lastPushAt = 0;
    await this.pushNow(true);
    if (this.online) toast(t('동기화 완료') + (this.rev ? ' · rev ' + this.rev : ''), 1800);
    this.render();
  },
  async forcePush() {
    if (!this.token) return;
    this.dirty = true; this.lastPushAt = 0;
    if (this.conflict && this.conflict.rev) this.rev = this.conflict.rev;
    await this.pushNow(true);
    if (this.online) { toast(t('이 기기 세이브를 서버로 올렸습니다'), 2200); }
    this.render();
  },
  async loadServerSave() {
    if (!this.token) return;
    const got = await this.req('/save', { timeout: 15000 });
    const srv = got.data && got.data.save;
    if (!srv || !srv.data) { toast(t('서버에 저장된 세이브가 없습니다')); this.render(); return; }
    this.rev = srv.rev || this.rev;
    this.conflict = null;
    this.applyServer(srv.data, t('서버 세이브를 불러왔습니다'), true);
  },
  async ping() {
    const r = await this.req('/health', { timeout: 9000 });
    if (r.ok) toast(t('서버에 연결되었습니다') + ' · ' + this.base(), 2200);
    else toast(this.errText((r.data && r.data.error) || 'network'), 2600);
    this.render();
  },
  saveApiFromForm() {
    const el = $('#acctApi');
    const v = el ? String(el.value || '').trim() : '';
    if (v && !/^https?:\/\/[^\s]+$/i.test(v)) { toast(t('서버 주소는 https:// 로 시작해야 합니다')); return; }
    this.setBase(v);
    toast(t('서버 주소를 저장했습니다') + ' · ' + this.base(), 2400);
    this.render();
  },

  /* ---------- HUD 표시 ---------- */
  mark() {
    const b = $('#btnAccount');
    if (!b) return;
    b.classList.toggle('acct-on', this.loggedIn() && this.online !== false && !this.conflict);
    b.classList.toggle('acct-off', !this.loggedIn() || this.online === false || !!this.conflict);
    const st = b.querySelector('.st');
    if (st) {
      st.title = this.loggedIn()
        ? (this.online === false ? t('오프라인') : (this.conflict ? t('동기화 필요') : t('동기화됨')))
        : t('게스트 (이 기기에만 저장)');
    }
  },
  statusLine() {
    if (!this.loggedIn()) return t('게스트 (이 기기에만 저장)');
    if (this.conflict) return t('다른 기기에서 더 최근 저장이 있습니다');
    if (this.online === false) return t('오프라인 · 기기에 저장 중');
    if (this.syncing) return t('동기화 중...');
    if (!this.lastPushOk) return t('로그인 상태');
    const d = new Date(this.lastPushOk);
    const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
    return t('마지막 동기화') + ' ' + hh + ':' + mm + (this.rev ? ' · rev ' + this.rev : '');
  },

  summary(o) {
    if (!o) return '—';
    const st = Number(o.bestStage || o.stage || 1);
    const g = Number(o.gold || 0);
    const gtxt = (typeof fmtInt === 'function') ? fmtInt(g) : String(Math.round(g));
    return 'STAGE ' + st + ' · ' + gtxt + 'G';
  },
  /* ---------- 화면 ---------- */
  render() {
    if (!this._booted) this.restore();
    const row = (ic, tt, ss, right) => `<div class="item"><div class="ic">${ic}</div><div class="grow"><div class="tt">${tt}</div><div class="ss">${ss}</div></div>${right ? `<div class="rt">${right}</div>` : ''}</div>`;
    const logged = this.loggedIn();
    const head = `<div class="shead"><h3>${t('계정')}</h3><span class="sub">${t('클라우드 세이브')}</span><button class="x" data-act="close">✕</button></div>`;
    const status = row('☁️', t('서버 연결'), this.statusLine(), `<button class="mini" data-act="acctPing">${t('확인')}</button>`);

    let body;
    if (!logged) {
      body = `
        ${status}
        <div class="acct_note">${t('게스트로 플레이한 기록은 로그인하면 그대로 계정에 올라갑니다. 계정을 만들면 다른 기기에서도 같은 진행을 이어서 할 수 있습니다.')}</div>
        <div class="sectiontitle">${t('로그인 · 회원가입')}</div>
        <input class="acct_in" id="acctUser" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${t('아이디 (영문 소문자·숫자 3~20자)')}">
        <input class="acct_in" id="acctPass" type="password" autocomplete="current-password" placeholder="${t('비밀번호 (6자 이상)')}">
        <div class="row" style="gap:6px;margin-top:6px">
          <button class="btn primary grow" data-act="acctLogin">${t('로그인')}</button>
          <button class="btn ghost grow" data-act="acctRegister">${t('회원가입')}</button>
        </div>
        <button class="btn ghost wide" style="margin-top:6px" data-act="acctGuest">${t('게스트로 계속하기')}</button>`;
    } else {
      body = `
        ${status}
        ${row('👤', t('로그인 상태'), '@' + this.username, `<button class="mini" data-act="acctSync">${t('지금 동기화')}</button>`)}
        ${this.conflict ? `<div class="acct_note warn">${this.conflict.reason === 'login'
            ? t('서버에 저장된 진행이 있습니다. 어느 쪽을 남길지 골라 주세요.')
            : t('다른 기기에서 더 최근 저장이 있습니다. 어느 쪽을 남길지 골라 주세요.')}
          <div class="tiny" style="margin-top:5px"><b>${t('서버')}</b> ${this.summary(this.conflict.data)}<br><b>${t('이 기기')}</b> ${this.summary(S)}</div>
          <div class="row" style="gap:6px;margin-top:6px">
            <button class="btn ghost grow" data-act="acctPull">${t('서버 세이브 불러오기')}</button>
            <button class="btn primary grow" data-act="acctForce">${t('이 기기 세이브로 덮어쓰기')}</button>
          </div></div>` : ''}
        ${row('💾', t('이 기기 세이브를 서버로 올리기'), t('지금 이 기기의 진행으로 서버 세이브를 바꿉니다'), `<button class="mini" data-act="acctForce">${t('올리기')}</button>`)}
        ${row('⬇️', t('서버 세이브 불러오기'), t('서버에 저장된 진행으로 이 기기를 맞춥니다'), `<button class="mini" data-act="acctPull">${t('불러오기')}</button>`)}
        <button class="btn ghost wide" style="margin-top:6px" data-act="acctLogout">${t('로그아웃')}</button>`;
    }
    const api = `
        <div class="sectiontitle">${t('서버 주소 (고급)')}</div>
        <input class="acct_in" id="acctApi" autocapitalize="off" autocorrect="off" spellcheck="false" value="${this.base()}">
        <button class="btn ghost wide" data-act="acctSaveApi">${t('서버 주소 저장')}</button>
        <div class="tiny">${t('기본 서버 주소는 uni-gunner.onrender.com 입니다. 직접 띄운 서버를 쓰면 그 주소(…/api)를 넣으세요.')}</div>`;
    openSheet(`
      <div class="sheet acctsheet" style="max-width:370px">
        ${head}
        <div class="sbody scrollpane">${body}${api}</div>
      </div>`);
  },
  sheet() { this.render(); },

  actions: {
    acctOpen: () => { Account.sheet(); },
    acctLogin: () => { Account.doAuth('login'); },
    acctRegister: () => { Account.doAuth('register'); },
    acctGuest: () => { closeSheet(); toast(t('게스트로 계속합니다 · 진행은 이 기기에 저장됩니다'), 2200); },
    acctLogout: () => { Account.logout(); },
    acctSync: () => { Account.manualSync(); },
    acctForce: () => { Account.forcePush(); },
    acctPull: () => { Account.loadServerSave(); },
    acctPing: () => { Account.ping(); },
    acctSaveApi: () => { Account.saveApiFromForm(); },
  },
};

/* 백그라운드로 들어갈 때 마지막 진행을 밀어 넣는다 */
try {
  document.addEventListener('visibilitychange', () => { if (document.hidden) Account.pushNow(true, true); });
  window.addEventListener('pagehide', () => { Account.pushNow(true, true); });
} catch (e) { /* ignore */ }
