/* =========================================================
 * CLASS ARCHIVE v2 — main.js (메인 화면)
 * 인트로 · 최근 자료 슬라이더 · 레퍼런스(관리자 추가 · 수정 · 삭제)
 * ========================================================= */
$(function () {
  'use strict';

  var CA = window.CA, $win = $(window), html = document.documentElement;

  /* =========================================================
   * HERO — 워드마크 맞춤 · 첫 접속 인트로
   * ========================================================= */
  var wm = document.getElementById('wordmark');
  $(wm).find('.wordmark__word').each(function () {
    var t = this.textContent; this.textContent = '';
    for (var i = 0; i < t.length; i++) { var s = document.createElement('span'); s.className = 'ch'; s.textContent = t[i]; this.appendChild(s); }
  });
  var $chars = $(wm).find('.ch, .sp'), cursor = wm.querySelector('.wordmark__cursor');

  function fitWordmark() {
    var box = wm.parentNode, cs = getComputedStyle(box);
    var target = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    wm.style.fontSize = '100px'; wm.style.display = 'inline-block';
    var w = wm.getBoundingClientRect().width;
    wm.style.display = '';
    wm.style.fontSize = (100 * target / w * 0.995) + 'px';
  }

  var heroTitle = document.getElementById('heroTitle');
  CA.splitWords(heroTitle, 0.1);

  function fontsReady() {
    var t = new Promise(function (r) { setTimeout(r, 1500); });
    return document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, t]) : t;
  }

  var introRunning = false;
  fontsReady().then(function () {
    fitWordmark();
    if (html.classList.contains('is-intro')) playIntro();
    else { cursor.classList.add('is-blink'); requestAnimationFrame(function () { heroTitle.classList.add('is-written'); }); }
  });
  var rt; $win.on('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!introRunning) fitWordmark(); }, 120); });

  function playIntro() {
    introRunning = true;
    var skipped = false, running = [];
    var wait = function (ms) { return skipped ? Promise.resolve() : new Promise(function (r) { setTimeout(r, ms); }); };
    var anim = function (el, kf, opt) {
      var a = el.animate(kf, $.extend({ fill: 'both' }, opt));
      running.push(a); if (skipped) a.finish();
      return a.finished.catch(function () {});
    };
    function skip() { skipped = true; running.forEach(function (a) { try { a.finish(); } catch (e) {} }); }
    $('.js-intro-skip').one('click', skip);
    $(document).one('keydown.intro', skip);
    if (document.visibilityState === 'hidden') skip();
    var guard = setTimeout(skip, 6000);

    window.scrollTo(0, 0);
    var r = wm.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    var s = (vw < 768 ? 0.84 : 0.5) * vw / r.width;
    var dx = vw / 2 - (r.left + r.width / 2), dy = vh / 2 - (r.top + r.height / 2);
    var from = 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')';
    wm.style.transform = from;
    $chars.css('display', 'none');
    wm.classList.add('is-staged');

    anim(cursor, [
      { transform: 'translateY(' + (-0.62 * vh / s) + 'px) rotate(-90deg)' },
      { transform: 'none' }
    ], { duration: 800, easing: 'cubic-bezier(.34,1.56,.64,1)' })
    .then(function () { return wait(180); })
    .then(function () {
      var seq = Promise.resolve();
      $chars.each(function () {
        var el = this;
        seq = seq.then(function () {
          el.style.display = 'inline-block';
          if (el.classList.contains('ch')) anim(el, [{ opacity: 0, transform: 'translateY(35%)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.1,1)' });
          return wait(el.classList.contains('sp') ? 120 : 62);
        });
      });
      return seq;
    })
    .then(function () { cursor.classList.add('is-blink'); return wait(420); })
    .then(function () {
      wm.style.transform = '';
      return anim(wm, [{ transform: from }, { transform: 'none' }], { duration: 1050, easing: 'cubic-bezier(.7,0,.2,1)' });
    })
    .then(function () {
      clearTimeout(guard);
      html.classList.remove('is-intro');
      heroTitle.classList.add('is-written');
      try { sessionStorage.setItem('ca_intro', '1'); } catch (e) {}
      $(document).off('keydown.intro');
      setTimeout(function () {
        running.forEach(function (a) { try { a.cancel(); } catch (e) {} });
        $chars.css('display', ''); wm.classList.remove('is-staged');
        introRunning = false; fitWordmark();
      }, 60);
    });
  }

  /* ---------- 숫자 (내 기수 수업자료 · 오픈 자료 · 레퍼런스) ---------- */
  var myCohort = CA.currentCohort();
  // 잠긴 기수의 수업자료는 메인에도 드러내지 않는다
  function myPosts() { return CA.isUnlocked(myCohort) ? $.grep(CA.posts(), function (p) { return p.cohort === myCohort; }) : []; }
  function renderCounts() {
    var open = CA.isUnlocked(myCohort), c = myPosts().length, o = CA.openPosts().length;
    $('#statFiles, #tileFiles').text(open ? c : '–');
    $('#tileCohort').text(' · ' + CA.cohortName(myCohort) + (open ? '' : ' 잠김'));
    $('#statOpen, #tileOpen').text(o);
    $('#tileRefs').text(CA.refs().length);
  }

  /* =========================================================
   * 최근 수업자료 (리스트, 내 기수 5개) · 최근 오픈 자료 (갤러리 8개)
   * ========================================================= */
  function noAdmin(html) { return html.replace(/<div class="admin-actions admin-only">[\s\S]*?<\/div>/, ''); }
  function renderLatest() {
    var name = CA.cohortName(myCohort);
    $('#latestCohort').text(name);
    if (!CA.isUnlocked(myCohort)) {
      $('#latestClassList').html('<li class="lockbox lockbox--sm"><span class="lockbox__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>' +
        '<h3 class="lockbox__title">' + CA.esc(name) + ' 수업자료는 비밀번호가 필요해요</h3>' +
        '<p class="lockbox__desc">수업자료 페이지에서 기수 비밀번호를 입력하면 여기에도 최근 자료가 보여요.</p>' +
        '<a href="archive.html" class="btn btn--ink" style="margin-top:24px">비밀번호 입력하러 가기 <span class="arr" aria-hidden="true">→</span></a></li>');
    } else {
      var cls = myPosts().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }).slice(0, 5);
      $('#latestClassList').html(cls.length ? $.map(cls, function (p, i) { return noAdmin(CA.rowHtml(p, i)); }).join('')
        : '<li class="flist__empty">아직 올라온 ' + CA.esc(name) + ' 수업자료가 없어요.</li>');
    }
    var opn = CA.openPosts().slice(0, 8);
    $('#latestOpenList').html(opn.length ? $.map(opn, function (p) { return noAdmin(CA.cardHtml(p)); }).join('')
      : '<li class="ggrid__empty">아직 올라온 오픈 자료가 없어요.</li>');
  }
  // 수업자료 미리보기
  $('#latestClassList').on('click', '.js-preview', function () {
    var id = $(this).data('id'), p = $.grep(CA.posts(), function (x) { return x.id === id; })[0];
    if (!p) return;
    if (p.preview) { window.open(p.preview, '_blank', 'noopener'); return; }
    fetch(p.fileUrl).then(function (r) { return r.text(); }).then(function (txt) {
      window.open(URL.createObjectURL(new Blob([txt], { type: 'text/html' })), '_blank', 'noopener');
    });
  });

  /* =========================================================
   * 레퍼런스 — 목록 + 관리자 추가 · 수정 · 삭제
   * ========================================================= */
  var refFilter = 'all';
  function renderRefs() {
    var list = $.grep(CA.refs(), function (r) { return refFilter === 'all' || r.cat === refFilter; });
    $('#refList').html(list.length ? $.map(list, function (r, i) {
      var url = CA.safeUrl(r.url), host = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      return '<li class="rrow">' +
        '<a href="' + CA.esc(url || '#') + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="rrow__no">' + CA.pad(i + 1) + '</span>' +
          '<span class="rrow__name">' + CA.esc(r.name) + '<small>' + CA.esc(host) + '</small></span>' +
          '<span class="rrow__memo"><span>' + CA.esc(r.memo) + '</span></span>' +
          '<span class="rrow__cat">' + CA.esc(r.cat) + '</span>' +
          '<span class="rrow__ext" aria-hidden="true">↗</span><span class="sr-only">(새 창)</span>' +
        '</a>' +
        '<div class="admin-actions admin-only">' +
          '<button type="button" class="abtn js-ref-edit" data-id="' + CA.esc(r.id) + '">수정</button>' +
          '<button type="button" class="abtn abtn--del js-ref-del" data-id="' + CA.esc(r.id) + '">삭제</button>' +
        '</div>' +
      '</li>';
    }).join('') : '<li class="refs__empty">등록된 레퍼런스가 없어요.</li>');
  }
  $('#refTabs').on('click', '.tab', function () {
    refFilter = $(this).data('filter');
    $(this).addClass('is-active').attr('aria-selected', true).siblings().removeClass('is-active').attr('aria-selected', false);
    renderRefs();
  });

  var $refForm = $('#refForm');
  function openRef(r) {
    $refForm[0].reset(); $('#refMsg').text('');
    $refForm.find('[name=id]').val(r ? r.id : '');
    if (r) {
      $refForm.find('[name=cat][value="' + r.cat + '"]').prop('checked', true);
      $refForm.find('[name=name]').val(r.name);
      $refForm.find('[name=url]').val(r.url);
      $refForm.find('[name=memo]').val(r.memo);
    }
    $('#refModalTitle').html('레퍼런스 <strong>' + (r ? '수정' : '추가') + '</strong>');
    CA.openModal('refModal');
  }
  $('.js-ref-new').on('click', function () { if (CA.requireAdmin()) openRef(null); });
  $('#refList').on('click', '.js-ref-edit', function () {
    if (!CA.requireAdmin()) return;
    var id = $(this).data('id');
    openRef($.grep(CA.refs(), function (r) { return r.id === id; })[0]);
  });
  $('#refList').on('click', '.js-ref-del', function () {
    if (!CA.requireAdmin()) return;
    var id = $(this).data('id'), refs = CA.refs();
    var r = $.grep(refs, function (x) { return x.id === id; })[0];
    if (!r || !window.confirm('"' + r.name + '" 레퍼런스를 삭제할까요?')) return;
    if (CA.save('ca2_refs', $.grep(refs, function (x) { return x.id !== id; }))) { renderRefs(); renderCounts(); CA.toast('삭제했어요.'); }
  });
  $refForm.on('submit', function (e) {
    e.preventDefault();
    if (!CA.requireAdmin()) return;
    var $f = $(this), fv = function (n) { return $f.find('[name=' + n + ']'); };
    var name = $.trim(fv('name').val()), url = CA.safeUrl(fv('url').val());
    if (!name) { $('#refMsg').text('이름을 입력하세요.'); fv('name').trigger('focus'); return; }
    if (!url) { $('#refMsg').text('주소는 http:// 또는 https:// 로 시작해야 해요.'); fv('url').trigger('focus'); return; }
    var refs = CA.refs(), id = fv('id').val();
    var data = { id: id || CA.uid(), cat: $f.find('[name=cat]:checked').val(), name: name, url: url, memo: $.trim(fv('memo').val()) };
    if (id) refs = $.map(refs, function (x) { return x.id === id ? data : x; });
    else refs.unshift(data);
    if (CA.save('ca2_refs', refs)) {
      CA.closeModal($('#refModal')); renderRefs(); renderCounts();
      CA.toast(id ? '수정했어요.' : '추가했어요.');
    }
  });

  renderCounts(); renderLatest(); renderRefs();
  $(document).on('ca:admin', function () { renderCounts(); renderLatest(); });
});
