/* =========================================================
 * 기본 데이터 — 처음 접속했을 때 보여 줄 자료 · 레퍼런스
 * 관리자가 글을 쓰거나 고치면 브라우저(localStorage)에 저장된 값이 우선한다.
 * posts (수업자료) : cohort = 기수 id, cats = html | css (여러 개 가능)
 * open  (오픈 자료) : 누구나 보는 자료, cats = design | coding | trend
 * ========================================================= */
window.SITE_DATA = {
  course: { name: '웹디자인 & 퍼블리싱 실무 과정' },

  // 기수 목록 — 관리자 모드에서 추가 · 삭제 · 비밀번호 변경
  // pwHash = SHA-256('ca2|기수id|비밀번호'). 비밀번호 원문은 코드에 남기지 않는다.
  // 마지막 기수가 처음 접속한 학생에게 기본으로 선택된다.
  cohorts: [
    { id: 'c12', name: '260620', pwHash: 'eaa9cc6bf1eceeab42e0043b47eb574110bde9f30a5b0a1c7b3b783224ac48a0' },
    { id: 'c261203', name: '261203', pwHash: '3f40f140d7d4cd9258d075ff78357161b38c43c6cdf38defc7b6cf45afc01643' }
  ],

  posts: [
    {
      id: 'ex03', cohort: 'c12', cats: ['web'],
      title: '이미지 + 텍스트 카드 만들기',
      desc: 'div로 이미지 · 제목 · 설명을 한 덩어리로 묶고, 요소 선택자로 너비 · 글자 크기 · 색상을 지정하는 카드 예제입니다.',
      thumb: 'files/thumb-card.jpg', glyph: '',
      body: '<h2>이번 시간에 만든 것</h2><p>div 하나로 이미지 · 제목 · 설명을 묶고, 요소 선택자로 너비 · 글자 크기 · 색상을 지정하는 카드 예제입니다.</p><p><img src="files/thumb-card.jpg" alt="카드 결과 화면"></p><h3>핵심 포인트</h3><ul><li>img 는 닫는 태그가 없는 단독 태그</li><li>div 너비를 정하면 안의 이미지도 같은 너비로 맞춘다</li><li>h2 · p 에 글자 크기 · 색상을 따로 지정</li></ul><p>아래 첨부파일을 내려받아 압축을 풀고 직접 바꿔 보세요.</p>',
      fileName: '03_이미지_텍스트예제.zip', fileUrl: 'files/03_이미지_텍스트예제.zip', fileSize: 411548,
      preview: 'files/ex03/03_이미지_텍스트예제.html', date: '2026-12-09'
    },
    {
      id: 'ex02', cohort: 'c12', cats: ['web'],
      title: '인라인 태그와 <style> 선택자',
      desc: 'strong · b · em · i · span · a · img 태그의 차이를 보고, <style> 안에서 선택자로 배경 · 글자색 · 크기를 바꿔 봅니다.',
      thumb: 'files/thumb-mountain.jpg', glyph: '',
      body: '<h2>이번 시간에 배운 것</h2><p>strong · b · em · i · span · a · img 태그의 차이를 보고, &lt;style&gt; 안에서 선택자로 배경 · 글자색 · 크기를 바꿔 봤어요.</p><p><img src="files/thumb-mountain.jpg" alt="예제에 쓴 이미지"></p><h3>헷갈리기 쉬운 것</h3><ul><li>strong 과 b 는 둘 다 굵지만 strong 은 의미(강조)가 있다</li><li>a 태그의 target="_blank" 는 새 창으로 연다</li><li>이미지 경로는 html 파일 위치를 기준으로 쓴다</li></ul>',
      fileName: '02_인라인태그.zip', fileUrl: 'files/02_인라인태그.zip', fileSize: 1388633,
      preview: 'files/ex02/02_인라인태그.html', date: '2026-12-09'
    },
    {
      id: 'ex01', cohort: 'c12', cats: ['web'],
      title: '블록 태그 한눈에 보기',
      desc: 'h1~h6 제목, p 본문, div 그룹, ul · ol · li 목록 태그의 쓰임새를 화면에서 바로 비교하는 예제입니다.',
      thumb: '', glyph: '<h1>',
      body: '<h2>이번 시간에 배운 것</h2><p>h1~h6 제목, p 본문, div 그룹, ul · ol · li 목록 태그의 쓰임새를 화면에서 바로 비교했어요.</p><blockquote>h1 은 페이지의 가장 큰 제목 — 한 페이지에 한 번 쓰는 것을 권장해요.</blockquote><p>결과 미리보기로 화면을 먼저 보고, 파일을 내려받아 태그를 바꿔 보세요.</p>',
      fileName: '01_블록태그.zip', fileUrl: 'files/01_블록태그.zip', fileSize: 708,
      preview: 'files/ex01/01_블록태그.html', date: '2026-12-09'
    }
  ],

  // 연습문제 — 기수 구분 없이 함께 보는 문제. answerHtml · answerCss · answerJs 는 [정답 보기]를 눌러야 보인다. (시작용 예시)
  drills: [
    { id: 'd-js-1', cats: ['js'], title: '버튼을 누르면 메뉴가 열리고 닫히게 만들기',
      desc: 'jQuery 의 click 과 toggleClass 로 햄버거 메뉴를 여닫아 보세요.', date: '2026-12-11',
      body: '<h2>문제</h2><p>아래 조건에 맞게 <b>메뉴 열기 버튼</b>을 만들어 보세요.</p><ol><li>버튼을 누르면 nav 에 is-open 클래스가 붙는다</li><li>한 번 더 누르면 is-open 이 빠진다</li><li>is-open 일 때만 메뉴가 보이도록 CSS 를 쓴다</li></ol><p>힌트: <b>toggleClass</b> 를 찾아보세요.</p>',
      answerHtml: '<button class="menu-btn">메뉴</button>\n<nav class="gnb">\n  <a href="#">소개</a>\n  <a href="#">자료실</a>\n  <a href="#">문의</a>\n</nav>',
      answerCss: '.gnb { display: none; margin-top: 12px; }\n.gnb.is-open { display: flex; gap: 16px; }\n.menu-btn { padding: 8px 16px; }',
      answerJs: '$(".menu-btn").on("click", function () {\n  $(".gnb").toggleClass("is-open");\n});' },
    { id: 'd-web-1', cats: ['web'], title: '이미지 카드 3개를 한 줄로 나란히 놓기',
      desc: 'Flexbox 로 같은 너비의 카드 3개를 간격을 두고 배치해 보세요.', date: '2026-12-11',
      body: '<h2>문제</h2><p>실습예제에서 만든 카드를 3개로 늘려, 한 줄에 나란히 놓아 보세요.</p><ul><li>카드 사이 간격은 24px</li><li>세 카드의 너비는 모두 같게</li><li>화면이 좁아지면(768px 이하) 한 줄에 하나씩</li></ul>',
      answerHtml: '<div class="cards">\n  <div class="card">카드 1</div>\n  <div class="card">카드 2</div>\n  <div class="card">카드 3</div>\n</div>',
      answerCss: '.cards { display: flex; gap: 24px; }\n.card { flex: 1; padding: 40px 20px; background: #eee; text-align: center; }\n\n@media (max-width: 768px) {\n  .cards { flex-direction: column; }\n}' }
  ],

  // 오픈 자료 — 시작용 예시 링크. 관리자 모드에서 고치거나 지우고 새로 올리면 된다.
  open: [
    { id: 'o-trend-1', cats: ['trend'], title: 'Chrome 개발자 블로그', url: 'https://developer.chrome.com/blog',
      desc: '새 브라우저 기능과 CSS 신기능 소식이 가장 빨리 올라오는 곳.', date: '2026-12-09' },
    { id: 'o-trend-2', cats: ['trend'], title: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/',
      desc: '웹디자인 · 프론트엔드 트렌드 아티클을 꾸준히 내는 매체.', date: '2026-12-09' },
    { id: 'o-coding-1', cats: ['coding'], title: 'web.dev — 웹 개발 학습 가이드', url: 'https://web.dev/',
      desc: '구글 크롬 팀이 운영. 성능 · 접근성 · 최신 CSS를 단계별로 배울 수 있어요.', date: '2026-12-09' },
    { id: 'o-coding-2', cats: ['coding'], title: 'MDN CSS 레퍼런스', url: 'https://developer.mozilla.org/ko/docs/Web/CSS',
      desc: 'CSS 속성과 선택자를 한국어로 찾아보는 공식 문서.', date: '2026-12-09' },
    { id: 'o-design-1', cats: ['design'], title: 'Material Design 3', url: 'https://m3.material.io/',
      desc: '구글의 디자인 시스템. 컬러 · 타이포 · 컴포넌트 규칙을 체계적으로 볼 수 있어요.', date: '2026-12-09' },
    { id: 'o-design-2', cats: ['design'], title: 'Figma 도움말 센터', url: 'https://help.figma.com/',
      desc: '오토 레이아웃, 컴포넌트, 변수 등 기능별 공식 설명서.', date: '2026-12-09' }
  ],

  refs: [
    { id: 'r1', cat: '참고 사이트', name: 'MDN Web Docs', url: 'https://developer.mozilla.org/ko/', memo: '모르는 속성은 무조건 여기부터!' },
    { id: 'r2', cat: '참고 사이트', name: 'Can I use', url: 'https://caniuse.com/', memo: '새 CSS 쓰기 전 브라우저 지원 확인' },
    { id: 'r3', cat: '참고 사이트', name: 'Awwwards', url: 'https://www.awwwards.com/', memo: '레이아웃 아이디어가 막힐 때 구경' },
    { id: 'r4', cat: '폰트 · 리소스', name: '눈누', url: 'https://noonnu.cc/', memo: '무료 한글 폰트 — 라이선스 꼭 확인' },
    { id: 'r5', cat: '폰트 · 리소스', name: 'Google Fonts', url: 'https://fonts.google.com/', memo: '영문 폰트는 웨이트 대비로 골라보기' },
    { id: 'r6', cat: '폰트 · 리소스', name: 'Unsplash', url: 'https://unsplash.com/', memo: '과제용 무료 이미지는 여기서' }
  ]
};
