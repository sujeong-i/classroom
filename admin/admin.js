/* =========================================================
 * CLASS ARCHIVE — 출결 관리 (/admin)
 *  - 사이트에 링크 없음. 주소를 직접 입력해서 들어온다.
 *  - 기록은 이 브라우저 localStorage 에만, 관리자 비밀번호로 암호화해서 저장한다.
 *    (PBKDF2-SHA256 25만 회 → AES-GCM 256). 파일 · 깃허브에는 올라가지 않는다.
 *  - 비밀번호를 잊으면 기록은 복구할 수 없다 (백업 파일도 같은 비밀번호로 잠긴다).
 * ========================================================= */
$(function () {
  'use strict';

  var STORE = 'ca2_attendance';
  var STATUS = [
    { k: '출석', c: '#1F9D55' }, { k: '지각', c: '#E0A800' }, { k: '조퇴', c: '#E0701B' },
    { k: '외출', c: '#8B5CF6' }, { k: '결석', c: '#D63333' }, { k: '공결', c: '#3B5BFF' }
  ];
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var IDLE_MS = 30 * 60 * 1000;

  var db = null, saveTimer = null, idleTimer = null;

  /* ---------- 공통 ---------- */
  function esc(s) { return $('<div>').text(s == null ? '' : s).html(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function today() { return ymd(new Date()); }
  function uid(pfx) { return pfx + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var toastT;
  function toast(m) { var $t = $('#toast').text(m).addClass('is-show'); clearTimeout(toastT); toastT = setTimeout(function () { $t.removeClass('is-show'); }, 2200); }

  /* ---------- 암호화 ----------
   * 출결 데이터는 무작위 데이터 키(DEK)로 잠그고, 그 DEK 를
   *   ① 관리자 비밀번호  ② 복구 코드
   * 두 가지로 각각 따로 잠가 둔다. 비밀번호를 잊어도 복구 코드로 DEK 를 꺼내 새 비밀번호를 정할 수 있다.
   */
  var te = new TextEncoder(), td = new TextDecoder();
  var dekRaw = null, box = null;           // box = 저장된 묶음 (pw / rc 로 잠긴 DEK + 암호화된 데이터)
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function derive(secret, saltBytes) {
    return crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: saltBytes, iterations: 250000, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function aesKey(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function wrap(raw, secret) {
    var s = rnd(16), iv = rnd(12);
    return derive(secret, s).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, raw); })
      .then(function (ct) { return { salt: b64(s), iv: b64(iv), ct: b64(ct) }; });
  }
  function unwrap(w, secret) {
    return derive(secret, unb64(w.salt)).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, k, unb64(w.ct)); })
      .then(function (raw) { return new Uint8Array(raw); });
  }
  function sealData(obj, raw) {
    var iv = rnd(12);
    return aesKey(raw).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, te.encode(JSON.stringify(obj))); })
      .then(function (ct) { return { iv: b64(iv), ct: b64(ct) }; });
  }
  function openData(b, raw) {
    return aesKey(raw).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(b.iv) }, k, unb64(b.ct)); })
      .then(function (pt) { return JSON.parse(td.decode(pt)); });
  }
  // 예전 형식(v1: 비밀번호로 바로 잠근 데이터) 열기
  function openLegacy(b, pw) {
    return derive(pw, unb64(b.salt)).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(b.iv) }, k, unb64(b.ct)); })
      .then(function (pt) { return JSON.parse(td.decode(pt)); });
  }
  // 묶음 열기: which = 'pw' | 'rc'  →  { raw, data }
  function openBox(b, secret, which) {
    if (!b) return Promise.reject();
    if (b.v === 1) return which === 'pw' ? openLegacy(b, secret).then(function (d) { return { raw: null, data: d, legacy: true }; }) : Promise.reject();
    var w = which === 'pw' ? b.kpw : b.krc;
    if (!w) return Promise.reject();
    return unwrap(w, secret).then(function (raw) { return openData(b, raw).then(function (d) { return { raw: raw, data: d }; }); });
  }
  function readBox() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function writeBox() { try { localStorage.setItem(STORE, JSON.stringify(box)); return true; } catch (e) { toast('저장 공간이 부족해요. 백업 후 정리해 주세요.'); return false; } }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!dekRaw || !box) return;
      sealData(db, dekRaw).then(function (sd) { box.iv = sd.iv; box.ct = sd.ct; writeBox(); });
    }, 60);
  }

  /* ---------- 복구 코드 ---------- */
  var RC_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 헷갈리는 0 O 1 I 제외
  function makeCode() { var a = rnd(20), s = ''; for (var i = 0; i < 20; i++) s += RC_ABC.charAt(a[i] % 32); return s; }
  function fmtCode(c) { return c.match(/.{1,5}/g).join('-'); }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  // 새 묶음 만들기 (새 DEK · 새 복구 코드)  →  복구 코드 반환
  function freshBox(pw, data) {
    var raw = rnd(32), code = makeCode();
    return Promise.all([wrap(raw, pw), wrap(raw, code), sealData(data, raw)]).then(function (r) {
      box = { app: 'class-archive-attendance', v: 2, kpw: r[0], krc: r[1], iv: r[2].iv, ct: r[2].ct };
      dekRaw = raw; db = data; writeBox(); return code;
    });
  }
  // 복구 코드 안내 창
  function showCode(code, then) {
    var pretty = fmtCode(code);
    $('#rcCode').text(pretty); $('#rcSaved').prop('checked', false); $('#rcDone').prop('disabled', true);
    $('#rcModal').prop('hidden', false);
    $('#rcCopy').off('click').on('click', function () {
      (navigator.clipboard ? navigator.clipboard.writeText(pretty) : Promise.reject()).then(function () { toast('복구 코드를 복사했어요.'); }, function () { toast('코드를 길게 눌러 직접 복사해 주세요.'); });
    });
    $('#rcFile').off('click').on('click', function () {
      download('출결관리_복구코드.txt', 'CLASS ARCHIVE 출결 관리 복구 코드\r\n\r\n' + pretty + '\r\n\r\n만든 날: ' + today() + '\r\n관리자 비밀번호를 잊었을 때 [비밀번호 찾기]에서 이 코드를 입력하세요.\r\n이 파일은 깃허브 · 공유 폴더에 올리지 마세요.\r\n', 'text/plain;charset=utf-8');
    });
    $('#rcDone').off('click').on('click', function () { $('#rcModal').prop('hidden', true); $('#rcCode').text(''); if (then) then(); });
    setTimeout(function () { $('#rcCopy').trigger('focus'); }, 30);
  }
  $('#rcSaved').on('change', function () { $('#rcDone').prop('disabled', !this.checked); });

  /* ---------- 잠금 화면 ---------- */
  var mode = 'login';   // login | setup | recover
  if (!window.crypto || !crypto.subtle) {
    $('#gateDesc').text('이 브라우저에서는 암호화를 쓸 수 없어요. 최신 Chrome · Edge 로 https 주소에서 열어 주세요.');
    $('#gateForm').hide();
    return;
  }
  function setupGate(m) {
    mode = m || (readBox() ? 'login' : 'setup');
    $('#gateBtn').prop('disabled', false);
    $('#gatePw, #gatePw2, #gateCode').val('');
    $('#gateMsg').text('');
    $('#gateCode').prop('hidden', mode !== 'recover');
    $('#gatePw2').prop('hidden', mode === 'login');
    $('#gateForgot').prop('hidden', mode !== 'login');
    $('#gateBack').prop('hidden', mode !== 'recover');
    $('#gateReset').prop('hidden', mode !== 'recover');
    if (mode === 'setup') {
      $('#gateTitle').text('출결 관리 시작하기');
      $('#gateDesc').text('처음 사용하시네요. 출결 기록을 잠글 관리자 비밀번호를 정해 주세요. (8자 이상)');
      $('#gatePw').attr({ placeholder: '새 비밀번호', autocomplete: 'new-password' });
      $('#gateBtn').text('비밀번호 정하고 시작');
      $('#gateNote').text('다음 화면에서 비밀번호를 잊었을 때 쓰는 복구 코드를 알려 드려요.');
    } else if (mode === 'recover') {
      $('#gateTitle').text('비밀번호 찾기');
      $('#gateDesc').text('비밀번호를 정할 때 받은 복구 코드를 입력하고, 새 비밀번호를 정해 주세요.');
      $('#gatePw').attr({ placeholder: '새 비밀번호 (8자 이상)', autocomplete: 'new-password' });
      $('#gateBtn').text('새 비밀번호로 바꾸기');
      $('#gateNote').text('복구 코드도 없다면 기록을 되살릴 수 없어요.');
    } else {
      $('#gateTitle').text('출결 관리');
      $('#gateDesc').text('관리자 비밀번호를 입력하세요.');
      $('#gatePw').attr({ placeholder: 'Password', autocomplete: 'current-password' });
      $('#gateBtn').text('열기');
      $('#gateNote').text('');
    }
    $('#app').prop('hidden', true); $('#gate').prop('hidden', false);
    setTimeout(function () { (mode === 'recover' ? $('#gateCode') : $('#gatePw')).trigger('focus'); }, 30);
  }
  function emptyDb() {
    var cohorts = $.map((window.SITE_DATA && SITE_DATA.cohorts) || [], function (c) {
      return { id: uid('a'), name: c.name, start: '', end: '', days: [1, 2, 3, 4, 5], tin: '09:00', tout: '18:00' };
    });
    if (!cohorts.length) cohorts = [{ id: uid('a'), name: '1기', start: '', end: '', days: [1, 2, 3, 4, 5], tin: '09:00', tout: '18:00' }];
    return { cohorts: cohorts, students: {}, records: {}, current: cohorts[cohorts.length - 1].id, rule3: true, lastBackup: '' };
  }
  $('#gateForgot').on('click', function () { setupGate('recover'); });
  $('#gateBack').on('click', function () { setupGate('login'); });
  $('#gateForm').on('submit', function (e) {
    e.preventDefault();
    var pw = $('#gatePw').val(), $msg = $('#gateMsg'), $btn = $('#gateBtn').prop('disabled', true);
    function fail(m, $f) { $msg.text(m); $btn.prop('disabled', false); ($f || $('#gatePw')).val('').trigger('focus'); }
    if (mode !== 'login') {
      if (mode === 'recover' && normCode($('#gateCode').val()).length !== 20) { fail('복구 코드 20자리를 입력하세요.', $('#gateCode')); return; }
      if (pw.length < 8) { fail('새 비밀번호는 8자 이상으로 정해 주세요.'); return; }
      if (pw !== $('#gatePw2').val()) { $('#gatePw2').val(''); fail('비밀번호 확인이 맞지 않아요.'); return; }
    }
    $msg.text(mode === 'setup' ? '' : '확인하는 중…');
    if (mode === 'setup') {
      freshBox(pw, emptyDb()).then(function (code) { showCode(code, enter); });
      return;
    }
    if (mode === 'recover') {
      var b = readBox();
      openBox(b, normCode($('#gateCode').val()), 'rc').then(function (r) {
        dekRaw = r.raw; db = r.data; box = b;
        return wrap(dekRaw, pw).then(function (w) { box.kpw = w; writeBox(); });
      }).then(function () { toast('새 비밀번호로 바꿨어요.'); enter(); })
        .catch(function () { fail('복구 코드가 맞지 않아요.', $('#gateCode')); });
      return;
    }
    var cur = readBox();
    openBox(cur, pw, 'pw').then(function (r) {
      if (r.legacy) {
        // 예전 형식 → 복구 코드를 쓸 수 있는 새 형식으로 바꾸고 코드 안내
        return freshBox(pw, r.data).then(function (code) { showCode(code, enter); });
      }
      dekRaw = r.raw; db = r.data; box = cur; enter();
    }).catch(function () { fail('비밀번호가 맞지 않아요.'); });
  });
  $('#gateReset').on('click', function () {
    if (!window.confirm('비밀번호도 복구 코드도 없으면 기록을 되살릴 수 없어요.\n이 브라우저의 출결 기록을 모두 지우고 새로 시작할까요?')) return;
    if (window.prompt('지우려면 "삭제" 라고 입력하세요.') !== '삭제') return;
    localStorage.removeItem(STORE); setupGate(); toast('출결 기록을 지웠어요.');
  });
  function lock(msg) {
    dekRaw = null; db = null; box = null; clearTimeout(idleTimer);
    setupGate('login'); if (msg) toast(msg);
  }
  $('#lockBtn').on('click', function () { lock('잠갔어요.'); });
  function bumpIdle() { clearTimeout(idleTimer); if (dekRaw) idleTimer = setTimeout(function () { lock('30분 동안 사용하지 않아 잠갔어요.'); }, IDLE_MS); }
  $(document).on('click keydown', bumpIdle);

  function enter() {
    $('#gate').prop('hidden', true); $('#app').prop('hidden', false);
    $('#gatePw, #gatePw2, #gateCode').val('');
    $('#ruleConv').prop('checked', db.rule3 !== false);
    $('#dayInput').val(today()); $('#monInput').val(today().slice(0, 7));
    renderCohortSel(); renderAll(); bumpIdle();
  }

  /* ---------- 데이터 도우미 ---------- */
  function cohort() { return $.grep(db.cohorts, function (c) { return c.id === db.current; })[0] || db.cohorts[0]; }
  function students() { var c = cohort(); return c ? (db.students[c.id] = db.students[c.id] || []) : []; }
  function recs(date) { var c = cohort(); db.records[c.id] = db.records[c.id] || {}; return date ? (db.records[c.id][date] = db.records[c.id][date] || {}) : db.records[c.id]; }
  function tIn() { return cohort().tin || '09:00'; }
  function tOut() { return cohort().tout || '18:00'; }
  function tidy(r, id) { var x = r[id]; if (x && !x.s && !x.n && !x.in && !x.out) delete r[id]; }
  function isClassDay(dateStr, c) {
    c = c || cohort(); var d = parse(dateStr);
    if ($.inArray(d.getDay(), c.days || []) < 0) return false;
    if (c.start && dateStr < c.start) return false;
    if (c.end && dateStr > c.end) return false;
    return true;
  }

  /* ---------- 기수 선택 ---------- */
  function renderCohortSel() {
    $('#cohortSel').html($.map(db.cohorts, function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('')).val(cohort().id);
  }
  $('#cohortSel').on('change', function () { db.current = this.value; persist(); renderAll(); });

  /* ---------- 탭 ---------- */
  $('.att__tabs').on('click', '.tab', function () {
    var t = $(this).data('tab');
    $(this).addClass('is-active').attr('aria-selected', true).siblings().removeClass('is-active').attr('aria-selected', false);
    $('.att__panel').each(function () { this.hidden = $(this).data('panel') !== t; });
    renderAll();
  });
  function renderAll() { renderDay(); renderMonth(); renderRoster(); renderBackupInfo(); }

  /* =========================================================
   * 일일 출결
   * ========================================================= */
  function renderDay() {
    var date = $('#dayInput').val() || today(), list = students(), r = recs(date), d = parse(date);
    var cls = isClassDay(date);
    $('#dayInfo').text(DOW[d.getDay()] + '요일' + (cls ? '' : ' · 수업일이 아니에요'));
    $('#dayInfo').toggleClass('is-off', !cls);
    $('#dayRule').text('수업 시간 ' + tIn() + ' ~ ' + tOut() + ' · ' + tIn() + ' 이후 입실은 지각, ' + tOut() + ' 이전 퇴실은 조퇴로 자동 표시돼요. (상태 버튼으로 직접 바꿀 수 있어요)');
    if (!list.length) {
      $('#dayList').html('<li class="att__empty">' + esc(cohort().name) + ' 명단이 비어 있어요. [명단 · 기수] 탭에서 훈련생을 추가하세요.</li>');
      $('#daySum').text(''); return;
    }
    $('#dayList').html($.map(list, function (s, i) {
      var cur = r[s.id] || {};
      return '<li class="att__row" data-id="' + esc(s.id) + '">' +
        '<span class="att__no">' + pad(i + 1) + '</span>' +
        '<span class="att__name">' + esc(s.name) + '</span>' +
        '<div class="att__status" role="group" aria-label="' + esc(s.name) + ' 출결">' +
          $.map(STATUS, function (st) {
            var on = cur.s === st.k;
            return '<button type="button" class="att__st' + (on ? ' is-on' : '') + '" style="--c:' + st.c + '" data-s="' + st.k + '" aria-pressed="' + on + '">' + st.k + '</button>';
          }).join('') +
        '</div>' +
        '<label class="att__time"><span>입실</span><input type="time" class="js-in" value="' + esc(cur.in || '') + '" aria-label="' + esc(s.name) + ' 입실 시간"></label>' +
        '<label class="att__time"><span>퇴실</span><input type="time" class="js-out" value="' + esc(cur.out || '') + '" aria-label="' + esc(s.name) + ' 퇴실 시간"></label>' +
        '<label class="att__note"><span class="sr-only">' + esc(s.name) + ' 사유</span><input type="text" maxlength="80" placeholder="사유 (지각 · 조퇴 · 결석 등)" value="' + esc(cur.n || '') + '"></label>' +
      '</li>';
    }).join(''));
    var cnt = {}; $.each(STATUS, function (_, st) { cnt[st.k] = 0; });
    var none = 0; $.each(list, function (_, s) { if (r[s.id] && r[s.id].s) cnt[r[s.id].s]++; else none++; });
    $('#daySum').html($.map(STATUS, function (st) { return '<span style="--c:' + st.c + '">' + st.k + ' <b>' + cnt[st.k] + '</b></span>'; }).join('') +
      '<span class="is-none">미입력 <b>' + none + '</b></span>');
  }
  $('#dayList').on('click', '.att__st', function () {
    var id = $(this).closest('.att__row').data('id'), s = $(this).data('s'), r = recs($('#dayInput').val());
    r[id] = r[id] || {};
    r[id].s = r[id].s === s ? '' : s;   // 한 번 더 누르면 해제
    tidy(r, id);
    persist(); renderDay();
  });
  $('#dayList').on('change', '.att__note input', function () {
    var id = $(this).closest('.att__row').data('id'), r = recs($('#dayInput').val());
    r[id] = r[id] || {}; r[id].n = $.trim(this.value);
    tidy(r, id);
    persist();
  });
  // 입실 · 퇴실 시간 → 지각 · 조퇴 자동 표시 (비어 있거나 '출석'일 때만)
  $('#dayList').on('change', '.js-in, .js-out', function () {
    var id = $(this).closest('.att__row').data('id'), r = recs($('#dayInput').val()), isIn = $(this).hasClass('js-in');
    r[id] = r[id] || {};
    r[id][isIn ? 'in' : 'out'] = this.value;
    var x = r[id], auto = !x.s || x.s === '출석';
    if (auto) {
      if (x.in && x.in > tIn()) x.s = '지각';
      else if (x.out && x.out < tOut()) x.s = '조퇴';
      else if (x.in || x.out) x.s = '출석';
    } else if (x.s === '지각' && x.out && x.out < tOut() && isIn === false && !/조퇴/.test(x.n || '')) {
      toast('지각 후 조퇴도 했어요. 사유에 적어 두세요.');
    }
    tidy(r, id); persist(); renderDay();
  });
  // 입실 · 퇴실 칸 옆 '지금' : 시간 칸에서 Ctrl+; 또는 더블클릭으로 현재 시각 입력
  $('#dayList').on('dblclick', '.js-in, .js-out', function () {
    var d = new Date(); this.value = pad(d.getHours()) + ':' + pad(d.getMinutes()); $(this).trigger('change');
  });
  $('#allPresent').on('click', function () {
    var r = recs($('#dayInput').val()), n = 0;
    $.each(students(), function (_, s) { if (!r[s.id] || !r[s.id].s) { r[s.id] = r[s.id] || {}; r[s.id].s = '출석'; n++; } });
    persist(); renderDay(); toast(n + '명을 출석으로 표시했어요.');
  });
  $('#dayInput').on('change', renderDay);
  function stepDay(dir) {
    var d = parse($('#dayInput').val() || today());
    for (var i = 0; i < 14; i++) { d.setDate(d.getDate() + dir); if (isClassDay(ymd(d))) break; }
    $('#dayInput').val(ymd(d)); renderDay();
  }
  $('#dayPrev').on('click', function () { stepDay(-1); });
  $('#dayNext').on('click', function () { stepDay(1); });

  /* =========================================================
   * 월별 현황
   * ========================================================= */
  function monthDays(ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1], last = new Date(y, m, 0).getDate(), out = [];
    for (var d = 1; d <= last; d++) { var s = y + '-' + pad(m) + '-' + pad(d); if (isClassDay(s)) out.push(s); }
    return out;
  }
  function stats(sid, days) {
    var all = recs(), o = { 출석: 0, 지각: 0, 조퇴: 0, 외출: 0, 결석: 0, 공결: 0, rec: 0 };
    $.each(days, function (_, d) { var x = all[d] && all[d][sid]; if (x && x.s) { o[x.s]++; o.rec++; } });
    o.conv = $('#ruleConv').prop('checked') ? Math.floor((o.지각 + o.조퇴 + o.외출) / 3) : 0;
    o.rate = o.rec ? Math.max(0, (o.rec - o.결석 - o.conv) / o.rec * 100) : null;
    return o;
  }
  function renderMonth() {
    var ym = $('#monInput').val() || today().slice(0, 7), days = monthDays(ym), list = students(), all = recs();
    if (!list.length) { $('#monTable').html('<tbody><tr><td class="att__empty">명단이 비어 있어요.</td></tr></tbody>'); return; }
    var head = '<thead><tr><th scope="col" class="is-sticky">이름</th>' + $.map(days, function (d) {
      var dt = parse(d); return '<th scope="col" class="att__dcol' + (d === today() ? ' is-today' : '') + '">' + dt.getDate() + '<small>' + DOW[dt.getDay()] + '</small></th>';
    }).join('') + '<th scope="col">지각</th><th scope="col">조퇴</th><th scope="col">외출</th><th scope="col">결석</th><th scope="col">공결</th><th scope="col">환산</th><th scope="col">출석률</th></tr></thead>';
    var body = '<tbody>' + $.map(list, function (s) {
      var o = stats(s.id, days);
      return '<tr><th scope="row" class="is-sticky">' + esc(s.name) + '</th>' + $.map(days, function (d) {
        var x = all[d] && all[d][s.id], st = x && x.s ? $.grep(STATUS, function (q) { return q.k === x.s; })[0] : null;
        var tip = x ? [x.in ? '입실 ' + x.in : '', x.out ? '퇴실 ' + x.out : '', x.n || ''].filter(Boolean).join(' · ') : '';
        return '<td class="att__cell"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + (st ? '<span style="--c:' + st.c + '">' + st.k.charAt(0) + '</span>' : '') + '</td>';
      }).join('') +
        '<td>' + o.지각 + '</td><td>' + o.조퇴 + '</td><td>' + o.외출 + '</td><td>' + o.결석 + '</td><td>' + o.공결 + '</td><td>' + o.conv + '</td>' +
        '<td class="att__rate' + (o.rate !== null && o.rate < 80 ? ' is-low' : '') + '">' + (o.rate === null ? '–' : o.rate.toFixed(1) + '%') + '</td></tr>';
    }).join('') + '</tbody>';
    $('#monTable').html(days.length ? head + body : '<tbody><tr><td class="att__empty">이 달에는 수업일이 없어요. [명단 · 기수]에서 수업 요일 · 기간을 확인하세요.</td></tr></tbody>');
    $('#legend').html($.map(STATUS, function (st) { return '<span style="--c:' + st.c + '"><i>' + st.k.charAt(0) + '</i>' + st.k + '</span>'; }).join('') + '<span class="is-low-legend">출석률 80% 미만은 빨간색</span>');
  }
  $('#monInput').on('change', renderMonth);
  $('#ruleConv').on('change', function () { db.rule3 = this.checked; persist(); renderMonth(); });
  function stepMon(dir) { var p = ($('#monInput').val() || today().slice(0, 7)).split('-'), d = new Date(+p[0], +p[1] - 1 + dir, 1); $('#monInput').val(d.getFullYear() + '-' + pad(d.getMonth() + 1)); renderMonth(); }
  $('#monPrev').on('click', function () { stepMon(-1); });
  $('#monNext').on('click', function () { stepMon(1); });

  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = $('<a>').attr({ href: url, download: name }).appendTo('body'); a[0].click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  $('#csvBtn').on('click', function () {
    var ym = $('#monInput').val(), days = monthDays(ym), all = recs();
    var rows = [['이름'].concat($.map(days, function (d) { return d.slice(5).replace('-', '/'); }), ['출석', '지각', '조퇴', '외출', '결석', '공결', '환산결석', '출석률(%)', '메모'])];
    $.each(students(), function (_, s) {
      var o = stats(s.id, days), notes = [];
      var row = [s.name].concat($.map(days, function (d) {
        var x = all[d] && all[d][s.id];
        if (x && (x.n || (x.s && x.s !== '출석' && (x.in || x.out)))) notes.push(d.slice(5) + ' ' + [x.s, x.in ? '입' + x.in : '', x.out ? '퇴' + x.out : '', x.n].filter(Boolean).join(' '));
        return x && x.s ? x.s : '';
      }));
      rows.push(row.concat([o.출석, o.지각, o.조퇴, o.외출, o.결석, o.공결, o.conv, o.rate === null ? '' : o.rate.toFixed(1), notes.join(' / ')]));
    });
    download(cohort().name + '_출결_' + ym + '.csv', '﻿' + $.map(rows, function (r) { return [$.map(r, csvCell).join(',')]; }).join('\r\n'), 'text/csv;charset=utf-8');
    toast('CSV를 받았어요. 개인정보가 들어 있으니 보관에 주의하세요.');
  });

  // 일일 상세: 날짜 · 이름 · 상태 · 입실 · 퇴실 · 사유
  $('#csvDetailBtn').on('click', function () {
    var ym = $('#monInput').val(), days = monthDays(ym), all = recs(), rows = [['날짜', '요일', '이름', '출결', '입실', '퇴실', '사유']];
    $.each(days, function (_, d) {
      $.each(students(), function (_, s) {
        var x = all[d] && all[d][s.id];
        if (x) rows.push([d, DOW[parse(d).getDay()], s.name, x.s || '', x.in || '', x.out || '', x.n || '']);
      });
    });
    download(cohort().name + '_출결상세_' + ym + '.csv', '\ufeff' + $.map(rows, function (r) { return [$.map(r, csvCell).join(',')]; }).join('\r\n'), 'text/csv;charset=utf-8');
    toast('일일 상세 CSV를 받았어요. 개인정보 보관에 주의하세요.');
  });

  /* =========================================================
   * 명단 · 기수
   * ========================================================= */
  function renderRoster() {
    var c = cohort(), $f = $('#cohortForm');
    $f.find('[name=name]').val(c.name); $f.find('[name=start]').val(c.start || ''); $f.find('[name=end]').val(c.end || '');
    $f.find('[name=tin]').val(c.tin || '09:00'); $f.find('[name=tout]').val(c.tout || '18:00');
    $('#cohortDays').html($.map([1, 2, 3, 4, 5, 6, 0], function (d) {
      return '<input type="checkbox" id="cd' + d + '" value="' + d + '"' + ($.inArray(d, c.days || []) > -1 ? ' checked' : '') + '><label for="cd' + d + '">' + DOW[d] + '</label>';
    }).join(''));
    var list = students();
    $('#rosterCount').text(list.length + '명');
    $('#roster').html(list.length ? $.map(list, function (s) {
      return '<li data-id="' + esc(s.id) + '"><span>' + esc(s.name) + '</span>' +
        '<button type="button" class="abtn js-up" aria-label="' + esc(s.name) + ' 위로">↑</button>' +
        '<button type="button" class="abtn js-ren">이름 수정</button>' +
        '<button type="button" class="abtn abtn--del js-rm">삭제</button></li>';
    }).join('') : '<li class="att__empty">아직 명단이 없어요.</li>');
  }
  $('#cohortForm').on('submit', function (e) {
    e.preventDefault();
    var $f = $(this), c = cohort(), name = $.trim($f.find('[name=name]').val()), st = $f.find('[name=start]').val(), en = $f.find('[name=end]').val();
    var days = $('#cohortDays input:checked').map(function () { return +this.value; }).get();
    if (!name) { $('#cohortMsg').text('기수명을 입력하세요.'); return; }
    if (!days.length) { $('#cohortMsg').text('수업 요일을 하나 이상 고르세요.'); return; }
    if (st && en && st > en) { $('#cohortMsg').text('종강일이 개강일보다 빨라요.'); return; }
    $('#cohortMsg').text('');
    var ti = $f.find('[name=tin]').val() || '09:00', to = $f.find('[name=tout]').val() || '18:00';
    if (ti >= to) { $('#cohortMsg').text('수업 종료가 시작보다 늦어야 해요.'); return; }
    c.name = name; c.start = st; c.end = en; c.days = days; c.tin = ti; c.tout = to;
    persist(); renderCohortSel(); renderAll(); toast('기수 정보를 저장했어요.');
  });
  $('#cohortNew').on('click', function () {
    var name = $.trim(window.prompt('새 기수명', '') || ''); if (!name) return;
    var c = { id: uid('a'), name: name, start: '', end: '', days: [1, 2, 3, 4, 5], tin: '09:00', tout: '18:00' };
    db.cohorts.push(c); db.current = c.id; persist(); renderCohortSel(); renderAll(); toast(name + '을(를) 추가했어요.');
  });
  $('#cohortDel').on('click', function () {
    var c = cohort();
    if (db.cohorts.length < 2) { toast('기수는 하나 이상 있어야 해요.'); return; }
    if (!window.confirm(c.name + ' 기수와 명단 · 출결 기록을 모두 삭제할까요?\n되돌릴 수 없어요. 먼저 백업을 권해요.')) return;
    db.cohorts = $.grep(db.cohorts, function (x) { return x.id !== c.id; });
    delete db.students[c.id]; delete db.records[c.id];
    db.current = db.cohorts[db.cohorts.length - 1].id; persist(); renderCohortSel(); renderAll(); toast('삭제했어요.');
  });
  $('#addForm').on('submit', function (e) {
    e.preventDefault();
    var names = $.grep($.map($(this).find('[name=names]').val().split(/\r?\n/), $.trim), function (n) { return !!n; });
    if (!names.length) return;
    var list = students();
    $.each(names, function (_, n) { list.push({ id: uid('s'), name: n.slice(0, 30) }); });
    $(this)[0].reset(); persist(); renderAll(); toast(names.length + '명을 추가했어요.');
  });
  $('#roster').on('click', 'button', function () {
    var id = $(this).closest('li').data('id'), list = students(), i = -1;
    $.each(list, function (k, s) { if (s.id === id) i = k; });
    if (i < 0) return;
    if ($(this).hasClass('js-up') && i > 0) { var t = list[i - 1]; list[i - 1] = list[i]; list[i] = t; }
    if ($(this).hasClass('js-ren')) { var n = $.trim(window.prompt('이름 수정', list[i].name) || ''); if (n) list[i].name = n.slice(0, 30); }
    if ($(this).hasClass('js-rm')) {
      if (!window.confirm(list[i].name + ' 님을 명단에서 삭제할까요?\n이 훈련생의 출결 기록도 함께 지워져요.')) return;
      var all = recs(); $.each(all, function (d, r) { delete r[id]; });
      list.splice(i, 1);
    }
    persist(); renderAll();
  });

  /* =========================================================
   * 백업 · 비밀번호 변경
   * ========================================================= */
  function renderBackupInfo() { $('#lastBackup').text(db.lastBackup ? '마지막 백업: ' + db.lastBackup : '아직 백업한 적이 없어요.'); }
  $('#backupBtn').on('click', function () {
    db.lastBackup = today() + ' ' + new Date().toTimeString().slice(0, 5);
    sealData(db, dekRaw).then(function (sd) {
      box.iv = sd.iv; box.ct = sd.ct; writeBox();
      download('출결백업_' + today() + '.json', JSON.stringify(box), 'application/json');
      renderBackupInfo(); toast('암호화 백업을 받았어요.');
    });
  });
  $('#restoreInput').on('change', function () {
    var f = this.files[0]; this.value = ''; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var b; try { b = JSON.parse(rd.result); } catch (e) { toast('백업 파일이 아니에요.'); return; }
      if (!b || (b.app !== 'class-archive-attendance' && b.v !== 1)) { toast('출결 백업 파일이 아니에요.'); return; }
      var secret = window.prompt('이 백업을 만들 때의 관리자 비밀번호 또는 복구 코드를 입력하세요.'); if (!secret) return;
      openBox(b, secret, 'pw').catch(function () { return openBox(b, normCode(secret), 'rc'); }).then(function (r) {
        if (!window.confirm('지금 기록을 백업 내용으로 바꿀까요? (지금 비밀번호 · 복구 코드는 그대로 유지돼요)')) return;
        db = r.data; persist(); renderCohortSel(); renderAll(); toast('백업을 불러왔어요.');
      }).catch(function () { toast('비밀번호나 복구 코드가 맞지 않거나 파일이 손상됐어요.'); });
    };
    rd.readAsText(f);
  });
  $('#pwForm').on('submit', function (e) {
    e.preventDefault();
    var $f = $(this), cur = $f.find('[name=cur]').val(), p1 = $f.find('[name=pw1]').val(), p2 = $f.find('[name=pw2]').val(), $m = $('#pwMsg');
    if (p1.length < 8) { $m.text('새 비밀번호는 8자 이상이어야 해요.'); return; }
    if (p1 !== p2) { $m.text('새 비밀번호 확인이 맞지 않아요.'); return; }
    unwrap(box.kpw, cur).then(function () { return wrap(dekRaw, p1); })
      .then(function (w) { box.kpw = w; writeBox(); $f[0].reset(); $m.text(''); toast('비밀번호를 바꿨어요. 복구 코드는 그대로예요.'); })
      .catch(function () { $m.text('지금 비밀번호가 맞지 않아요.'); });
  });
  // 복구 코드 새로 만들기 (예전 코드는 더 이상 쓸 수 없음)
  $('#rcNewBtn').on('click', function () {
    var cur = window.prompt('복구 코드를 새로 만들려면 지금 관리자 비밀번호를 입력하세요.\n새 코드를 만들면 예전 복구 코드는 쓸 수 없어요.');
    if (!cur) return;
    var code = makeCode();
    unwrap(box.kpw, cur).then(function () { return wrap(dekRaw, code); })
      .then(function (w) { box.krc = w; writeBox(); showCode(code); })
      .catch(function () { toast('비밀번호가 맞지 않아요.'); });
  });

  setupGate();
});
