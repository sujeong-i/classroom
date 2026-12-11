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
  var CATS = IS_CLASS ? CA.CLASS_CATS : IS_DRILL ? CA.DRILL_CATS : CA.OPEN_CATS;
  var LIST_NAME = IS_CLASS ? '수업자료' : IS_DRILL ? '연습문제' : '오픈 자료';
  var PAGE = IS_CLASS ? 'lesson.html' : IS_DRILL ? 'problem.html' : 'post.html';
  function urlOf(id) { return PAGE + '?id=' + encodeURIComponent(id); }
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
    var canPreview = IS_CLASS && (!!p.preview || /\.html?$/i.test(p.fileName || '') && /^data:/.test(p.fileUrl || ''));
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
      (link ? '<a class="post__ext" href="' + CA.esc(link) + '" target="_blank" rel="noopener noreferrer"><span>원문 · 참고 링크</span><b>' + CA.esc(CA.host(link)) + '</b><i aria-hidden="true">↗</i><span class="sr-only">(새 창)</span></a>' : '') +
      (canPreview ? '<button type="button" class="post__ext js-preview"><span>결과 미리보기</span><b>예제 화면을 새 창으로 열어요</b><i aria-hidden="true">↗</i></button>' : '') +
      (p.fileUrl ? '<a class="post__ext post__ext--file" href="' + CA.esc(p.fileUrl) + '" download="' + CA.esc(p.fileName) + '"><span>' + (IS_DRILL ? '문제 파일' : '첨부파일') + '</span><b>' + CA.esc(p.fileName) + ' · ' + CA.fmtSize(p.fileSize) + '</b><i aria-hidden="true">↓</i></a>' : '') +
      (IS_DRILL && (p.answer || p.answerUrl) ? answerHtml(p) : '') +
      '<nav class="post__nav" aria-label="다른 글">' + navItem(older, '이전 글', 'is-prev') +
        '<a class="btn btn--line post__list" href="' + listUrl(p) + '">목록</a>' + navItem(newer, '다음 글', 'is-next') + '</nav>' +
    '</div>');
  }

  // 연습문제 정답 (접어 두고 [정답 보기]로 펼침)
  function answerHtml(p) {
    return '<section class="answer" aria-label="정답">' +
      '<button type="button" class="answer__toggle js-answer" aria-expanded="false" aria-controls="answerBody">' +
        '<span class="answer__q">먼저 스스로 풀어 보셨나요?</span><b>정답 보기</b><i aria-hidden="true">+</i></button>' +
      '<div class="answer__body" id="answerBody" hidden>' +
        (p.answer ? '<pre class="answer__text"><code>' + CA.esc(p.answer) + '</code></pre>' : '') +
        (p.answerUrl ? '<a class="post__ext post__ext--file" href="' + CA.esc(p.answerUrl) + '" download="' + CA.esc(p.answerName) + '"><span>정답 파일</span><b>' + CA.esc(p.answerName) + ' · ' + CA.fmtSize(p.answerSize) + '</b><i aria-hidden="true">↓</i></a>' : '') +
      '</div></section>';
  }
  $view.on('click', '.js-answer', function () {
    var open = $(this).attr('aria-expanded') !== 'true';
    $(this).attr('aria-expanded', open).find('b').text(open ? '정답 접기' : '정답 보기').end().find('i').text(open ? '−' : '+');
    $('#answerBody').prop('hidden', !open);
  });
  $view.on('click', '.js-edit', function () { if (CA.requireAdmin()) openEditor(find(currentId)); });
  $view.on('click', '.js-del', function () {
    if (!CA.requireAdmin()) return;
    var p = find(currentId);
    if (!p || !window.confirm('"' + p.title + '" 글을 삭제할까요?\n삭제하면 되돌릴 수 없어요.')) return;
    if (CA.save(KEY, $.grep(all(), function (x) { return x.id !== p.id; }))) location.href = listUrl(p);
  });
  // 결과 미리보기 (수업자료)
  $view.on('click', '.js-preview', function () {
    var p = find(currentId); if (!p) return;
    if (p.preview) { window.open(p.preview, '_blank', 'noopener'); return; }
    fetch(p.fileUrl).then(function (r) { return r.text(); }).then(function (txt) {
      window.open(URL.createObjectURL(new Blob([txt], { type: 'text/html' })), '_blank', 'noopener');
    });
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
    if (IS_DRILL) {
      $('#editorAnswer').val(p ? p.answer || '' : '');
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

  // 툴바
  $('.ebar').on('mousedown', 'button', function (e) { e.preventDefault(); });
  $('.ebar').on('click', 'button[data-cmd]', function () {
    var cmd = $(this).data('cmd'), val = $(this).data('val') || null;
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
  $body.on('paste', function (e) {
    var cd = e.originalEvent.clipboardData; if (!cd) return;
    var files = $.grep($.makeArray(cd.files || []), function (f) { return /^image\//.test(f.type); });
    e.preventDefault(); saveRange();
    if (files.length) { insertImages(files); return; }
    var html = cd.getData('text/html');
    if (html) document.execCommand('insertHTML', false, CA.sanitize(html));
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
    if (file && file.size > CA.MAX_FILE) { $msg.text('첨부파일이 3MB를 넘어요. (' + CA.fmtSize(file.size) + ')'); return; }
    var preview = IS_CLASS ? $.trim($('#editorPreview').val()) : '';
    if (preview && /^\s*javascript:/i.test(preview)) { $msg.text('미리보기 주소를 확인하세요.'); return; }
    if (IS_CLASS && !/^\d{4}-\d{2}-\d{2}$/.test($('#editorDate').val())) { $msg.text('수업일을 선택하세요.'); $('#editorDate').trigger('focus'); return; }

    var aFile = IS_DRILL ? $('#editorAnswerFile')[0].files[0] : null;
    if (aFile && aFile.size > CA.MAX_FILE) { $msg.text('정답 파일이 3MB를 넘어요. (' + CA.fmtSize(aFile.size) + ')'); return; }
    var old = editing;
    var data = $.extend({}, old || {}, {
      id: old ? old.id : CA.uid(), cats: [$('input[name=ecat]:checked').val()], title: title, body: html, url: url,
      desc: descIn || (text.length > 110 ? text.slice(0, 110) + '…' : text), descManual: !!descIn,
      date: IS_CLASS ? $('#editorDate').val() : (old ? old.date : CA.today())
    });
    if (IS_CLASS) { data.cohort = $('#editorCohort').val(); data.preview = preview; }
    if (IS_DRILL) data.answer = $('#editorAnswer').val().replace(/\s+$/, '');
    if (/<img/i.test(html)) delete data.thumb; // 본문에 사진이 있으면 첫 사진이 대표 이미지
    var $btn = $(this).prop('disabled', true);
    $.when(file ? CA.readFile(file) : null, aFile ? CA.readFile(aFile) : null).done(function (fileUrl, aUrl) {
      if (fileUrl) { data.fileUrl = fileUrl; data.fileName = file.name; data.fileSize = file.size; }
      if (aUrl) { data.answerUrl = aUrl; data.answerName = aFile.name; data.answerSize = aFile.size; }
      var list = all();
      if (old) list = $.map(list, function (x) { return x.id === old.id ? data : x; });
      else list.unshift(data);
      if (CA.save(KEY, list)) {
        dirty = false; editing = null; currentId = data.id;
        history.replaceState(null, '', urlOf(data.id));
        renderView(); window.scrollTo(0, 0);
        CA.toast(old ? '수정했어요.' : '발행했어요.');
      } else {
        $msg.text('저장하지 못했어요. 사진 수를 줄이거나 다른 글의 사진을 정리해 주세요.');
      }
    }).fail(function () { $msg.text('첨부파일을 읽지 못했어요.'); })
      .always(function () { $btn.prop('disabled', false); });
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
