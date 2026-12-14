/* =========================================================
 * CLASS ARCHIVE v2 — publish.js
 * 관리자가 [발행]하면 글 · 사진 · 첨부파일을 GitHub 저장소에 저장한다.
 *   data/content.js        모든 글 목록 (window.SITE_CONTENT) — 사이트가 읽어서 보여 준다
 *   uploads/<종류>/<글id>/  본문 사진 · 첨부파일
 * 저장은 GitHub API 로 커밋 1개를 만든다. GitHub Pages 가 1~2분 뒤 사이트에 반영한다.
 *
 * ⚠ 토큰(열쇠)은 이 브라우저(localStorage 'ca2_gh')에만 저장한다. 코드 · 저장소에 넣지 않는다.
 *   토큰 권한은 이 저장소 하나 + Contents(Read and write) 로만 만든다.
 * ========================================================= */
(function ($) {
  'use strict';
  var CA = window.CA;
  var GH = CA.gh = {};
  var CONTENT_PATH = 'data/content.js';
  var KINDS = ['posts', 'open', 'drills', 'cohorts', 'refs'];
  var LABEL = { posts: '수업자료', open: '오픈 자료', drills: '연습문제', cohorts: '기수', refs: '추천 사이트' };

  /* ---------- 설정 ---------- */
  // 주소가 아이디.github.io/저장소/ 이면 그 저장소, 아니면(Live Server 등) 기본값
  function guess() {
    var h = location.hostname, seg = location.pathname.split('/').filter(Boolean)[0];
    if (/\.github\.io$/.test(h)) return { owner: h.split('.')[0], repo: seg || h };
    return { owner: 'sujeong-i', repo: 'classroom' };
  }
  GH.cfg = function () {
    var c = CA.load('ca2_gh', {}), g = guess();
    return { owner: c.owner || g.owner, repo: c.repo || g.repo, branch: c.branch || 'main', token: c.token || '' };
  };
  GH.connected = function () { return !!GH.cfg().token; };

  /* ---------- GitHub API ---------- */
  function api(path, opt) {
    var c = GH.cfg(); opt = opt || {};
    var headers = { Authorization: 'Bearer ' + c.token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (opt.body) headers['Content-Type'] = 'application/json';
    return fetch('https://api.github.com/repos/' + c.owner + '/' + c.repo + path, {
      method: opt.method || 'GET', headers: headers, cache: 'no-store', body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.status === 404 && opt.allow404) return null;
      if (r.ok) return opt.raw ? r.text() : r.json();
      return r.json().catch(function () { return {}; }).then(function (j) {
        var e = new Error(j.message || ('HTTP ' + r.status)); e.status = r.status; throw e;
      });
    });
  }
  function errText(e) {
    if (!e) return '알 수 없는 오류';
    if (e.status === 401) return '토큰이 맞지 않거나 만료됐어요. 새 토큰을 넣어 주세요.';
    if (e.status === 403) return '토큰에 이 저장소 쓰기 권한(Contents: Read and write)이 없어요.';
    if (e.status === 404) return '저장소를 찾지 못했어요. 토큰을 만들 때 이 저장소를 골랐는지 확인하세요.';
    if (e.status === 413 || e.status === 422 && /size|large/i.test(e.message)) return '파일이 너무 커서 올리지 못했어요.';
    if (e instanceof TypeError) return '인터넷 연결을 확인해 주세요.';
    return e.message;
  }
  GH.errText = errText;

  /* ---------- 글자 · 파일 → base64 ---------- */
  function blobB64(blob) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
      fr.onerror = no; fr.readAsDataURL(blob);
    });
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i += (s.length > 200000 ? 97 : 1)) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return (h.toString(36) + s.length.toString(36)); }
  function extOf(name, fallback) { var m = /\.([a-z0-9]{1,8})$/i.exec(name || ''); return m ? m[1].toLowerCase() : fallback; }

  /* ---------- 올릴 것 모으기 ---------- */
  // 브라우저에만 있는 변경분 (새 글 · 고친 글 · 지운 글)
  GH.pending = function () {
    $.each(KINDS, function (_, k) { CA.list(k); });                  // 사이트에 이미 반영된 변경분은 먼저 정리
    var out = { total: 0 }, gone = CA.gone();
    $.each(KINDS, function (_, k) {
      var remote = {}, up = [], del = [];
      $.each(CA.remoteList(k), function (_, r) { remote[r.id] = r; });
      $.each(CA.load(CA.KINDS[k], []), function (_, l) {
        if (l._pubTs && l._pubTs === l._ts) return;               // 이미 올림 (사이트 반영 대기 중)
        up.push(l);
      });
      $.each(gone[k] || {}, function (id, g) { if (!g.pub && remote[id]) del.push(id); });
      out[k] = { up: up, del: del }; out.total += up.length + del.length;
    });
    return out;
  };

  // 글 하나를 올릴 모양으로: data: 사진 · 브라우저 첨부(idb:) → uploads/ 파일
  function prepare(kind, item, files) {
    var p = $.extend({}, item), base = 'uploads/' + kind + '/' + p.id + '/', jobs = [];
    delete p._pubTs; delete p._pubAt; if (!p._ts) p._ts = Date.now();
    function dataImg(src) {
      var m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/i.exec(src);
      if (!m) return src;
      var path = base + 'img-' + hash(m[2]) + '.' + (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase());
      files[path] = { b64: m[2] }; return path;
    }
    if (p.body) p.body = String(p.body).replace(/(<img\b[^>]*?\bsrc=")(data:image\/[^"]+)(")/gi, function (_, a, src, b) { return a + dataImg(src) + b; });
    if (p.thumb) p.thumb = dataImg(p.thumb);
    $.each(['fileUrl', 'answerUrl'], function (_, k) {
      if (!CA.isIdb(p[k])) {
        if (/^data:/.test(p[k] || '')) {                                  // 아주 예전 방식(글 안에 파일)
          var m = /^data:[^;]*;base64,(.+)$/.exec(p[k]);
          if (m) { var path0 = base + (k === 'fileUrl' ? 'file' : 'answer') + '-' + hash(m[1]) + '.' + extOf(p[k === 'fileUrl' ? 'fileName' : 'answerName'], 'bin'); files[path0] = { b64: m[1] }; p[k] = path0; }
        }
        return;
      }
      var name = p[k === 'fileUrl' ? 'fileName' : 'answerName'];
      var path = base + (k === 'fileUrl' ? 'file' : 'answer') + '-' + p[k].slice(4) + '.' + extOf(name, 'bin');
      jobs.push(CA.blobOf(p[k]).then(function (blob) {
        if (!blob) throw new Error('"' + (name || '첨부파일') + '" 파일을 이 브라우저에서 찾지 못했어요.');
        return blobB64(blob).then(function (b64) { files[path] = { b64: b64 }; });
      }));
      p[k] = path;
    });
    return Promise.all(jobs).then(function () { return p; });
  }
  // 글이 쓰는 uploads/ 파일 경로
  function pathsOf(p) {
    var s = [];
    if (!p) return s;
    String(p.body || '').replace(/src="(uploads\/[^"]+)"/g, function (_, u) { s.push(u); });
    $.each(['thumb', 'fileUrl', 'answerUrl'], function (_, k) { if (/^uploads\//.test(p[k] || '')) s.push(p[k]); });
    return s;
  }

  /* ---------- content.js 읽기 · 쓰기 ---------- */
  function parseContent(text) {
    if (!text) return null;
    var json = text.replace(/^[\s\S]*?window\.SITE_CONTENT\s*=\s*/, '').replace(/;\s*$/, '');
    try { return JSON.parse(json); } catch (e) { return null; }
  }
  function writeContent(c) {
    return '/* CLASS ARCHIVE — 사이트에 보이는 글 목록 (관리자 화면에서 [발행]하면 자동으로 고쳐져요. 직접 고치지 마세요) */\n' +
      'window.SITE_CONTENT = ' + JSON.stringify(c, null, 1) + ';\n';
  }
  function seedContent() {
    var c = { updated: '' };
    $.each(KINDS, function (_, k) { c[k] = JSON.parse(JSON.stringify(window.SITE_DATA[k] || [])); });
    return c;
  }

  /* ---------- 발행 (커밋 1개) ---------- */
  var running = null, again = false;
  GH.sync = function (opts) {
    opts = opts || {};
    if (!GH.connected()) return Promise.resolve({ skipped: true });
    if (running) { again = true; return running; }
    var pend = GH.pending();
    if (!pend.total) return Promise.resolve({ count: 0 });
    $(document).trigger('ca:sync', ['start', pend.total]);
    var cfg = GH.cfg(), files = {}, ready = {};
    // 1) 올릴 글 준비 (사진 · 첨부를 파일로)
    var jobs = [];
    $.each(KINDS, function (_, k) {
      ready[k] = [];
      $.each(pend[k].up, function (_, item) { jobs.push(prepare(k, item, files).then(function (p) { ready[k].push(p); })); });
    });
    var blobShas = {};
    running = Promise.all(jobs).then(function () {
      // 2) 파일 → blob (재시도해도 다시 안 올림)
      var paths = Object.keys(files), i = 0;
      function next() {
        if (i >= paths.length) return Promise.resolve();
        var path = paths[i++];
        $(document).trigger('ca:sync', ['file', i, paths.length]);
        return api('/git/blobs', { method: 'POST', body: { content: files[path].b64, encoding: 'base64' } })
          .then(function (b) { blobShas[path] = b.sha; return next(); });
      }
      return next();
    }).then(function () {
      // 3) 최신 커밋에 합쳐서 커밋 · 브랜치 이동 (그사이 다른 곳에서 발행했으면 다시 읽고 합친다)
      var tries = 0;
      function commit() {
        tries++;
        var headSha, baseTree, content;
        return api('/git/ref/heads/' + cfg.branch).then(function (ref) {
          headSha = ref.object.sha;
          return api('/git/commits/' + headSha);
        }).then(function (cm) {
          baseTree = cm.tree.sha;
          return api('/contents/' + CONTENT_PATH + '?ref=' + headSha, { raw: true, allow404: true });
        }).then(function (text) {
          content = parseContent(text) || seedContent();
          var drop = {}, keepPaths = {};
          $.each(KINDS, function (_, k) {
            var list = content[k] || [];
            $.each(ready[k], function (_, p) {
              var old = $.grep(list, function (x) { return x.id === p.id; })[0];
              $.each(pathsOf(old), function (_, u) { drop[u] = 1; });
              if (old) list = $.map(list, function (x) { return x.id === p.id ? p : x; });
              else if (k === 'cohorts' || k === 'refs') list.push(p);
              else list.unshift(p);
            });
            $.each(pend[k].del, function (_, id) {
              var old = $.grep(list, function (x) { return x.id === id; })[0];
              $.each(pathsOf(old), function (_, u) { drop[u] = 1; });
              list = $.grep(list, function (x) { return x.id !== id; });
            });
            content[k] = list;
            $.each(list, function (_, x) { $.each(pathsOf(x), function (_, u) { keepPaths[u] = 1; }); });
          });
          content.updated = new Date().toISOString();
          var tree = [{ path: CONTENT_PATH, mode: '100644', type: 'blob', content: writeContent(content) }];
          $.each(blobShas, function (path, sha) { tree.push({ path: path, mode: '100644', type: 'blob', sha: sha }); });
          var del = $.grep(Object.keys(drop), function (u) { return !keepPaths[u] && !blobShas[u]; });
          function mkTree(withDel) {
            var t = tree.concat(withDel ? $.map(del, function (u) { return { path: u, mode: '100644', type: 'blob', sha: null }; }) : []);
            return api('/git/trees', { method: 'POST', body: { base_tree: baseTree, tree: t } });
          }
          // 지울 파일이 이미 없으면 실패할 수 있어서, 그때는 지우기 없이 다시
          return mkTree(true).catch(function () { return mkTree(false); });
        }).then(function (tr) {
          var n = pend.total;
          return api('/git/commits', { method: 'POST', body: { message: '자료 발행: ' + n + '건 (관리자 화면)', tree: tr.sha, parents: [headSha] } });
        }).then(function (cm) {
          return api('/git/refs/heads/' + cfg.branch, { method: 'PATCH', body: { sha: cm.sha, force: false } });
        }).catch(function (e) {
          if (e.status === 422 && tries < 3) return commit();               // 그사이 다른 발행 → 다시 합치기
          throw e;
        });
      }
      return commit();
    }).then(function () {
      // 4) 브라우저 기록: 올린 글 표시, 지운 글 기록 정리
      var now = Date.now(), gone = CA.gone();
      $.each(KINDS, function (_, k) {
        var key = CA.KINDS[k], local = CA.load(key, []), upIds = {};
        $.each(pend[k].up, function (_, x) { upIds[x.id] = x._ts || null; });
        local = $.map(local, function (l) {
          if (!(l.id in upIds)) return l;
          if (!l._ts) l._ts = $.grep(ready[k], function (p) { return p.id === l.id; })[0]._ts;
          if (upIds[l.id] === null || upIds[l.id] === l._ts) { l._pubTs = l._ts; l._pubAt = now; }
          return l;
        });
        CA.save(key, local);
        $.each(pend[k].del, function (_, id) { if (gone[k] && gone[k][id]) gone[k][id].pub = now; });
      });
      CA.save('ca2_gone', gone);
      try { localStorage.setItem('ca2_gh_last', String(now)); } catch (e) {}
      $(document).trigger('ca:sync', ['done', pend.total]);
      return { count: pend.total };
    }).catch(function (e) {
      $(document).trigger('ca:sync', ['fail', errText(e)]);
      throw e;
    }).finally(function () {
      running = null;
      if (again) { again = false; setTimeout(function () { GH.sync().catch(function () {}); }, 50); }
    });
    return running;
  };

  /* ---------- 연결 확인 ---------- */
  GH.connect = function (token) {
    var cur = CA.load('ca2_gh', {}), g = guess();
    var c = { owner: cur.owner || g.owner, repo: cur.repo || g.repo, branch: cur.branch || 'main', token: $.trim(token) };
    CA.save('ca2_gh', c);
    return api('').then(function (repo) {
      if (!repo.permissions || !repo.permissions.push) { var e = new Error('no push'); e.status = 403; throw e; }
      c.branch = repo.default_branch || 'main'; CA.save('ca2_gh', c);
      return repo;
    }).catch(function (e) { CA.save('ca2_gh', { owner: c.owner, repo: c.repo }); throw e; });
  };
  // 발행이 끝날 때까지 기다리기 (삭제 후 목록으로 이동할 때 등)
  GH.wait = function () { return running ? running.then(null, function () {}) : Promise.resolve(); };
  GH.disconnect = function () { var c = CA.load('ca2_gh', {}); CA.save('ca2_gh', { owner: c.owner, repo: c.repo }); };

  /* =========================================================
   * 화면: 관리자 배지 옆 [GitHub] 버튼 · 연결 창 · 발행 알림
   * ========================================================= */
  $(function () {
    var $badge = $('.admin-badge');
    $badge.find('.js-admin').before('<button type="button" class="js-gh admin-badge__gh">GitHub <span class="admin-badge__dot"></span><span class="admin-badge__n"></span></button> ');
    $('body').append(
      '<div class="modal" id="ghModal" role="dialog" aria-modal="true" aria-labelledby="ghTitle" hidden>' +
      '  <div class="modal__dim js-modal-close"></div>' +
      '  <div class="modal__box">' +
      '    <button type="button" class="modal__close js-modal-close" aria-label="닫기">×</button>' +
      '    <p class="modal__file">Publish</p>' +
      '    <h2 class="modal__title" id="ghTitle">GitHub <strong>발행</strong></h2>' +
      '    <p class="modal__desc" id="ghState"></p>' +
      '    <form class="modal__form" id="ghForm" novalidate>' +
      '      <label for="ghToken" class="sr-only">GitHub 토큰</label>' +
      '      <input type="password" id="ghToken" class="modal__input" placeholder="github_pat_ 로 시작하는 토큰" autocomplete="off" spellcheck="false">' +
      '      <p class="modal__msg" id="ghMsg" role="alert"></p>' +
      '      <button type="submit" class="btn btn--ink btn--block" id="ghConnect">연결하기</button>' +
      '    </form>' +
      '    <div class="ghbox" id="ghPending"></div>' +
      '    <p class="ghnote">토큰은 이 브라우저에만 저장돼요. 다른 컴퓨터에서 글을 쓰려면 그 컴퓨터에서도 한 번 연결하세요. 공용 컴퓨터에서는 다 쓴 뒤 [연결 끊기]를 눌러 주세요.</p>' +
      '    <button type="button" class="ghlink" id="ghOff" hidden>연결 끊기</button>' +
      '  </div>' +
      '</div>');

    function render() {
      var c = GH.cfg(), on = !!c.token, pend = GH.pending();
      $('.admin-badge__gh').toggleClass('is-on', on).toggleClass('is-pending', pend.total > 0)
        .attr('title', on ? 'GitHub 연결됨 · ' + c.owner + '/' + c.repo : 'GitHub 연결 안 됨 — 이 브라우저에만 저장돼요');
      $('.admin-badge__n').text(pend.total ? pend.total : '');
      $('#ghState').html(on
        ? '<b class="ghok">● 연결됨</b> ' + CA.esc(c.owner + '/' + c.repo) + ' (' + CA.esc(c.branch) + ')<br>[발행]하면 이 저장소에 저장되고, 1~2분 뒤 모든 기기에서 보여요.'
        : '아직 연결하지 않았어요. 지금은 글이 <b>이 브라우저에만</b> 저장돼서 학생 · 다른 기기에서 보이지 않아요.<br>GitHub에서 만든 토큰을 넣고 연결하세요.');
      $('#ghForm').prop('hidden', on); $('#ghOff').prop('hidden', !on);
      var rows = $.map(KINDS, function (k) {
        var n = pend[k].up.length + pend[k].del.length;
        return n ? '<li>' + LABEL[k] + ' <b>' + n + '</b>건' + (pend[k].del.length ? ' (삭제 ' + pend[k].del.length + ')' : '') + '</li>' : null;
      });
      $('#ghPending').html(pend.total
        ? '<p class="ghbox__h">아직 GitHub에 올리지 않은 변경 <b>' + pend.total + '</b>건</p><ul>' + rows.join('') + '</ul>' +
          (on ? '<button type="button" class="btn btn--ink btn--block js-gh-sync">지금 모두 올리기</button>' : '<p class="ghbox__s">연결하면 올릴 수 있어요.</p>')
        : '<p class="ghbox__h">이 브라우저에 올리지 않은 글이 없어요.</p>' +
          (localStorage.getItem('ca2_gh_last') ? '<p class="ghbox__s">마지막 발행: ' + new Date(+localStorage.getItem('ca2_gh_last')).toLocaleString('ko-KR') + '</p>' : ''));
    }
    GH.render = render;
    render();

    $(document).on('click', '.js-gh', function () { if (!CA.requireAdmin()) return; render(); $('#ghMsg').text(''); $('#ghToken').val(''); CA.openModal('ghModal'); });
    $('#ghForm').on('submit', function (e) {
      e.preventDefault();
      var tk = $.trim($('#ghToken').val()), $b = $('#ghConnect');
      if (!/^(github_pat_|ghp_)/.test(tk)) { $('#ghMsg').text('github_pat_ 로 시작하는 토큰을 붙여 넣으세요.'); return; }
      $b.prop('disabled', true).text('확인 중…'); $('#ghMsg').text('');
      GH.connect(tk).then(function () {
        $('#ghToken').val(''); render(); CA.toast('GitHub에 연결했어요.');
      }).catch(function (err) { $('#ghMsg').text(errText(err)); })
        .finally(function () { $b.prop('disabled', false).text('연결하기'); });
    });
    $('#ghOff').on('click', function () {
      if (!window.confirm('이 브라우저에서 GitHub 연결을 끊을까요?\n(토큰만 지워지고, 올린 글은 그대로예요)')) return;
      GH.disconnect(); render(); CA.toast('연결을 끊었어요.');
    });
    $(document).on('click', '.js-gh-sync', function () {
      var $b = $(this).prop('disabled', true).text('올리는 중…');
      GH.sync().then(function (r) { render(); }).catch(function () { render(); })
        .finally(function () { $b.prop('disabled', false).text('지금 모두 올리기'); });
    });

    // 저장하면 자동 발행
    $(document).on('ca:stored', function () {
      render();
      if (GH.connected()) GH.sync().catch(function () {});
      else CA.toast('이 브라우저에만 저장했어요. 관리자 배지의 [GitHub]에서 연결하면 모두에게 보여요.');
    });
    $(document).on('ca:sync', function (e, stage, a, b) {
      if (stage === 'start') CA.toast('GitHub에 올리는 중… (' + a + '건)');
      else if (stage === 'file' && b > 1) CA.toast('파일 올리는 중… ' + a + ' / ' + b);
      else if (stage === 'done') { CA.toast('GitHub에 올렸어요. 1~2분 뒤 모든 기기에서 보여요.'); render(); }
      else if (stage === 'fail') { CA.toast('GitHub에 올리지 못했어요: ' + a + ' — 글은 이 브라우저에 남아 있어요.'); render(); }
    });
    $(document).on('ca:admin', render);
    // 올리다 멈춘 글이 있으면(페이지를 옮겼거나 인터넷이 끊김) 관리자가 다시 들어왔을 때 이어서 올린다
    if (CA.isAdmin() && GH.connected() && GH.pending().total) setTimeout(function () { GH.sync().catch(function () {}); }, 800);
  });
})(jQuery);
