/* =========================================================
 * CLASS ARCHIVE v2 — post.js (블로그형 상세 페이지 공용)
 *   post.html   <body data-kind="open">  오픈 자료 글
 *   lesson.html <body data-kind="class"> 수업자료 글 (기수 · 수업일 · 첨부파일 · 미리보기)
 *   ?id=…        글 보기 (이전 · 다음 글)
 *   ?id=…&edit=1 관리자: 수정
 *   ?write=1     관리자: 새 글 (&cat=… &cohort=…)
 * 글쓰기는 이미지 + 텍스트 에디터 (사진 버튼 · 붙여넣기 · 끌어다 놓기)
 * ========================================================= */
$(function () {
  'use strict';

  var CA = window.CA;
  var KIND = $('body').data('kind');            // class | open | drill
  var IS_CLASS = KIND === 'class', IS_DRILL = KIND === 'drill';
  var KEY = IS_CLASS ? 'ca2_posts' : IS_DRILL ? 'ca2_drill' : 'ca2_open';
  var KIND = IS_CLASS ? 'posts' : IS_DRILL ? 'drills' : 'open';   // CA.store 에 넘기는 목록 이름
  var CATS = IS_CLASS ? CA.CLASS_CATS : IS_DRILL ? CA.DRILL_CATS : CA.OPEN_CATS;
  var LIST_NAME = IS_CLASS ? '수업자료' : IS_DRILL ? '연습문제' : '오픈 자료';
  var PAGE = IS_CLASS ? 'lesson.html' : IS_DRILL ? 'problem.html' : 'post.html';
  function urlOf(id) { return PAGE + '?id=' + encodeURIComponent(id); }
  // 코드 칸 저장 이름: 연습문제 = 정답(answerHtml …), 수업자료 = 예제 코드(codeHtml …)
  var CODE_PRE = IS_DRILL ? 'answer' : IS_CLASS ? 'code' : '';
  function listUrl(p, cat) {
    var q = [];
    if (IS_CLASS && p) q.push('cohort=' + encodeURIComponent(p.cohort));
    if (cat) q.push('cat=' + cat);
    return (IS_CLASS ? 'archive.html' : IS_DRILL ? 'exercise.html' : 'library.html') + (q.length ? '?' + q.join('&') : '');
  }
  var params = new URLSearchParams(location.search);
  var $view = $('#postView'), $editor = $('#editor'), $body = $('#editorBody'), body = $body[0];
  var currentId = params.get('id'), editing = null, dirty = false, wantEditor = null;

  function all() { return IS_CLASS ? CA.posts() : IS_DRILL ? CA.drills() : CA.openPosts(); }
  // 이전 · 다음 글 범위: 수업자료는 같은 기수 · 수업일 최신순
  function siblings(p) {
    if (!IS_CLASS) return all();
    return $.grep(all(), function (x) { return x.cohort === p.cohort; })
      .sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
  }
  function find(id) { return $.grep(all(), function (p) { return p.id === id; })[0]; }
  function catOf(p) { return (p.cats || [])[0]; }

  /* =========================================================
   * 글 보기
   * ========================================================= */
  function renderView() {
    var p = find(currentId), list = p ? siblings(p) : [], i = -1;
    $.each(list, function (k, x) { if (x.id === currentId) i = k; });
    $editor.prop('hidden', true); $view.prop('hidden', false);
    if (!p) {
      document.title = '글을 찾을 수 없어요 — CLASS ARCHIVE';
      $view.html('<div class="container post__wrap post__empty"><h1 class="post__title">글을 찾을 수 없어요</h1>' +
        '<p class="post__lead">삭제되었거나 주소가 바뀐 글이에요.</p><a href="' + listUrl() + '" class="btn btn--ink">' + LIST_NAME + ' 목록</a></div>');
      return;
    }
    // 수업자료: 기수 비밀번호를 연 사람(또는 관리자)만
    if (IS_CLASS && !CA.isUnlocked(p.cohort)) {
      var cn = CA.esc(CA.cohortName(p.cohort));
      document.title = '수업자료 — CLASS ARCHIVE';
      $view.html('<div class="container post__wrap"><ul class="flist"><li class="lockbox">' +
        '<span class="lockbox__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>' +
        '<h1 class="lockbox__title">' + cn + ' 수업자료는 비밀번호가 필요해요</h1>' +
        '<p class="lockbox__desc">강사에게 받은 ' + cn + ' 비밀번호를 입력하세요.</p>' +
        '<form class="lockbox__form" id="unlockForm" novalidate><label for="cohortPw" class="sr-only">' + cn + ' 비밀번호</label>' +
        '<input type="password" id="cohortPw" class="modal__input" placeholder="Password" autocomplete="off"><button type="submit" class="btn btn--ink">열기</button></form>' +
        '<p class="modal__msg" id="unlockMsg" role="alert"></p></li></ul></div>');
      return;
    }
    document.title = p.title + ' — CLASS ARCHIVE';
    var c = CA.CAT[catOf(p)], link = CA.safeUrl(p.url);
    var canPreview = IS_CLASS && (!!p.preview || /\.html?$/i.test(p.fileName || '') && /^(data|idb):/.test(p.fileUrl || ''));
    var bodyHtml = p.body ? CA.sanitize(p.body) : (p.desc ? '<p>' + CA.esc(p.desc) + '</p>' : '');
    var older = list[i + 1], newer = list[i - 1];
    function navItem(q, label, cls) {
      return q ? '<a class="post__navitem ' + cls + '" href="' + urlOf(q.id) + '"><span>' + label + '</span><b>' + CA.esc(q.title) + '</b></a>'
               : '<span class="post__navitem ' + cls + ' is-none"><span>' + label + '</span><b>없음</b></span>';
    }
    $view.html('<div class="container post__wrap">' +
      '<ol class="page-hero__crumb" aria-label="현재 위치"><li><a href="index.html">Home</a></li><li><a href="' + listUrl(p) + '">' + LIST_NAME + (IS_CLASS ? ' · ' + CA.esc(CA.cohortName(p.cohort)) : '') + '</a></li>' +
        (c ? '<li><a href="' + listUrl(p, catOf(p)) + '">' + c.name + '</a></li>' : '') + '</ol>' +
      '<header class="post__head">' +
        '<div class="post__tags">' + CA.tagsHtml(p) + '</div>' +
        '<h1 class="post__title">' + CA.esc(p.title) + '</h1>' +
        '<div class="post__meta"><span class="post__author">' + (IS_CLASS ? CA.esc(CA.cohortName(p.cohort)) + ' 수업' : 'CLASS ARCHIVE') + '</span>' +
          '<time datetime="' + CA.esc(p.date) + '">' + (IS_CLASS ? '수업일 ' : '') + CA.fmtDate(p.date) + '</time>' +
          '<div class="admin-actions admin-only"><button type="button" class="abtn js-edit">수정</button><button type="button" class="abtn abtn--del js-del">삭제</button></div>' +
        '</div>' +
      '</header>' +
      '<div class="post__body">' + bodyHtml + '</div>' +
      (IS_CLASS && hasCode(p, 'code') ? '<section class="lcode" aria-labelledby="lcodeH"><h2 class="lcode__h" id="lcodeH">예제 코드</h2>' + codeBox(p, 'code', '예제 코드') + '</section>' : '') +
      (link ? '<a class="post__ext" href="' + CA.esc(link) + '" target="_blank" rel="noopener noreferrer"><span>원문 · 참고 링크</span><b>' + CA.esc(CA.host(link)) + '</b><i aria-hidden="true">↗</i><span class="sr-only">(새 창)</span></a>' : '') +
      (canPreview ? '<button type="button" class="post__ext js-preview"><span>결과 미리보기</span><b>예제 화면을 새 창으로 열어요</b><i aria-hidden="true">↗</i></button>' : '') +
      (p.fileUrl ? '<a class="post__ext post__ext--file" ' + CA.dlAttrs(p.fileUrl, p.fileName) + '><span>' + (IS_DRILL ? '문제 파일' : '첨부파일') + '</span><b>' + CA.esc(p.fileName) + ' · ' + CA.fmtSize(p.fileSize) + '</b><i aria-hidden="true">↓</i></a>' : '') +
      (IS_DRILL && (hasCode(p, 'answer') || p.answerUrl) ? answerHtml(p) : '') +
      '<nav class="post__nav" aria-label="다른 글">' + navItem(older, '이전 글', 'is-prev') +
        '<a class="btn btn--line post__list" href="' + listUrl(p) + '">목록</a>' + navItem(newer, '다음 글', 'is-next') + '</nav>' +
    '</div>');
  }

  /* ---------- 코드 상자 (연습문제 정답 · 수업자료 예제 코드 공용) ----------
   * HTML · CSS · JS 탭 + 줄 번호 + 색 구분(Prism) + ▶ 결과 + 복사
   * pre = 'answer' (연습문제: answerHtml …) | 'code' (수업자료: codeHtml …)
   * 연습문제 예전 형식(answer 한 칸)은 '코드' 탭으로 보여 준다.
   */
  function langs(pre) {
    var l = [
      { k: pre + 'Html', name: 'HTML', prism: 'markup' },
      { k: pre + 'Css',  name: 'CSS',  prism: 'css' },
      { k: pre + 'Js',   name: 'JS',   prism: 'javascript' }
    ];
    if (pre === 'answer') l.push({ k: 'answer', name: '코드', prism: 'markup' });
    return l;
  }
  function codeTabs(p, pre) { return $.grep(langs(pre), function (l) { return $.trim(p[l.k] || '') !== ''; }); }
  function canRun(p, pre) { return !!($.trim(p[pre + 'Html'] || '') || $.trim(p[pre + 'Css'] || '') || $.trim(p[pre + 'Js'] || '')); }
  function hasCode(p, pre) { return codeTabs(p, pre).length > 0; }
  function codeBlock(src, lang) {
    var lines = String(src).replace(/\s+$/, '').split('\n');
    var html = window.Prism && Prism.languages[lang] ? Prism.highlight(lines.join('\n'), Prism.languages[lang], lang) : CA.esc(lines.join('\n'));
    var nums = $.map(lines, function (_, i) { return '<span>' + (i + 1) + '</span>'; }).join('');
    return '<div class="code"><span class="code__nums" aria-hidden="true">' + nums + '</span><pre class="code__pre"><code class="language-' + lang + '">' + html + '</code></pre></div>';
  }
  // 결과 화면: 사이트와 분리된 iframe(sandbox) 안에서 실행
  function runDoc(p, pre) {
    var js = p[pre + 'Js'] || '', needJq = /\$\(|jQuery/.test(js);
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:16px;font-family:system-ui,sans-serif}</style><style>' + (p[pre + 'Css'] || '').replace(/<\/style/gi, '<\\/style') + '</style></head><body>' +
      (p[pre + 'Html'] || '') +
      (needJq ? '<script src="https://code.jquery.com/jquery-3.7.1.min.js"><\/script>' : '') +
      (js ? '<script>' + js.replace(/<\/script/gi, '<\\/script') + '<\/script>' : '') + '</body></html>';
  }
  function codeBox(p, pre, label) {
    var tabs = codeTabs(p, pre), run = canRun(p, pre);
    if (!tabs.length && !run) return '';
    var tabBtns = $.map(tabs, function (l, i) {
      return '<button type="button" role="tab" class="ctab' + (i === 0 ? ' is-on' : '') + '" aria-selected="' + (i === 0) + '" data-pane="' + l.k + '">' + l.name + '</button>';
    }).join('') + (run ? '<button type="button" role="tab" class="ctab ctab--run' + (tabs.length ? '' : ' is-on') + '" aria-selected="' + !tabs.length + '" data-pane="run">▶ 결과</button>' : '');
    var panes = $.map(tabs, function (l, i) {
      return '<div class="cpane" data-pane="' + l.k + '"' + (i === 0 ? '' : ' hidden') + '>' + codeBlock(p[l.k], l.prism) + '</div>';
    }).join('') + (run ? '<div class="cpane cpane--run" data-pane="run"' + (tabs.length ? ' hidden' : '') + '><iframe class="crun" title="' + label + ' 결과 화면" sandbox="allow-scripts" loading="lazy"></iframe></div>' : '');
    return '<div class="codebox" data-pre="' + pre + '">' +
      '<div class="codebox__bar"><div class="codebox__tabs" role="tablist" aria-label="' + label + '">' + tabBtns + '</div>' +
        '<button type="button" class="codebox__btn js-copy"' + (tabs.length ? '' : ' hidden') + '>복사</button></div>' +
      '<div class="codebox__body">' + panes + '</div>' +
      '<button type="button" class="codebox__more js-more" hidden>전체 펼치기 ↓</button>' +
    '</div>';
  }
  function answerHtml(p) {
    return '<section class="answer" aria-label="정답">' +
      '<button type="button" class="answer__toggle js-answer" aria-expanded="false" aria-controls="answerBody">' +
        '<span class="answer__q">먼저 스스로 풀어 보셨나요?</span><b>정답 보기</b><i aria-hidden="true">+</i></button>' +
      '<div class="answer__body" id="answerBody" hidden>' +
        codeBox(p, 'answer', '정답 코드') +
        (p.answerUrl ? '<a class="post__ext post__ext--file" ' + CA.dlAttrs(p.answerUrl, p.answerName) + '><span>정답 파일</span><b>' + CA.esc(p.answerName) + ' · ' + CA.fmtSize(p.answerSize) + '</b><i aria-hidden="true">↓</i></a>' : '') +
      '</div></section>';
  }
  function fillRun($box) {
    var $f = $box.find('.crun');
    if ($f.length && !$f.attr('srcdoc')) $f.attr('srcdoc', runDoc(find(currentId), $box.data('pre')));
  }
  function checkMore($box) {
    var $b = $box.find('.codebox__body'), $pane = $b.find('.cpane:not([hidden])');
    var tall = $pane.length && !$pane.hasClass('cpane--run') && $pane[0].scrollHeight > 460;
    $box.find('.js-more').prop('hidden', !tall || $b.hasClass('is-full'));
  }
  $view.on('click', '.js-answer', function () {
    var open = $(this).attr('aria-expanded') !== 'true';
    $(this).attr('aria-expanded', open).find('b').text(open ? '정답 접기' : '정답 보기').end().find('i').text(open ? '−' : '+');
    $('#answerBody').prop('hidden', !open);
    if (open) $('#answerBody .codebox').each(function () { if ($(this).find('.cpane--run:not([hidden])').length) fillRun($(this)); checkMore($(this)); });
  });
  $view.on('click', '.ctab', function () {
    var $box = $(this).closest('.codebox'), pane = $(this).data('pane');
    $(this).addClass('is-on').attr('aria-selected', true).siblings().removeClass('is-on').attr('aria-selected', false);
    $box.find('.cpane').each(function () { this.hidden = $(this).data('pane') !== pane; });
    $box.find('.js-copy').prop('hidden', pane === 'run');
    if (pane === 'run') fillRun($box);
    checkMore($box);
  });
  $view.on('click', '.js-more', function () { $(this).closest('.codebox').find('.codebox__body').addClass('is-full'); $(this).prop('hidden', true); });
  $view.on('click', '.js-copy', function () {
    var $box = $(this).closest('.codebox'), pane = $box.find('.ctab.is-on').data('pane'), p = find(currentId), txt = p && p[pane] || '', $b = $(this);
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () {
      $b.text('복사됨 ✓'); setTimeout(function () { $b.text('복사'); }, 1500);
    }, function () { CA.toast('코드를 드래그해서 직접 복사해 주세요.'); });
  });
  $view.on('click', '.js-edit', function () { if (CA.requireAdmin()) openEditor(find(currentId)); });
  $view.on('click', '.js-del', function () {
    if (!CA.requireAdmin()) return;
    var p = find(currentId);
    if (!p || !window.confirm('"' + p.title + '" 글을 삭제할까요?\n삭제하면 되돌릴 수 없어요.')) return;
    if (CA.store(KIND, $.grep(all(), function (x) { return x.id !== p.id; }))) {
      Promise.all([CA.removeAttach(p.fileUrl), CA.removeAttach(p.answerUrl), CA.gh ? CA.gh.wait() : null]).then(function () { location.href = listUrl(p); });
    }
  });
  // 결과 미리보기 (수업자료)
  $view.on('click', '.js-preview', function () {
    var p = find(currentId); if (!p) return;
    if (p.preview) { window.open(p.preview, '_blank', 'noopener'); return; }
    CA.previewFile(p.fileUrl);
  });
  // 잠긴 기수 열기
  $view.on('submit', '#unlockForm', function (e) {
    e.preventDefault();
    var p = find(currentId), $pw = $('#cohortPw');
    CA.unlock(p.cohort, $pw.val()).then(function (ok) {
      if (ok) { renderView(); return; }
      $pw.val('').trigger('focus'); $('#unlockMsg').text('비밀번호가 맞지 않아요.');
    });
  });

  /* =========================================================
   * 에디터
   * ========================================================= */
  function usage() {
    var n = 0;
    try { for (var k in localStorage) if (Object.prototype.hasOwnProperty.call(localStorage, k)) n += (localStorage.getItem(k) || '').length; } catch (e) {}
    var pct = Math.min(100, Math.round(n * 2 / (5 * 1024 * 1024) * 100));
    $('#editorUsage').text('브라우저 저장 공간 약 ' + pct + '% 사용 중 · 사진은 자동으로 줄여서 저장돼요.').toggleClass('is-warn', pct > 80);
  }

  function openEditor(p, cat, cohortId) {
    editing = p || null;
    $view.prop('hidden', true); $editor.prop('hidden', false);
    $('#editorLabel').text(p ? 'Edit Post' : 'New Post');
    $('.js-editor-save').text(p ? '수정 완료' : '발행');
    var c = p ? catOf(p) : ($.inArray(cat, CATS) > -1 ? cat : CATS[0]);
    if (IS_CLASS) {
      var coh = p ? p.cohort : CA.currentCohort(cohortId);
      $('#editorCohort').html($.map(CA.cohorts(), function (x) { return '<option value="' + CA.esc(x.id) + '">' + CA.esc(x.name) + '</option>'; }).join('')).val(coh);
      $('#editorDate').val(p ? p.date : CA.today());
      $('#editorPreview').val(p ? p.preview || '' : '');
    }
    $('input[name=ecat][value=' + c + ']').prop('checked', true);
    $('#editorTitle').val(p ? p.title : '');
    if (CODE_PRE) {
      $('#editorCodeHtml').val(p ? p[CODE_PRE + 'Html'] || (IS_DRILL && !p.answerCss && !p.answerJs ? p.answer || '' : '') : '');
      $('#editorCodeCss').val(p ? p[CODE_PRE + 'Css'] || '' : '');
      $('#editorCodeJs').val(p ? p[CODE_PRE + 'Js'] || '' : '');
    }
    if (IS_DRILL) {
      // 예전 한 칸짜리 정답은 HTML 칸으로 옮겨 준다
      $('#editorAnswerFile').val('');
      $('#editorAnswerHint').text(p && p.answerName ? '지금 파일: ' + p.answerName + ' — 새 파일을 고르면 바뀌어요.' : '');
    }
    $body.html(p ? (p.body ? CA.sanitize(p.body) : (p.desc ? '<p>' + CA.esc(p.desc) + '</p>' : '')) : '');
    $('#editorDesc').val(p && p.descManual ? p.desc : '');
    $('#editorUrl').val(p ? p.url || '' : '');
    $('#editorFile').val('');
    $('#editorFileHint').text(p && p.fileName ? '지금 파일: ' + p.fileName + ' — 새 파일을 고르면 바뀌어요.' : '');
    $('#editorMsg').text('');
    document.title = (p ? '글 수정' : '새 글') + ' — CLASS ARCHIVE';
    dirty = false; usage();
    try { document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    window.scrollTo(0, 0);
    setTimeout(function () { (p ? body : $('#editorTitle')[0]).focus({ preventScroll: true }); }, 30);
  }
  function closeEditor() {
    dirty = false;
    if (editing) { renderView(); return; }
    location.href = listUrl();
  }

  $editor.on('input change', 'input, textarea, [contenteditable]', function () { dirty = true; });
  // 코드 칸: Tab 키 = 공백 2칸 (Shift+Tab 은 원래대로 다음 칸으로)
  // 코드 칸 Tab: 들여쓰기(공백 2칸) / Shift+Tab: 내어쓰기 — 여러 줄을 선택하면 선택한 줄 전부
  var IND = '  ';
  function replaceRange(el, from, to, text) {
    el.focus(); el.setSelectionRange(from, to);
    // insertText 로 바꾸면 Ctrl+Z 되돌리기 기록이 남는다 (지원 안 하면 value 로 직접)
    if (!document.execCommand('insertText', false, text)) el.setRangeText(text, from, to, 'end');
  }
  $editor.on('keydown', '.code-field', function (e) {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    var el = this, v = el.value, s = el.selectionStart, en = el.selectionEnd;
    var multi = v.slice(s, en).indexOf('\n') > -1;
    if (!e.shiftKey && !multi) {                       // 한 줄: 커서 자리에 공백 2칸
      replaceRange(el, s, en, IND); dirty = true; return;
    }
    var ls = v.lastIndexOf('\n', s - 1) + 1;            // 첫 줄 시작
    var endAt = multi && en > s && v[en - 1] === '\n' ? en - 1 : en;   // 다음 줄 맨 앞까지 잡힌 줄은 빼기
    var le = v.indexOf('\n', endAt); if (le < 0) le = v.length;   // 마지막 줄 끝
    var lines = v.slice(ls, le).split('\n'), first = 0, total = 0;
    lines = lines.map(function (line, i) {
      if (!e.shiftKey) { if (!line) return line; if (i === 0) first = IND.length; total += IND.length; return IND + line; }
      var cut = /^\t/.test(line) ? 1 : (line.match(/^ {1,2}/) || [''])[0].length;
      if (i === 0) first = -cut; total -= cut;
      return line.slice(cut);
    });
    if (!total) return;
    replaceRange(el, ls, le, lines.join('\n'));
    // 선택 영역 다시 잡기 (한 줄 내어쓰기는 커서만 옮김)
    var ns = s === ls && first > 0 ? ls : Math.max(ls, s + first), ne = multi ? en + total : Math.max(ls, en + first);
    el.setSelectionRange(ns, ne); dirty = true;
  });
  $(window).on('beforeunload', function () { if (dirty && !$editor.prop('hidden')) return '작성 중인 글이 있어요.'; });

  // 커서 위치 기억 (툴바 · 사진 버튼을 눌러도 본문 위치 유지)
  var savedRange = null;
  function saveRange() {
    var s = window.getSelection();
    if (s.rangeCount && body.contains(s.getRangeAt(0).commonAncestorContainer)) savedRange = s.getRangeAt(0).cloneRange();
  }
  function restoreRange() {
    body.focus({ preventScroll: true });
    if (!savedRange) { var r = document.createRange(); r.selectNodeContents(body); r.collapse(false); savedRange = r; }
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange);
  }
  $(document).on('selectionchange', saveRange);

  /* ---------- 사진 배치 (왼쪽 · 가운데 · 오른쪽) ----------
   * 사진을 클릭하면 위에 작은 막대가 뜨고, 고른 배치는 img 의 class(img-left / img-center / img-right)로 저장
   * class 가 없는 예전 사진은 가운데 */
  var picked = null, $imgBar = $('#imgBar');
  function alignOf(img) { var m = /\bimg-(left|center|right)\b/.exec(img.className); return m ? m[1] : 'center'; }
  function setAlign(img, al) { $(img).removeClass('img-left img-center img-right').addClass('img-' + al); dirty = true; }
  function placeBar() {
    if (!picked || !body.contains(picked)) { unpick(); return; }
    var w = $imgBar.parent()[0].getBoundingClientRect(), r = picked.getBoundingClientRect();
    $imgBar.prop('hidden', false).css({ top: Math.max(8, r.top - w.top + 10), left: r.left - w.left + r.width / 2 });
    $imgBar.find('[data-al]').removeClass('is-on').attr('aria-pressed', 'false')
      .filter('[data-al="' + alignOf(picked) + '"]').addClass('is-on').attr('aria-pressed', 'true');
  }
  function pick(img) { unpick(); picked = img; $(img).addClass('is-picked'); placeBar(); }
  function unpick() { if (picked) $(picked).removeClass('is-picked'); picked = null; $imgBar.prop('hidden', true); }
  // 선택 범위 · 커서 줄에 있는 사진 (사진만 있는 줄에 커서를 두고 정렬 버튼을 눌러도 적용)
  function imgsInSel() {
    var r = savedRange; if (!r) return [];
    if (!r.collapsed) return $(body).find('img').filter(function () { return r.intersectsNode(this); }).get();
    var n = r.startContainer, blk = $(n.nodeType === 1 ? n : n.parentNode).closest('p, div, h2, h3, li, figure', body)[0];
    return blk && blk !== body && !$.trim($(blk).text().replace(/[\u00a0\u200b]/g, '')) ? $(blk).find('img').get() : [];
  }
  $body.on('click', 'img', function () { pick(this); });
  $(document).on('mousedown', function (e) {
    if (picked && e.target !== picked && !$(e.target).closest('#imgBar, .ebar').length) unpick();
  });
  $body.on('keydown', function (e) {
    if (!picked) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $imgBar.find('[data-al="del"]').trigger('click'); return; }
    unpick();
  });
  $body.on('input', function () { if (picked) placeBar(); });
  $(window).on('resize', function () { if (picked) placeBar(); });
  $imgBar.on('mousedown', 'button', function (e) { e.preventDefault(); });
  $imgBar.on('click', 'button', function () {
    if (!picked) return;
    var al = $(this).data('al');
    if (al === 'del') {
      var img = picked, p = img.parentNode; unpick();
      if (p !== body && $(p).find('img').length === 1 && !$.trim($(p).text())) $(p).remove(); else $(img).remove();
      dirty = true; usage(); return;
    }
    setAlign(picked, al); placeBar();
  });

  // 툴바
  $('.ebar').on('mousedown', 'button', function (e) { e.preventDefault(); });
  $('.ebar').on('click', 'button[data-cmd]', function () {
    var cmd = $(this).data('cmd'), val = $(this).data('val') || null;
    // 정렬 버튼: 사진을 골랐거나 사진만 있는 줄이면 사진 배치를 바꾼다
    var jm = /^justify(Left|Center|Right)$/.exec(cmd);
    if (jm) {
      var imgs = picked ? [picked] : imgsInSel();
      $.each(imgs, function (_, im) { setAlign(im, jm[1].toLowerCase()); });
      if (picked) { placeBar(); return; }
    }
    restoreRange();
    if (cmd === 'createLink') {
      var u = CA.safeUrl(window.prompt('연결할 주소 (https://…)', 'https://'));
      if (!u) return;
      if (window.getSelection().isCollapsed) document.execCommand('insertHTML', false, '<a href="' + CA.esc(u) + '">' + CA.esc(u) + '</a>');
      else document.execCommand('createLink', false, u);
    } else if (cmd === 'formatBlock') {
      document.execCommand('formatBlock', false, '<' + val + '>');
    } else {
      document.execCommand(cmd, false, val);
    }
    dirty = true; saveRange();
  });

  // 사진 넣기
  function insertImages(files) {
    var imgs = $.grep($.makeArray(files), function (f) { return /^image\//.test(f.type); });
    if (!imgs.length) return;
    var seq = $.Deferred().resolve().promise();
    $.each(imgs, function (_, f) {
      seq = seq.then(function () {
        return CA.resizeImage(f, 1400).then(function (url) {
          restoreRange();
          document.execCommand('insertHTML', false, '<p><img src="' + url + '" alt=""></p><p><br></p>');
          dirty = true; saveRange();
        });
      });
    });
    seq.done(usage).fail(function () { CA.toast('사진을 읽지 못했어요.'); });
  }
  $('#editorImg').on('change', function () { insertImages(this.files); this.value = ''; });

  // 붙여넣기: 사진은 사진으로, 글은 서식을 정리해서
  // 붙여넣은 글의 색 · 기울임이 이어서 치는 글자에 번지지 않게: 커서를 서식 태그 바깥으로 뺀다
  var INLINE = { SPAN: 1, FONT: 1, I: 1, EM: 1, B: 1, STRONG: 1, U: 1, S: 1, STRIKE: 1 };
  function escapeStyle() {
    var s = window.getSelection(); if (!s.rangeCount || !s.isCollapsed) return;
    var n = s.anchorNode, out = null;
    if (n.nodeType === 3 && s.anchorOffset < n.nodeValue.length) return;      // 글 중간이면 그대로
    for (n = n.nodeType === 3 ? n.parentNode : n; n && n !== body && INLINE[n.nodeName] && !n.nextSibling; n = n.parentNode) out = n;
    if (!out) return;
    var t = document.createTextNode('\u200b'), r = document.createRange();
    out.parentNode.insertBefore(t, out.nextSibling);
    r.setStart(t, 1); r.collapse(true); s.removeAllRanges(); s.addRange(r);
  }
  /* ---------- 목록 Enter 처리 ----------
   * 빈 항목에서 Enter → 글머리를 없애고 목록 밖 문단으로 (중첩 목록이면 한 단계 위로)
   * 브라우저 기본 동작은 항목 안에 보이지 않는 글자(빈 서식 태그 · 공백 · 붙여넣기 찌꺼기)가 있으면
   * 빈 항목으로 보지 않아 계속 글머리만 새로 만들기 때문에 직접 처리한다 */
  function caretNode() { var s = window.getSelection(); return s.rangeCount ? s.getRangeAt(0).startContainer : null; }
  function placeCaret(el) { var r = document.createRange(), s = window.getSelection(); r.setStart(el, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
  function isBlank(el) { return !$(el).find('img, hr').length && !$(el).text().replace(/[\s\u00a0\u200b\ufeff]/g, ''); }
  function leaveList(li) {
    var list = li.parentNode, $list = $(list);
    if ($list.parent().is('p')) $list.unwrap();                       // <p><ul>…</ul></p> 처럼 잘못 감싼 경우 먼저 풀기
    var $after = $(li).nextAll('li'), outer = $list.parent().closest('li', body)[0], target;
    if (outer) {                                                       // 중첩 목록 → 바깥 목록의 항목으로 한 단계 올리기
      target = document.createElement('li'); target.innerHTML = '<br>';
      if ($after.length) $('<' + list.nodeName.toLowerCase() + '>').append($after).appendTo(target);
      $(outer).after(target);
    } else {                                                           // 맨 바깥 목록 → 문단으로
      target = document.createElement('p'); target.innerHTML = '<br>';
      $list.after(target);
      if ($after.length) $('<' + list.nodeName.toLowerCase() + '>').append($after).insertAfter(target);
    }
    $(li).remove();
    if (!$list.children('li').length) $list.remove();
    placeCaret(target); dirty = true; saveRange();
  }
  $body.on('keydown', function (e) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    var n = caretNode(); if (!n || !window.getSelection().isCollapsed) return;
    var li = $(n.nodeType === 1 ? n : n.parentNode).closest('li', body)[0];
    if (li && isBlank(li)) { e.preventDefault(); leaveList(li); }
  });
  // 빈 본문에서 시작하면 첫 줄도 <p> 로 (맨 앞 줄이 문단 밖에 남아 목록이 <p> 안에 들어가는 문제 방지)
  $body.on('focus input', function () {
    if (!$.trim($body.text()) && !$body.find('img, hr, li').length && !$body.children('p').length) { body.innerHTML = '<p><br></p>'; placeCaret(body.firstChild); }
  });

  $body.on('paste', function (e) {
    var cd = e.originalEvent.clipboardData; if (!cd) return;
    var files = $.grep($.makeArray(cd.files || []), function (f) { return /^image\//.test(f.type); });
    e.preventDefault(); saveRange();
    if (files.length) { insertImages(files); return; }
    var html = cd.getData('text/html');
    if (html) {
      // 목록 · 제목 안에 붙이거나 코드 편집기에서 복사한 글은 블록을 풀어서 줄(<br>)로 넣는다
      var code = CA.isCodePaste(html), sel = window.getSelection(), at = sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
      var inList = at && $(at.nodeType === 1 ? at : at.parentNode).closest('li, h2, h3', body).length;
      document.execCommand('insertHTML', false, CA.sanitize(html, { inline: code || inList, code: code }));
      escapeStyle();
    }
    else document.execCommand('insertText', false, cd.getData('text/plain'));
    dirty = true;
  });
  // 끌어다 놓기
  $body.on('dragover', function (e) { e.preventDefault(); $body.addClass('is-drop'); })
       .on('dragleave drop', function () { $body.removeClass('is-drop'); })
       .on('drop', function (e) {
         var dt = e.originalEvent.dataTransfer; if (!dt || !dt.files.length) return;
         e.preventDefault();
         var x = e.originalEvent.clientX, y = e.originalEvent.clientY, r = null;
         if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y);
         else if (document.caretPositionFromPoint) { var cp = document.caretPositionFromPoint(x, y); if (cp) { r = document.createRange(); r.setStart(cp.offsetNode, cp.offset); } }
         if (r) savedRange = r;
         insertImages(dt.files);
       });

  // 취소 · 발행
  $('.js-editor-cancel').on('click', function () {
    if (dirty && !window.confirm('작성 중인 내용이 사라져요. 그만 쓸까요?')) return;
    closeEditor();
  });
  $('.js-editor-save').on('click', function () {
    if (!CA.requireAdmin()) return;
    var $msg = $('#editorMsg'), title = $.trim($('#editorTitle').val());
    var html = CA.sanitize(body.innerHTML).replace(/(<p><br><\/p>\s*)+$/i, '');
    var text = CA.textOf(html), hasImg = /<img/i.test(html);
    var urlRaw = $.trim($('#editorUrl').val()), url = CA.safeUrl(urlRaw);
    var file = $('#editorFile')[0].files[0], descIn = $.trim($('#editorDesc').val());
    if (!title) { $msg.text('제목을 입력하세요.'); $('#editorTitle').trigger('focus'); return; }
    if (!text && !hasImg) { $msg.text('본문을 입력하세요.'); body.focus(); return; }
    if (urlRaw && !url) { $msg.text('링크는 http:// 또는 https:// 로 시작해야 해요.'); $('#editorUrl').trigger('focus'); return; }
    if (file && file.size > CA.MAX_ATTACH) { $msg.text('첨부파일이 50MB를 넘어요. (' + CA.fmtSize(file.size) + ')'); return; }
    var preview = IS_CLASS ? $.trim($('#editorPreview').val()) : '';
    if (preview && /^\s*javascript:/i.test(preview)) { $msg.text('미리보기 주소를 확인하세요.'); return; }
    if (IS_CLASS && !/^\d{4}-\d{2}-\d{2}$/.test($('#editorDate').val())) { $msg.text('수업일을 선택하세요.'); $('#editorDate').trigger('focus'); return; }

    var aFile = IS_DRILL ? $('#editorAnswerFile')[0].files[0] : null;
    if (aFile && aFile.size > CA.MAX_ATTACH) { $msg.text('정답 파일이 50MB를 넘어요. (' + CA.fmtSize(aFile.size) + ')'); return; }
    var old = editing;
    var data = $.extend({}, old || {}, {
      id: old ? old.id : CA.uid(), cats: [$('input[name=ecat]:checked').val()], title: title, body: html, url: url,
      desc: descIn || (text.length > 110 ? text.slice(0, 110) + '…' : text), descManual: !!descIn,
      date: IS_CLASS ? $('#editorDate').val() : (old ? old.date : CA.today())
    });
    if (IS_CLASS) { data.cohort = $('#editorCohort').val(); data.preview = preview; }
    if (IS_DRILL) {
      delete data.answer;
    }
    if (CODE_PRE) {
      data[CODE_PRE + 'Html'] = $('#editorCodeHtml').val().replace(/\s+$/, '');
      data[CODE_PRE + 'Css'] = $('#editorCodeCss').val().replace(/\s+$/, '');
      data[CODE_PRE + 'Js'] = $('#editorCodeJs').val().replace(/\s+$/, '');
    }
    if (/<img/i.test(html)) delete data.thumb; // 본문에 사진이 있으면 첫 사진이 대표 이미지
    var $btn = $(this).prop('disabled', true);
    // 첨부파일은 IndexedDB 에 저장하고 글에는 'idb:키' 만 남긴다 (새 파일로 바꾸면 예전 파일은 지움)
    Promise.all([file ? CA.saveAttach(file) : null, aFile ? CA.saveAttach(aFile) : null]).then(function (r) {
      var fileUrl = r[0], aUrl = r[1];
      if (fileUrl) { if (old) CA.removeAttach(old.fileUrl); data.fileUrl = fileUrl; data.fileName = file.name; data.fileSize = file.size; }
      if (aUrl) { if (old) CA.removeAttach(old.answerUrl); data.answerUrl = aUrl; data.answerName = aFile.name; data.answerSize = aFile.size; }
      var list = all();
      if (old) list = $.map(list, function (x) { return x.id === old.id ? data : x; });
      else list.unshift(data);
      if (CA.store(KIND, list)) {
        dirty = false; editing = null; currentId = data.id;
        history.replaceState(null, '', urlOf(data.id));
        renderView(); window.scrollTo(0, 0);
        CA.toast(old ? '수정했어요.' : '발행했어요.');
      } else {
        $msg.text('저장하지 못했어요. 본문 사진 수를 줄이거나 다른 글의 사진을 정리해 주세요.');
        if (fileUrl) CA.removeAttach(fileUrl);
        if (aUrl) CA.removeAttach(aUrl);
      }
    }).catch(function () { $msg.text('첨부파일을 저장하지 못했어요. 브라우저 저장 공간이 부족하거나 시크릿 창일 수 있어요.'); })
      .then(function () { $btn.prop('disabled', false); });
  });

  /* =========================================================
   * 시작
   * ========================================================= */
  function needAdmin(fn) {
    if (CA.isAdmin()) { fn(); return; }
    wantEditor = fn;
    $view.html('<div class="container post__wrap post__empty"><h1 class="post__title">관리자만 글을 쓸 수 있어요</h1>' +
      '<p class="post__lead">관리자로 로그인하면 바로 글쓰기 화면이 열려요.</p><button type="button" class="btn btn--ink js-admin">관리자 로그인</button></div>');
    CA.openModal('loginModal');
  }
  $(document).on('ca:admin', function (e, on) {
    if (on && wantEditor) { var fn = wantEditor; wantEditor = null; fn(); return; }
    if (!on && !$editor.prop('hidden')) { dirty = false; editing = null; if (currentId) renderView(); else location.href = listUrl(); }
  });

  if (params.get('write')) {
    history.replaceState(null, '', PAGE + '?write=1');
    needAdmin(function () { openEditor(null, params.get('cat'), params.get('cohort')); });
  } else {
    renderView();
    if (params.get('edit') && find(currentId)) {
      history.replaceState(null, '', urlOf(currentId));
      needAdmin(function () { openEditor(find(currentId)); });
    }
  }
});
