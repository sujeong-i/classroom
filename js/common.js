/* =========================================================
 * CLASS ARCHIVE v2 — common.js (모든 페이지 공통, jQuery 3.7)
 * 헤더 · 제목 모션 · 저장소 · 관리자 로그인 · 모달 · 토스트
 * ========================================================= */
(function ($) {
  'use strict';

  var CA = window.CA = {};
  CA.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  CA.CAT = {
    web:      { name: 'HTML/CSS', bg: '#3B5BFF', fg: '#FFFFFF', glyph: '</>' },
    js:       { name: 'JavaScript/jQuery', bg: '#F7DF1E', fg: '#1C1C1C', glyph: 'JS' },
    practice: { name: '실습예제', bg: '#FF6B2C', fg: '#1C1C1C', glyph: 'LAB' },
    design: { name: '디자인', bg: '#F25C9C', fg: '#1C1C1C', glyph: 'Aa' },
    coding: { name: '코딩',   bg: '#12B886', fg: '#1C1C1C', glyph: '</>' },
    trend:  { name: '트렌드', bg: '#FFC53D', fg: '#1C1C1C', glyph: 'NEW' }
  };
  CA.CLASS_CATS = ['web', 'js', 'practice'];
  CA.OPEN_CATS = ['design', 'coding', 'trend'];
  CA.DRILL_CATS = ['web', 'js'];
  CA.esc = function (s) { return $('<div>').text(s == null ? '' : s).html(); };
  CA.pad = function (n) { return (n < 10 ? '0' : '') + n; };
  CA.today = function () { var d = new Date(); return d.getFullYear() + '-' + CA.pad(d.getMonth() + 1) + '-' + CA.pad(d.getDate()); };
  CA.fmtDate = function (s) { return String(s || '').replace(/-/g, '.'); };
  CA.fmtSize = function (b) {
    if (!b) return '';
    if (b < 1024) return b + ' B';
    if (b < 1048576) return Math.round(b / 1024) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
  };
  CA.uid = function () { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  // 외부 링크는 http(s) 만 허용
  CA.safeUrl = function (u) { u = $.trim(u || ''); return /^https?:\/\//i.test(u) ? u : ''; };

  /* ---------- 저장소 (1차: localStorage — 운영 시 Firebase 로 교체) ---------- */
  CA.load = function (key, fallback) {
    try { var v = localStorage.getItem(key); if (v) return JSON.parse(v); } catch (e) {}
    return JSON.parse(JSON.stringify(fallback));
  };
  CA.save = function (key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { CA.toast('브라우저 저장 공간이 부족해요. 파일 용량을 줄여 주세요.'); return false; }
  };
  /* ---------- 게시 데이터 (GitHub 발행) ----------
   * 모두에게 보이는 글   : data/content.js (window.SITE_CONTENT) — 관리자가 [발행]하면 GitHub 저장소에 저장된다
   * 이 브라우저의 변경분 : localStorage (아직 안 올렸거나, 올렸지만 사이트에 반영되기 전인 글)
   * 화면에는 둘을 합쳐 보여 주고, 사이트에 반영이 끝난 변경분은 브라우저에서 지운다.
   * content.js 가 없으면(처음) data.js 의 기본 글을 쓴다.
   */
  CA.KINDS = { posts: 'ca2_posts', open: 'ca2_open', drills: 'ca2_drill', cohorts: 'ca2_cohorts', refs: 'ca2_refs' };
  var META = { _ts: 1, _pubTs: 1, _pubAt: 1 }, KEEP_MS = 20 * 60 * 1000;   // 발행 후 사이트 반영을 기다리는 시간
  function clone(v) { return JSON.parse(JSON.stringify(v == null ? null : v)); }
  function bare(o) { var r = {}; for (var k in o) if (!META[k]) r[k] = o[k]; return JSON.stringify(r); }
  CA.remoteList = function (kind) {
    var C = window.SITE_CONTENT;
    return clone(C && C[kind] ? C[kind] : (window.SITE_DATA[kind] || []));
  };
  CA.gone = function () { return CA.load('ca2_gone', {}); };
  // 합친 목록 (화면용)
  CA.list = function (kind) {
    var key = CA.KINDS[kind], remote = CA.remoteList(kind), local = CA.load(key, null), gone = CA.gone()[kind] || {};
    var rmap = {}, out, keep = [], pruned = false, now = Date.now(), goneAll = CA.gone(), goneDirty = false;
    $.each(remote, function (_, r) { rmap[r.id] = r; });
    // 지운 글: 사이트에서도 사라졌으면 기록 정리
    $.each(gone, function (id) { if (!rmap[id]) { delete goneAll[kind][id]; goneDirty = true; } });
    out = $.grep(remote, function (r) { return !gone[r.id]; });
    if (!local) { if (goneDirty) CA.save('ca2_gone', goneAll); return out; }
    var fresh = [];
    $.each(local, function (_, l) {
      var r = rmap[l.id];
      if (r) {
        var newer = l._ts ? (!r._ts || l._ts > r._ts) : bare(l) !== bare(r);
        if (newer) { out = $.map(out, function (x) { return x.id === l.id ? l : x; }); keep.push(l); }
        else { pruned = true; dropFiles(l, r); }                       // 사이트에 반영 끝 → 브라우저 변경분 정리
      } else if (l._pubAt && now - l._pubAt > KEEP_MS) {
        pruned = true;                                                  // 올렸는데 사이트에 없음 = 다른 곳에서 지움
      } else { fresh.push(l); keep.push(l); }
    });
    out = kind === 'cohorts' || kind === 'refs' ? out.concat(fresh) : fresh.concat(out);
    if (pruned) CA.save(key, keep);
    if (goneDirty) CA.save('ca2_gone', goneAll);
    return out;
  };
  // 사이트에 반영된 글의 브라우저 첨부파일(IndexedDB)은 지운다
  function dropFiles(l, r) {
    $.each(['fileUrl', 'answerUrl'], function (_, k) { if (CA.isIdb && CA.isIdb(l[k]) && l[k] !== r[k]) CA.removeAttach(l[k]); });
  }
  // 목록 저장: 바뀐 글 · 지운 글만 골라 브라우저에 기록하고, GitHub 에 연결돼 있으면 발행
  CA.store = function (kind, list) {
    var key = CA.KINDS[kind], cur = CA.list(kind), cmap = {}, nmap = {}, now = Date.now();
    var local = CA.load(key, []), lmap = {}, goneAll = CA.gone(), changed = 0;
    $.each(cur, function (_, x) { cmap[x.id] = x; });
    $.each(local, function (i, x) { lmap[x.id] = i; });
    goneAll[kind] = goneAll[kind] || {};
    $.each(list, function (_, x) {
      nmap[x.id] = 1;
      if (cmap[x.id] && bare(cmap[x.id]) === bare(x)) return;
      var item = clone(x); item._ts = now; delete item._pubTs; delete item._pubAt; changed++;
      if (lmap[x.id] != null) local[lmap[x.id]] = item; else local.push(item);
      delete goneAll[kind][x.id];
    });
    $.each(cur, function (_, x) {
      if (nmap[x.id]) return;
      changed++;
      local = $.grep(local, function (l) { return l.id !== x.id; });
      if ($.grep(CA.remoteList(kind), function (r) { return r.id === x.id; }).length) goneAll[kind][x.id] = { ts: now };
    });
    if (!changed) return true;
    if (!CA.save(key, local) || !CA.save('ca2_gone', goneAll)) return false;
    $(document).trigger('ca:stored', [kind]);
    return true;
  };

  /* 기수 */
  CA.cohorts = function () {
    var def = window.SITE_DATA.cohorts, c = CA.list('cohorts');
    if (!c.length) c = JSON.parse(JSON.stringify(def));
    // 예전에 저장된 기수에 비밀번호가 없으면 기본값(data.js)을 이어받는다
    return $.map(c, function (x) {
      if (!x.pwHash) { var d = $.grep(def, function (y) { return y.id === x.id; })[0]; if (d) x.pwHash = d.pwHash; }
      return x;
    });
  };
  CA.cohort = function (id) { return $.grep(CA.cohorts(), function (x) { return x.id === id; })[0]; };

  /* ---------- 기수 비밀번호 ----------
   * ⚠ 화면용 잠금. 비밀번호는 해시로만 저장하지만, 서버가 없어서 파일 주소를 아는 사람은 받을 수 있다.
   *   완전히 막으려면 2차(Firebase)에서 서버 인증으로 바꾼다.
   */
  CA.hashPw = function (id, pw) {
    var s = 'ca2|' + id + '|' + pw;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      });
    }
    // 아주 오래된 브라우저용 예비 해시
    var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return Promise.resolve('fnv-' + h.toString(16));
  };
  function unlockedMap() { return CA.load('ca2_unlocked', {}); }
  CA.isUnlocked = function (id) {
    if (CA.isAdmin()) return true;
    var c = CA.cohort(id);
    return !!(c && c.pwHash && unlockedMap()[id] === c.pwHash);
  };
  CA.unlock = function (id, pw) {
    var c = CA.cohort(id);
    if (!c || !c.pwHash) return Promise.resolve(false);
    return CA.hashPw(id, pw).then(function (h) {
      if (h !== c.pwHash) return false;
      var m = unlockedMap(); m[id] = h; CA.save('ca2_unlocked', m); return true;
    });
  };
  CA.lock = function (id) { var m = unlockedMap(); delete m[id]; CA.save('ca2_unlocked', m); };
  CA.cohortName = function (id) { var c = $.grep(CA.cohorts(), function (x) { return x.id === id; })[0]; return c ? c.name : ''; };
  // 학생이 고른 기수를 기억 (없으면 가장 최근 기수)
  CA.currentCohort = function (want) {
    var list = CA.cohorts(), ids = $.map(list, function (c) { return c.id; }), saved;
    if (want && $.inArray(want, ids) > -1) { try { localStorage.setItem('ca2_my_cohort', want); } catch (e) {} return want; }
    try { saved = localStorage.getItem('ca2_my_cohort'); } catch (e) {}
    return saved && $.inArray(saved, ids) > -1 ? saved : ids[ids.length - 1];
  };
  /* 수업자료 (기수별) · 오픈 자료 (전체 공개) */
  CA.posts = function () {
    var first = CA.cohorts()[0].id;
    return $.map(CA.list('posts'), function (p) {
      p.cohort = p.cohort || first;
      // 예전 분류(html · css) → HTML/CSS
      var c = $.map(p.cats || [], function (x) { return x === 'html' || x === 'css' ? 'web' : x; });
      p.cats = $.grep(c, function (x, i) { return CA.CAT[x] && $.inArray(x, c) === i; });
      if (!p.cats.length) p.cats = ['web'];
      return p;
    });
  };
  CA.openPosts = function () { return CA.list('open'); };
  /* 연습문제 (기수 구분 없음) */
  CA.drills = function () { return CA.list('drills'); };
  CA.problemUrl = function (id) { return 'problem.html?id=' + encodeURIComponent(id); };
  CA.refs = function () { return CA.list('refs'); };
  CA.hasCat = function (p, c) { return c === 'all' || $.inArray(c, p.cats || []) > -1; };

  /* ---------- 썸네일 · 태그 HTML (메인 · 자료실 공용) ---------- */
  // 대표 이미지: 직접 지정한 썸네일 → 없으면 본문의 첫 번째 이미지
  CA.coverOf = function (p) {
    if (p.thumb) return p.thumb;
    var m = /<img[^>]+src="([^"]+)"/i.exec(p.body || '');
    return m ? $('<textarea>').html(m[1]).val() : '';
  };
  CA.thumbHtml = function (p) {
    var c = CA.CAT[(p.cats || ['web'])[0]] || CA.CAT.web, cover = CA.coverOf(p);
    return '<div class="thumb" style="--c:' + c.bg + ';--fg:' + c.fg + '">' +
      (cover
        ? '<img src="' + CA.esc(cover) + '" alt="" loading="lazy" decoding="async">'
        : '<code>' + CA.esc(p.glyph || c.glyph) + '</code>') +
      (p.fileUrl ? '<span class="thumb__file">↓ File</span>' : p.url ? '<span class="thumb__file">↗ Link</span>' : '') +
    '</div>';
  };
  CA.tagsHtml = function (p) {
    return $.map(p.cats || [], function (c) { return CA.CAT[c] ? '<span class="tag tag--' + c + '">' + CA.CAT[c].name + '</span>' : ''; }).join('');
  };

  /* ---------- 자료 리스트 한 줄 (수업자료실 · 오픈 자료실 공용) ---------- */
  CA.host = function (u) { return CA.safeUrl(u).replace(/^https?:\/\//, '').split('/')[0]; };
  CA.lessonUrl = function (id) { return 'lesson.html?id=' + encodeURIComponent(id); };
  // o: { url: 상세 주소 함수, dlabel: 날짜 이름, none: 첨부 없을 때 문구 }
  // 번호: total 을 주면 게시판처럼 역순(가장 최근 글 = 가장 큰 번호), 없으면 1부터
  CA.rowHtml = function (p, i, o, total) {
    o = o && o.url ? o : { url: CA.lessonUrl, dlabel: '수업일', none: '첨부 없음' };
    var no = total ? total - i : i + 1;
    var id = CA.esc(p.id), info, href = o.url(p.id);
    if (p.fileUrl) info = '<p class="frow__file"><b title="' + CA.esc(p.fileName) + '">' + CA.esc(p.fileName) + '</b><span>' + CA.fmtSize(p.fileSize) + '</span></p>';
    else info = '<p class="frow__file is-none">' + o.none + '</p>';
    return '<li class="frow" id="' + id + '">' +
      '<a class="frow__link" href="' + href + '">' +
        '<span class="frow__no">' + CA.pad(no) + '</span>' +
        '<div class="frow__main">' +
          '<div class="frow__tags">' + CA.tagsHtml(p) + '</div>' +
          '<h2 class="frow__title">' + CA.esc(p.title) + '</h2>' +
          (p.desc ? '<p class="frow__desc">' + CA.esc(p.desc) + '</p>' : '') +
        '</div>' + info +
        '<time class="frow__date" datetime="' + CA.esc(p.date) + '"><span class="frow__dlabel">' + o.dlabel + '</span>' + CA.fmtDate(p.date) + '</time>' +
        '<span class="frow__go">자세히 보기 <i aria-hidden="true">→</i></span>' +
      '</a>' +
      '<div class="admin-actions admin-only">' +
        '<a class="abtn" href="' + href + '&amp;edit=1">수정</a>' +
        '<button type="button" class="abtn abtn--del js-post-del" data-id="' + id + '">삭제</button>' +
      '</div>' +
    '</li>';
  };

  /* ---------- 오픈 자료 갤러리 카드 ---------- */
  CA.postUrl = function (id) { return 'post.html?id=' + encodeURIComponent(id); };
  CA.cardHtml = function (p) {
    var id = CA.esc(p.id);
    return '<li class="gcard" id="' + id + '">' +
      '<a href="' + CA.postUrl(p.id) + '" class="gcard__link">' +
        CA.thumbHtml(p) +
        '<div class="gcard__meta">' + CA.tagsHtml(p) + '<span class="gcard__date">' + CA.fmtDate(p.date) + '</span></div>' +
        '<h2 class="gcard__title">' + CA.esc(p.title) + '</h2>' +
        (p.desc ? '<p class="gcard__desc">' + CA.esc(p.desc) + '</p>' : '') +
      '</a>' +
      '<div class="admin-actions admin-only">' +
        '<a class="abtn" href="' + CA.postUrl(p.id) + '&amp;edit=1">수정</a>' +
        '<button type="button" class="abtn abtn--del js-post-del" data-id="' + id + '">삭제</button>' +
      '</div>' +
    '</li>';
  };

  /* ---------- 블로그 본문 정리 (허용한 태그 · 속성만 남긴다) ---------- */
  var ALLOW = { P: 1, BR: 1, H2: 1, H3: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, S: 1, STRIKE: 1, BLOCKQUOTE: 1,
                UL: 1, OL: 1, LI: 1, A: 1, IMG: 1, HR: 1, FIGURE: 1, FIGCAPTION: 1, DIV: 1, SPAN: 1, FONT: 1 };
  var DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, SVG: 1, MATH: 1 };
  function safeImg(src) { return /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src) || /^https?:\/\//i.test(src) || /^(files|images|uploads)\//.test(src); }
  var BLOCK = { DIV: 1, P: 1, H2: 1, H3: 1, BLOCKQUOTE: 1, UL: 1, OL: 1, LI: 1, FIGURE: 1, FIGCAPTION: 1 };
  // 코드 편집기(VS Code 등)에서 복사한 글인지: 줄바꿈 유지(white-space: pre) 또는 고정폭 글꼴
  CA.isCodePaste = function (html) { return /white-space:\s*pre|font-family:[^;"]*(consolas|monospace|courier|menlo|d2coding)/i.test(html || ''); };
  // opts.inline: 블록(div · p · 목록 …)을 풀고 줄은 <br> 로 → 목록 안이나 문단 안에 붙여도 목록이 쪼개지지 않음
  // opts.code: 코드 붙여넣기 — 연속 공백 · 들여쓰기를 유지
  CA.sanitize = function (html, opts) {
    opts = opts || {};
    var doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html'), root = doc.body.firstChild;
    (function clean(node) {
      $(node).contents().each(function () {
        if (this.nodeType === 3) { if (this.nodeValue.indexOf('\u200b') > -1) this.nodeValue = this.nodeValue.replace(/\u200b/g, ''); return; }
        if (this.nodeType !== 1) { this.parentNode.removeChild(this); return; }
        var tag = this.tagName;
        if (DROP[tag]) { this.parentNode.removeChild(this); return; }
        clean(this);
        if (!ALLOW[tag]) { $(this).replaceWith(this.childNodes); return; }
        var keep = {};
        if (tag === 'A') { var h = CA.safeUrl(this.getAttribute('href')); if (h) { keep.href = h; keep.target = '_blank'; keep.rel = 'noopener noreferrer'; } }
        if (tag === 'IMG') { var s = this.getAttribute('src') || ''; if (!safeImg(s)) { this.parentNode.removeChild(this); return; } keep.src = s; keep.alt = this.getAttribute('alt') || ''; var ia = /\bimg-(left|center|right)\b/.exec(this.className); if (ia) keep['class'] = ia[0]; }
        if (tag === 'FONT' && /^#[0-9a-f]{3,6}$/i.test(this.getAttribute('color') || '')) keep.style = 'color:' + this.getAttribute('color');
        var st = this.getAttribute('style') || '', out = [];
        var al = /text-align:\s*(left|center|right)/i.exec(st); if (al) out.push('text-align:' + al[1].toLowerCase());
        var co = /(?:^|;)\s*color:\s*(#[0-9a-f]{3,6}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))/i.exec(st); if (co) out.push('color:' + co[1]);
        if (/font-weight:\s*(bold|[6-9]00)/i.test(st)) out.push('font-weight:700');
        if (/font-style:\s*italic/i.test(st)) out.push('font-style:italic');
        var td = /text-decoration(?:-line)?:\s*([a-z\- ]+)/i.exec(st);
        if (td && /underline|line-through/i.test(td[1])) out.push('text-decoration:' + (td[1].match(/underline|line-through/gi) || []).join(' ').toLowerCase());
        if (out.length) keep.style = out.join(';');
        while (this.attributes.length) this.removeAttribute(this.attributes[0].name);
        for (var k in keep) this.setAttribute(k, keep[k]);
      });
    })(root);
    tidy(root, opts);
    return root.innerHTML;
  };
  // 내가 주지 않은 간격이 생기는 원인 정리
  function tidy(root, opts) {
    var $r = $(root);
    // 1) 완전히 빈 p (붙여넣기 · 브라우저가 만든 찌꺼기 — Enter 로 만든 빈 줄 <p><br></p> 은 그대로 둔다)
    $r.find('p').filter(function () { return !this.childNodes.length; }).remove();
    // 2) 내용 없는 목록 항목, 항목이 없는 목록
    $r.find('li').filter(function () { return !$.trim($(this).text()) && !$(this).find('img').length; }).remove();
    $r.find('ul, ol').filter(function () { return !$(this).children('li').length; }).remove();
    // 3) 목록 항목 · 문단 끝에 남은 <br>
    $r.find('li, p, h2, h3').each(function () {
      var last = this.lastChild;
      while (last && last.nodeType === 3 && !$.trim(last.nodeValue)) last = last.previousSibling;
      if (last && last.nodeName === 'BR' && last.previousSibling) $(last).remove();
    });
    // 4) 바로 붙은 같은 종류 목록은 하나로 (ul + ul → ul)
    $r.find('ul + ul, ol + ol').get().reverse().forEach(function (el) {
      var prev = el.previousElementSibling;
      if (prev && prev.nodeName === el.nodeName) { $(prev).append($(el).children()); $(el).remove(); }
    });
    if (opts.code) $r.find('*').addBack().contents().filter(function () { return this.nodeType === 3; }).each(function () {
      this.nodeValue = this.nodeValue.replace(/^ +| {2,}/g, function (s) { return s.replace(/ /g, '\u00a0'); }).replace(/\t/g, '\u00a0\u00a0');
    });
    if (opts.inline) {
      $r.find('*').get().reverse().forEach(function (el) {
        if (!BLOCK[el.nodeName]) return;
        var next = el.nextSibling;
        while (next && next.nodeType === 3 && !$.trim(next.nodeValue)) next = next.nextSibling;
        if (next && !(el.lastChild && el.lastChild.nodeName === 'BR')) el.appendChild(el.ownerDocument.createElement('br'));
        $(el).replaceWith(el.childNodes);
      });
      // 맨 끝 <br> 정리
      var l = root.lastChild; while (l && (l.nodeName === 'BR' || l.nodeType === 3 && !$.trim(l.nodeValue))) { root.removeChild(l); l = root.lastChild; }
    }
  }
  CA.textOf = function (html) { return $.trim($('<div>').html(CA.sanitize(html)).text().replace(/\s+/g, ' ')); };

  /* ---------- 토스트 ---------- */
  var toastTimer;
  CA.toast = function (msg) {
    var $t = $('#toast');
    if (!$t.length) $t = $('<p class="toast" id="toast" role="status" aria-live="polite"></p>').appendTo('body');
    $t.text(msg).addClass('is-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { $t.removeClass('is-show'); }, 2200);
  };

  /* ---------- 모달 공통 (열기 · 닫기 · 포커스 가두기) ---------- */
  var lastFocus = null;
  CA.openModal = function (id) {
    lastFocus = document.activeElement;
    var $m = $('#' + id).prop('hidden', false); $('body').addClass('is-locked');
    setTimeout(function () { $m.find('input:not([type=radio]):not([type=hidden]), textarea, select').first().trigger('focus'); }, 50);
  };
  CA.closeModal = function ($m) {
    ($m || $('.modal:not([hidden])')).prop('hidden', true); $('body').removeClass('is-locked');
    if (lastFocus) lastFocus.focus();
  };
  $(document).on('click', '.js-modal-close', function () { CA.closeModal($(this).closest('.modal')); });
  $(document).on('keydown', '.modal', function (e) {
    if (e.key === 'Escape') CA.closeModal($(this));
    if (e.key === 'Tab') {
      var $f = $(this).find('a, button:not(:disabled), input:not(:disabled), select, textarea').filter(':visible');
      var first = $f[0], last = $f[$f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });

  /* ---------- 관리자 모드 ----------
   * ⚠ 화면 데모용. 버튼을 숨기는 것만으로는 보안이 되지 않는다.
   *   운영 단계에서 Firebase Authentication 등 서버 인증으로 교체 (기획서 §기능 명세).
   */
  var DEMO_ADMIN_PW = 'admin2026';
  CA.isAdmin = function () { try { return sessionStorage.getItem('ca2_admin') === '1'; } catch (e) { return false; } };
  function setAdmin(on) {
    try { on ? sessionStorage.setItem('ca2_admin', '1') : sessionStorage.removeItem('ca2_admin'); } catch (e) {}
    $('body').toggleClass('is-admin', on);
    $('.js-admin').attr('aria-label', on ? '관리자 로그아웃' : '관리자 로그인').find('.txt').text(on ? '로그아웃' : '관리자');
    $(document).trigger('ca:admin', [on]);
  }
  CA.requireAdmin = function () { if (CA.isAdmin()) return true; CA.openModal('loginModal'); return false; };

  $(function () {
    var $win = $(window), $body = $('body'), $header = $('#header');
    setAdmin(CA.isAdmin());

    $(document).on('click', 'a[href="#"]', function (e) { e.preventDefault(); });

    // 관리자 로그인 · 로그아웃
    $(document).on('click', '.js-admin', function (e) {
      e.preventDefault();
      if (CA.isAdmin()) { setAdmin(false); CA.toast('로그아웃했어요.'); }
      else { $('#loginMsg').text(''); $('#loginPw').val(''); CA.openModal('loginModal'); }
    });
    $('#loginForm').on('submit', function (e) {
      e.preventDefault();
      var $pw = $('#loginPw');
      if ($pw.val() === DEMO_ADMIN_PW) {
        CA.closeModal($('#loginModal')); setAdmin(true); CA.toast('관리자 모드로 전환했어요.');
      } else {
        $pw.removeClass('is-error'); void $pw[0].offsetWidth; $pw.addClass('is-error').val('').trigger('focus');
        $('#loginMsg').text('비밀번호가 맞지 않습니다.');
      }
    });

    /* ---------- Header: 스크롤 · 메가메뉴 · 모바일 메뉴 ---------- */
    var lastY = 0;
    $win.on('scroll.header', function () {
      var y = $win.scrollTop();
      $header.toggleClass('is-scrolled', y > 10);
      $header.toggleClass('is-hidden', y > 400 && y > lastY && !$header.hasClass('is-open') && !$header.hasClass('is-mega'));
      lastY = y;
    }).trigger('scroll.header');

    var isDesktop = function () { return window.innerWidth > 1024; };
    $('#gnb')
      .on('mouseenter focusin', function () { if (isDesktop()) $header.addClass('is-mega'); })
      .on('mouseleave', function () { $header.removeClass('is-mega'); })
      .on('focusout', function () {
        var self = this;
        setTimeout(function () { if (!$.contains(self, document.activeElement)) $header.removeClass('is-mega'); }, 0);
      });

    var $menuBtn = $('.js-menu-toggle');
    function setMenu(open) {
      $header.toggleClass('is-open', open);
      $body.toggleClass('is-locked', open);
      $menuBtn.attr({ 'aria-expanded': open, 'aria-label': open ? '전체 메뉴 닫기' : '전체 메뉴 열기' });
    }
    $menuBtn.on('click', function () { setMenu(!$header.hasClass('is-open')); });
    $('#gnb').on('click', 'a:not([href="#"])', function () { setMenu(false); $header.removeClass('is-mega'); });
    $win.on('resize', function () { if (isDesktop()) setMenu(false); });

    /* ---------- 섹션 진입 모션 · 제목 write-on ---------- */
    $('[data-split]').each(function () { CA.splitWords(this); });
    CA.observe($('.reveal, [data-split]'));
  });

  /* ---------- 단어 단위 write-on: [data-split] ---------- */
  CA.splitWords = function (el, baseDelay) {
    var $el = $(el), i = 0, step = 0.07;
    if ($el.data('split-done')) return;
    (function walk(node) {
      $(node).contents().each(function () {
        if (this.nodeType === 3) {
          var parts = this.nodeValue.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            var inner = document.createElement('span'); inner.textContent = p;
            inner.style.setProperty('--d', ((baseDelay || 0) + i++ * step).toFixed(2) + 's');
            w.appendChild(inner); frag.appendChild(w);
          });
          this.parentNode.replaceChild(frag, this);
        } else if (this.nodeType === 1) { walk(this); }
      });
    })(el);
    $el.data('split-done', true);
  };

  var io = null;
  CA.observe = function ($els) {
    if (CA.reduceMotion || !('IntersectionObserver' in window)) { $els.addClass('is-in is-written'); return; }
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in', 'is-written'); io.unobserve(en.target);
      });
    }, { threshold: 0.12 });
    $els.each(function () { io.observe(this); });
  };

  /* ---------- 파일 → dataURL (관리자 업로드) ---------- */
  CA.MAX_FILE = 3 * 1024 * 1024;    // 사진 등 localStorage 에 바로 넣는 것의 한도
  CA.MAX_ATTACH = 50 * 1024 * 1024; // 첨부파일 한도 — IndexedDB(브라우저 파일 저장소)에 따로 보관

  /* ---------- 첨부파일 저장소 (IndexedDB) ----------
   * 글 목록(localStorage, 약 5MB)과 분리해서 파일만 IndexedDB 에 둔다 → 큰 zip 도 저장 가능.
   * 글에는 'idb:<키>' 주소만 남긴다. 이 브라우저 안에만 있는 것은 같다 (모두에게 보이려면 files 폴더 + data.js).
   */
  var dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no-idb')); return; }
      var rq = indexedDB.open('ca2_files', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('files'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction('files', mode), st = t.objectStore('files'), out = fn(st);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('idb')); };
      });
    });
  }
  CA.isIdb = function (u) { return /^idb:/.test(u || ''); };
  // 파일 저장 → 'idb:키' (저장 공간 부족 등은 reject)
  CA.saveAttach = function (file) {
    var key = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return tx('readwrite', function (st) { st.put(file, key); }).then(function () { return 'idb:' + key; });
  };
  CA.removeAttach = function (u) {
    if (!CA.isIdb(u)) return Promise.resolve();
    return tx('readwrite', function (st) { st.delete(u.slice(4)); }).catch(function () {});
  };
  // 어떤 주소든 Blob 으로 (idb · data: · files/ 경로)
  CA.blobOf = function (u) {
    if (!CA.isIdb(u)) return fetch(u).then(function (r) { return r.blob(); });
    return tx('readonly', function (st) { return st.get(u.slice(4)); }).then(function (b) { if (!b) throw new Error('missing'); return b; });
  };
  // 다운로드 링크 속성: 일반 파일은 바로 받기, idb 파일은 클릭 때 꺼내서 받기
  CA.dlAttrs = function (u, name) {
    return CA.isIdb(u)
      ? 'href="#" data-dl="1" data-url="' + CA.esc(u) + '" data-name="' + CA.esc(name) + '"'
      : 'href="' + CA.esc(u) + '" download="' + CA.esc(name) + '"';
  };
  $(document).on('click', 'a[data-dl]', function (e) {
    e.preventDefault();
    var name = $(this).data('name');
    CA.blobOf($(this).data('url')).then(function (b) {
      var url = URL.createObjectURL(b), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }).catch(function () { CA.toast('이 브라우저에서 파일을 찾을 수 없어요. (다른 컴퓨터에서 올린 파일일 수 있어요)'); });
  });
  // html 미리보기 (첨부한 html 파일을 새 창으로)
  CA.previewFile = function (u) {
    var w = window.open('', '_blank');
    CA.blobOf(u).then(function (b) { return b.text(); }).then(function (txt) {
      var url = URL.createObjectURL(new Blob([txt], { type: 'text/html' }));
      if (w) w.location = url; else window.open(url, '_blank');
    }).catch(function () { if (w) w.close(); CA.toast('미리보기 파일을 찾을 수 없어요.'); });
  };
  CA.readFile = function (file) {
    var d = $.Deferred(), r = new FileReader();
    r.onload = function () { d.resolve(r.result); };
    r.onerror = function () { d.reject(); };
    r.readAsDataURL(file);
    return d.promise();
  };
  // 이미지는 긴 변 max(기본 900px) JPEG 로 줄여서 저장 — 브라우저 저장 공간 절약
  CA.resizeImage = function (file, max) {
    max = max || 900;
    var d = $.Deferred();
    CA.readFile(file).done(function (url) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        d.resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { d.reject(); };
      img.src = url;
    }).fail(function () { d.reject(); });
    return d.promise();
  };
})(jQuery);
