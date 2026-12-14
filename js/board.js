/* =========================================================
 * CLASS ARCHIVE v2 — board.js
 * 자료 리스트 페이지 공용
 *   archive.html  <body data-board="class">  수업자료실 (기수별)
 *   library.html  <body data-board="open">   오픈 자료실 (누구나)
 * 분류 · 검색 · 미리보기 · 다운로드 + 관리자 글쓰기 · 수정 · 삭제 (+ 기수 관리)
 * ========================================================= */
$(function () {
  'use strict';

  var CA = window.CA;
  var KIND = $('body').data('board');            // class | open | drill
  var isClass = KIND === 'class', isDrill = KIND === 'drill';
  var KEY = isClass ? 'ca2_posts' : isDrill ? 'ca2_drill' : 'ca2_open';
  var KIND = isClass ? 'posts' : isDrill ? 'drills' : 'open';   // CA.store 에 넘기는 목록 이름
  var getAll = isClass ? CA.posts : isDrill ? CA.drills : CA.openPosts;
  var CATS = isClass ? CA.CLASS_CATS : isDrill ? CA.DRILL_CATS : CA.OPEN_CATS;
  var DRILL_ROW = { url: CA.problemUrl, dlabel: '등록일', none: '문제 파일 없음' };

  var $list = $('#fileList'), $q = $('#q');
  var params = new URLSearchParams(location.search);
  var cat = $.inArray(params.get('cat'), CATS) > -1 ? params.get('cat') : 'all';
  var cohort = isClass ? CA.currentCohort(params.get('cohort')) : null;

  function inScope(p) { return !isClass || p.cohort === cohort; }
  // 수업자료는 수업일 최신순
  function sorted(list) { return isClass ? list.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }) : list; }
  function matches(p, q) {
    if (!q) return true;
    return ((p.title || '') + ' ' + (p.desc || '') + ' ' + (p.fileName || '') + ' ' + (p.url || '')).toLowerCase().indexOf(q) > -1;
  }
  function setUrl() {
    var u = new URL(location.href);
    u.searchParams.delete('write');
    cat === 'all' ? u.searchParams.delete('cat') : u.searchParams.set('cat', cat);
    if (isClass) u.searchParams.set('cohort', cohort);
    history.replaceState(null, '', u.pathname + u.search + location.hash);
  }

  /* ---------- 기수 선택 · 비밀번호 (수업자료실) ---------- */
  var LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function renderCohorts() {
    if (!isClass) return;
    var posts = CA.posts();
    $('#cohortList').html($.map(CA.cohorts(), function (c) {
      var on = c.id === cohort, open = CA.isUnlocked(c.id);
      var n = $.grep(posts, function (p) { return p.cohort === c.id; }).length;
      return '<div class="cchip' + (on ? ' is-active' : '') + (open ? '' : ' is-locked') + '">' +
        '<button type="button" class="cchip__btn" data-id="' + CA.esc(c.id) + '" aria-pressed="' + on + '">' +
          (open ? '' : '<span class="cchip__lock">' + LOCK_SVG + '<span class="sr-only">잠김</span></span>') +
          CA.esc(c.name) + (open ? '<small>' + n + '</small>' : '') +
        '</button>' +
        '<button type="button" class="cchip__edit admin-only" data-id="' + CA.esc(c.id) + '" aria-label="' + CA.esc(c.name) + ' 이름 · 비밀번호 변경">✎</button>' +
        '<button type="button" class="cchip__del admin-only" data-id="' + CA.esc(c.id) + '" aria-label="' + CA.esc(c.name) + ' 삭제">×</button>' +
      '</div>';
    }).join(''));
    $('#cohortNow').text(CA.cohortName(cohort));
    // 학생이 연 기수는 공용 PC 를 위해 다시 잠글 수 있게
    $('.js-cohort-lock').prop('hidden', CA.isAdmin() || !CA.isUnlocked(cohort));
  }
  $('#cohortList').on('click', '.cchip__btn', function () {
    cohort = CA.currentCohort($(this).data('id')); setUrl(); renderCohorts(); render();
  });
  $('.js-cohort-lock').on('click', function () {
    CA.lock(cohort); renderCohorts(); render(); CA.toast(CA.cohortName(cohort) + '을(를) 잠갔어요.');
  });
  $('#cohortList').on('click', '.cchip__del', function () {
    if (!CA.requireAdmin()) return;
    var id = $(this).data('id'), list = CA.cohorts(), name = CA.cohortName(id);
    if (list.length < 2) { CA.toast('기수는 하나 이상 있어야 해요.'); return; }
    if ($.grep(CA.posts(), function (p) { return p.cohort === id; }).length) { CA.toast(name + '에 자료가 있어서 삭제할 수 없어요. 자료를 먼저 지워 주세요.'); return; }
    if (!window.confirm(name + '을(를) 삭제할까요?')) return;
    if (CA.store('cohorts', $.grep(list, function (c) { return c.id !== id; }))) {
      if (cohort === id) cohort = CA.currentCohort();
      setUrl(); renderCohorts(); render(); CA.toast('삭제했어요.');
    }
  });

  // 기수 추가 · 수정 (이름 + 비밀번호)
  var $cf = $('#cohortForm'), cfv = function (n) { return $cf.find('[name=' + n + ']'); };
  function openCohort(c) {
    $cf[0].reset(); $('#cohortMsg').text('');
    cfv('cid').val(c ? c.id : '');
    cfv('cname').val(c ? c.name : '');
    cfv('cpw').attr('placeholder', c ? '바꾸지 않으려면 비워 두세요' : '4자 이상');
    $('#cohortTitle').html('기수 <strong>' + (c ? '수정' : '추가') + '</strong>');
    $('#cohortHint').text(c ? '비밀번호를 바꾸면 이 기수 학생들은 새 비밀번호로 다시 열어야 해요.' : '학생들에게 알려 줄 이 기수 전용 비밀번호예요.');
    CA.openModal('cohortModal');
  }
  $('.js-cohort-new').on('click', function () { if (CA.requireAdmin()) openCohort(null); });
  $('#cohortList').on('click', '.cchip__edit', function () { if (CA.requireAdmin()) openCohort(CA.cohort($(this).data('id'))); });
  $cf.on('submit', function (e) {
    e.preventDefault();
    if (!CA.requireAdmin()) return;
    var $msg = $('#cohortMsg'), id = cfv('cid').val(), list = CA.cohorts();
    var name = $.trim(cfv('cname').val()), pw = cfv('cpw').val(), pw2 = cfv('cpw2').val();
    if (!name) { $msg.text('기수 이름을 입력하세요.'); return; }
    if ($.grep(list, function (c) { return c.name === name && c.id !== id; }).length) { $msg.text('이미 있는 기수예요.'); return; }
    if (!id || pw) {
      if (pw.length < 4) { $msg.text('비밀번호는 4자 이상으로 정해 주세요.'); cfv('cpw').trigger('focus'); return; }
      if (pw !== pw2) { $msg.text('비밀번호 확인이 맞지 않아요.'); cfv('cpw2').trigger('focus'); return; }
    }
    var newId = id || 'c' + Date.now().toString(36);
    (pw ? CA.hashPw(newId, pw) : Promise.resolve(null)).then(function (hash) {
      if (id) {
        list = $.map(list, function (c) { if (c.id === id) { c.name = name; if (hash) c.pwHash = hash; } return c; });
      } else {
        list.push({ id: newId, name: name, pwHash: hash });
      }
      if (CA.store('cohorts', list)) {
        CA.closeModal($('#cohortModal'));
        cohort = CA.currentCohort(newId); setUrl(); renderCohorts(); render();
        CA.toast(id ? name + ' 정보를 바꿨어요.' : name + '을(를) 추가했어요.');
      }
    });
  });

  // 잠긴 기수: 비밀번호 입력
  function lockHtml() {
    var c = CA.cohort(cohort), name = CA.esc(c ? c.name : '');
    if (!c || !c.pwHash) {
      return '<li class="lockbox"><span class="lockbox__icon">' + LOCK_SVG + '</span><h2 class="lockbox__title">' + name + ' 자료는 아직 열 수 없어요</h2>' +
        '<p class="lockbox__desc">관리자가 이 기수의 비밀번호를 아직 정하지 않았어요.</p></li>';
    }
    return '<li class="lockbox"><span class="lockbox__icon">' + LOCK_SVG + '</span>' +
      '<h2 class="lockbox__title">' + name + ' 자료는 비밀번호가 필요해요</h2>' +
      '<p class="lockbox__desc">강사에게 받은 ' + name + ' 비밀번호를 입력하세요. 한 번 열면 이 브라우저에서는 다시 묻지 않아요.</p>' +
      '<form class="lockbox__form" id="unlockForm" novalidate>' +
        '<label for="cohortPw" class="sr-only">' + name + ' 비밀번호</label>' +
        '<input type="password" id="cohortPw" class="modal__input" placeholder="Password" autocomplete="off">' +
        '<button type="submit" class="btn btn--ink">열기</button>' +
      '</form>' +
      '<p class="modal__msg" id="unlockMsg" role="alert"></p></li>';
  }
  $list.on('submit', '#unlockForm', function (e) {
    e.preventDefault();
    var $pw = $('#cohortPw');
    CA.unlock(cohort, $pw.val()).then(function (ok) {
      if (ok) { renderCohorts(); render(); CA.toast(CA.cohortName(cohort) + ' 자료를 열었어요.'); return; }
      $pw.removeClass('is-error'); void $pw[0].offsetWidth; $pw.addClass('is-error').val('').trigger('focus');
      $('#unlockMsg').text('비밀번호가 맞지 않아요.');
    });
  });
  // 관리자 로그인 · 로그아웃 시 다시 그리기
  $(document).on('ca:admin', function () { renderCohorts(); render(); });

  /* ---------- 리스트 ---------- */
  function render() {
    var locked = isClass && !CA.isUnlocked(cohort);
    $('.flist__head, .filter-bar').toggleClass('is-locked', locked);
    $q.prop('disabled', locked);
    if (locked) {
      $list.html(lockHtml()); $('#fileCount').text(0); $('#catTabs .count').text('');
      setTimeout(function () { var el = document.getElementById('cohortPw'); if (el) el.focus({ preventScroll: true }); }, 0);
      return;
    }
    var posts = sorted($.grep(getAll(), inScope)), q = $.trim($q.val()).toLowerCase();
    var items = $.grep(posts, function (p) { return CA.hasCat(p, cat) && matches(p, q); });
    var render1 = isDrill ? function (p, i) { return CA.rowHtml(p, i, DRILL_ROW, items.length); }
      : isClass ? function (p, i) { return CA.rowHtml(p, i, null, items.length); } : CA.cardHtml;
    $list.html(items.length ? $.map(items, render1).join('') :
      '<li class="' + (isClass || isDrill ? 'flist__empty' : 'ggrid__empty') + '">' + (q ? '"' + CA.esc(q) + '" 검색 결과가 없어요.' : '아직 올라온 자료가 없어요.') + '</li>');
    $('#fileCount').text(items.length);
    $('#catTabs .tab').each(function () {
      var c = $(this).data('cat');
      $(this).toggleClass('is-active', c === cat).attr('aria-selected', c === cat)
        .find('.count').text($.grep(posts, function (p) { return CA.hasCat(p, c) && matches(p, q); }).length);
    });
  }
  $('#catTabs').on('click', '.tab', function () { cat = $(this).data('cat'); setUrl(); render(); });
  var qt; $q.on('input', function () { clearTimeout(qt); qt = setTimeout(render, 150); });

  function find(id) { return $.grep(getAll(), function (p) { return p.id === id; })[0]; }

  // 미리보기: 주소가 있으면 새 창, 관리자가 올린 html 파일이면 Blob 으로 열기
  $list.on('click', '.js-preview', function () {
    var p = find($(this).data('id')); if (!p) return;
    if (p.preview) { window.open(p.preview, '_blank', 'noopener'); return; }
    CA.previewFile(p.fileUrl);
  });

  /* =========================================================
   * 관리자: 글쓰기 · 수정 · 삭제
   * ========================================================= */
  var $form = $('#postForm'), fv = function (n) { return $form.find('[name=' + n + ']'); };
  var FILE_HINT = $('#fileHint').text();

  function openPost(p) {
    $form[0].reset(); $('#postMsg').text('');
    fv('id').val(p ? p.id : '');
    if (isClass) {
      fv('cdate').val(CA.today());
      fv('cohort').html($.map(CA.cohorts(), function (c) { return '<option value="' + CA.esc(c.id) + '">' + CA.esc(c.name) + '</option>'; }).join(''))
        .val(p ? p.cohort : cohort);
    } else if (cat !== 'all') {
      fv('cats').val([cat]);
    }
    if (p) {
      fv('cats').each(function () { this.checked = $.inArray(this.value, p.cats || []) > -1; });
      fv('cdate').val(p.date);
      fv('title').val(p.title); fv('desc').val(p.desc); fv('glyph').val(p.glyph); fv('preview').val(p.preview); fv('url').val(p.url);
      $('#fileHint').text(p.fileName ? '지금 파일: ' + p.fileName + ' — 새 파일을 고르면 바뀌어요.' : FILE_HINT);
    } else {
      $('#fileHint').text(FILE_HINT);
    }
    $('#postModalTitle').html('자료 <strong>' + (p ? '수정' : '올리기') + '</strong>');
    CA.openModal('postModal');
  }

  $('.js-post-new').on('click', function () { if (CA.requireAdmin()) openPost(null); });
  $('.js-lesson-new').on('click', function (e) {
    e.preventDefault();
    if (CA.requireAdmin()) location.href = 'lesson.html?write=1&cohort=' + encodeURIComponent(cohort) + (cat !== 'all' ? '&cat=' + cat : '');
  });
  $('.js-drill-new').on('click', function (e) {
    e.preventDefault();
    if (CA.requireAdmin()) location.href = 'problem.html?write=1' + (cat !== 'all' ? '&cat=' + cat : '');
  });
  $('.js-blog-new').on('click', function (e) {
    e.preventDefault();
    if (CA.requireAdmin()) location.href = 'post.html?write=1' + (cat !== 'all' ? '&cat=' + cat : '');
  });
  $list.on('click', '.js-post-edit', function () { if (CA.requireAdmin()) openPost(find($(this).data('id'))); });
  $list.on('click', '.js-post-del', function () {
    if (!CA.requireAdmin()) return;
    var id = $(this).data('id'), p = find(id);
    if (!p || !window.confirm('"' + p.title + '" 자료를 삭제할까요?\n삭제하면 되돌릴 수 없어요.')) return;
    if (CA.store(KIND, $.grep(getAll(), function (x) { return x.id !== id; }))) { renderCohorts(); render(); CA.toast('삭제했어요.'); }
  });

  $form.on('submit', function (e) {
    e.preventDefault();
    if (!CA.requireAdmin()) return;
    var $msg = $('#postMsg');
    var cats = fv('cats').filter(':checked').map(function () { return this.value; }).get();
    var title = $.trim(fv('title').val()), id = fv('id').val();
    var file = fv('file')[0].files[0], thumb = fv('thumb').length ? fv('thumb')[0].files[0] : null;
    var preview = $.trim(fv('preview').val() || ''), urlRaw = $.trim(fv('url').val() || ''), url = CA.safeUrl(urlRaw);
    if (!cats.length) { $msg.text('분류를 고르세요.'); return; }
    if (!title) { $msg.text('제목을 입력하세요.'); fv('title').trigger('focus'); return; }
    if (urlRaw && !url) { $msg.text('링크는 http:// 또는 https:// 로 시작해야 해요.'); fv('url').trigger('focus'); return; }
    if (preview && /^\s*javascript:/i.test(preview)) { $msg.text('미리보기 주소를 확인하세요.'); return; }
    if (file && file.size > CA.MAX_ATTACH) { $msg.text('첨부파일이 50MB를 넘어요. (' + CA.fmtSize(file.size) + ')'); return; }

    var old = id ? find(id) : null;
    var data = $.extend({}, old || {}, {
      id: id || CA.uid(), cats: cats, title: title, desc: $.trim(fv('desc').val()),
      glyph: $.trim(fv('glyph').val() || ''), preview: preview, url: url, date: old ? old.date : CA.today()
    });
    if (isClass) {
      data.cohort = fv('cohort').val();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fv('cdate').val())) { $msg.text('수업일을 선택하세요.'); fv('cdate').trigger('focus'); return; }
      data.date = fv('cdate').val();
    }
    $('#postSubmit').prop('disabled', true).text('저장 중…');

    $.when(file ? CA.saveAttach(file) : null, thumb ? CA.resizeImage(thumb) : null).done(function (fileUrl, thumbUrl) {
      if (fileUrl) { if (old) CA.removeAttach(old.fileUrl); data.fileUrl = fileUrl; data.fileName = file.name; data.fileSize = file.size; }
      if (thumbUrl) data.thumb = thumbUrl;
      var posts = getAll();
      if (old) posts = $.map(posts, function (x) { return x.id === id ? data : x; });
      else posts.unshift(data);
      if (CA.store(KIND, posts)) {
        CA.closeModal($('#postModal'));
        if (isClass && data.cohort !== cohort) { cohort = CA.currentCohort(data.cohort); setUrl(); }
        renderCohorts(); render(); CA.toast(old ? '수정했어요.' : '올렸어요.');
        if (!old) setTimeout(function () { var el = document.getElementById(data.id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
      }
    }).fail(function () { $msg.text('파일을 읽지 못했어요. 다시 시도해 주세요.'); })
      .always(function () { $('#postSubmit').prop('disabled', false).text('저장'); });
  });

  /* ---------- 시작 ---------- */
  renderCohorts(); render();
  if (params.get('write')) { location.replace(isClass ? 'lesson.html?write=1&cohort=' + encodeURIComponent(cohort) : isDrill ? 'problem.html?write=1' : 'post.html?write=1'); return; }
  if (params.get('write')) {
    params.delete('write'); setUrl();
    if (CA.requireAdmin()) openPost(null);
  }
  if (location.hash) {
    var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) setTimeout(function () { el.scrollIntoView({ block: 'center' }); }, 300);
  }
});
