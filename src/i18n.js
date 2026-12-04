/* =========================================================
   i18n — 한국어 · English · 日本語 · 简体中文
   · TXT[key] = [en, ja, zh]  (ko = key 자체)
   · OS 언어 자동 감지 → 저장된 설정이 있으면 그 값을 우선한다
   ========================================================= */
const LANGS = [
  { k: 'ko', nm: '한국어' },
  { k: 'en', nm: 'English' },
  { k: 'ja', nm: '日本語' },
  { k: 'zh', nm: '简体中文' },
];
const LANG_KEY = 'tps_lang_v1';
const LANG_CODES = ['ko', 'en', 'ja', 'zh'];
let LANG = 'ko';
function langIndex() { const i = LANG_CODES.indexOf(LANG); return i < 0 ? 0 : i; }

/* 문자열 번역 — key(한국어 원문) → 현재 언어. vars로 {x} 치환 */
function t(key, vars) {
  const e = TXT[key];
  let out = key;
  if (e && LANG !== 'ko') {
    const i = langIndex() - 1;
    out = (i >= 0 && i < e.length && e[i] != null) ? e[i] : key;
  }
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return out;
}
/* 4개국어 이름 객체({ko,en,ja,zh}) → 현재 언어 이름 */
function nm4(o) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  return o[LANG] != null ? o[LANG] : (o.ko || '');
}
/* OS 언어 자동 감지: ko* → ko, ja* → ja, zh* → zh, 그 외 → en */
function detectLang() {
  let list = [];
  try {
    if (navigator.languages && navigator.languages.length) list = Array.from(navigator.languages);
    if (navigator.language) list.push(navigator.language);
    if (navigator.userLanguage) list.push(navigator.userLanguage);
  } catch (e) { /* ignore */ }
  for (const raw of list) {
    const s = String(raw || '').toLowerCase();
    if (s.indexOf('ko') === 0) return 'ko';
    if (s.indexOf('ja') === 0) return 'ja';
    if (s.indexOf('zh') === 0) return 'zh';
  }
  return 'en';
}
/* 저장값 → 없으면 OS 감지 */
function initLang() {
  let saved = '';
  try { saved = localStorage.getItem(LANG_KEY) || ''; } catch (e) { saved = ''; }
  if (!saved && S && S.settings && S.settings.lang) saved = S.settings.lang;
  LANG = LANG_CODES.indexOf(saved) >= 0 ? saved : detectLang();
  document.documentElement.lang = LANG;
  applyI18n();
  return LANG;
}
function setLang(k) {
  if (LANG_CODES.indexOf(k) < 0) return false;
  LANG = k;
  document.documentElement.lang = k;
  try { localStorage.setItem(LANG_KEY, k); } catch (e) { /* ignore */ }
  if (S && S.settings) S.settings.lang = k;
  applyI18n();
  return true;
}
/* 정적 DOM(data-i18n) 번역 */
function applyI18n(root) {
  const r = root || document;
  Array.from(r.querySelectorAll('[data-i18n]')).forEach(el => {
    const k = el.getAttribute('data-i18n');
    if (!k) return;
    el.textContent = t(k);
  });
  Array.from(r.querySelectorAll('[data-i18n-title]')).forEach(el => {
    const k = el.getAttribute('data-i18n-title');
    if (k) el.setAttribute('title', t(k));
  });
}
