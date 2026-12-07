/* heyhyo Devlog 글쓰기 도구
 * - TOAST UI Editor(MIT)로 편집, GitHub REST API로 _posts 와 이미지·영상을 한 번에 커밋
 * - 토큰은 이 브라우저의 localStorage 에만 저장
 */
(function () {
  'use strict';

  // 버전: 올릴 때마다 이 값, version.json, index.html 의 ?v= 를 같이 올린다
  var VERSION = '2.4.0';

  // ───────────────────────── 설정 ─────────────────────────
  var CFG = {
    owner: 'heyhyo-dev',
    repo: 'heyhyo-dev.github.io',
    branch: 'master',
    site: 'https://heyhyo-dev.github.io',
    postsDir: '_posts',
    draftsDir: '_drafts',
    imgDir: 'assets/images/posts_img',
    videoDir: 'assets/videos'
  };
  var API = 'https://api.github.com/repos/' + CFG.owner + '/' + CFG.repo;
  var RAW = 'https://raw.githubusercontent.com/' + CFG.owner + '/' + CFG.repo + '/' + CFG.branch;
  var TOKEN_KEY = 'heyhyo-admin-token';
  var DRAFT_PREFIX = 'heyhyo-admin-draft:';
  var MAX_IMAGE_MB = 10;
  var IMG_MAX_W = 1600, IMG_KEEP_BYTES = 300 * 1024;   // 이보다 크면 올리기 전에 줄이고 압축
  var MAX_VIDEO_MB = 50;

  // 카테고리 → 사이드바 표시명은 _pages/categories 의 taxonomy 와 같아야 함
  var CATEGORIES = [
    { name: 'MM_Overview', prefix: 'mmview', tags: ['MM'] },
    { name: 'SD_Overview', prefix: 'sdview', tags: ['SD'] },
    { name: 'Inventory', prefix: 'inventory', tags: ['MM'] },
    { name: 'Purchasing', prefix: 'purchasing', tags: ['MM'] },
    { name: 'Invoice', prefix: 'invoice', tags: ['MM'] },
    { name: 'Mat.Planning', prefix: 'matplan', tags: ['MM'] },
    { name: 'ABAP', prefix: 'abap', tags: ['ABAP'] },
    { name: 'NewABAP', prefix: 'newabap', tags: ['ABAP'] },
    { name: 'UI5', prefix: 'ui5', tags: ['UI5'] },
    { name: 'RAP', prefix: 'rap', tags: ['RAP'] }
  ];

  // 블로그 사이드바(_data/navigation.yml)와 같은 묶음
  var GROUPS = [
    { name: 'SAP ABAP', cats: ['ABAP', 'NewABAP'] },
    { name: 'MM', cats: ['MM_Overview', 'Purchasing', 'Mat.Planning', 'Inventory', 'Invoice'] },
    { name: 'SD', cats: ['SD_Overview'] },
    { name: 'BTP', cats: ['RAP', 'UI5'] }
  ];
  var TREE_KEY = 'heyhyo-admin-tree-closed';

  // 테마(Minimal Mistakes)의 notice 클래스 — 블로그에서 색 상자로 표시됨
  var NOTICES = [
    { cls: 'notice--info', label: '정보 상자', icon: 'ℹ️', text: '참고할 내용을 적어주세요.' },
    { cls: 'notice--success', label: '팁 상자', icon: '💡', text: '알아두면 좋은 팁을 적어주세요.' },
    { cls: 'notice--warning', label: '주의 상자', icon: '⚠️', text: '주의할 점을 적어주세요.' },
    { cls: 'notice--danger', label: '경고 상자', icon: '🚨', text: '꼭 피해야 할 내용을 적어주세요.' },
    { cls: 'notice--primary', label: '강조 상자', icon: '📌', text: '핵심 내용을 적어주세요.' },
    { cls: 'notice', label: '메모 상자', icon: '📝', text: '메모를 적어주세요.' }
  ];
  var NOTICE_RE = /^\{:\s*\.(notice(?:--[a-z]+)?)\s*\}$/;

  // ───────────────────────── 템플릿 ─────────────────────────
  var F = '```';
  function code(lang, body) { return F + lang + '\n' + body + '\n' + F; }
  function notice(n, text) { return n.icon + ' **' + n.label.replace(' 상자', '') + '** : ' + (text || n.text) + '\n{: .' + n.cls + '}'; }

  var SKELETONS = {
    concept: {
      label: '개념 정리 (MM/SD)',
      md: [
        '# 주제명', '',
        notice(NOTICES[4], '이 개념을 한 문장으로 정리합니다.'), '',
        '## 개요', '- 핵심 포인트 1', '- 핵심 포인트 2', '',
        '## 주요 T-code', '| T-code | 설명 | 비고 |', '| --- | --- | --- |', '| MM01 | 자재 마스터 생성 |  |', '| MM02 | 자재 마스터 변경 |  |', '',
        '## 관련 테이블', '| 테이블 | 설명 | 주요 필드 |', '| --- | --- | --- |', '| MARA | 자재 일반 데이터 | MATNR, MTART |', '',
        '## 프로세스 / 화면', '여기에 캡처를 붙여넣으세요.', '',
        '## 정리', '- 정리 1'
      ].join('\n')
    },
    abap: {
      label: 'ABAP 문법',
      md: [
        '## ✅ 구문 이름', '',
        '### 개념', '- 한 줄 설명', '',
        '### 기본 문법', code('abap', '" 문법 형태'), '',
        '### 예시', '**BEFORE**', '', code('abap', '" 기존 방식'), '', '**AFTER**', '', code('abap', '" 새 문법'), '',
        notice(NOTICES[1], '함께 쓰면 좋은 구문이나 주의점'), '',
        '### 정리', '- 정리 1'
      ].join('\n')
    },
    lab: {
      label: 'UI5 / RAP 실습',
      md: [
        '# 실습 제목', '',
        notice(NOTICES[0], '이 실습에서 만들 결과물'), '',
        '## 사전 준비', '- 준비물 1', '',
        '## 1. 단계 이름', '설명', '', code('javascript', '// 코드'), '',
        '## 2. 단계 이름', '설명', '',
        '## 결과', '결과 화면 캡처를 붙여넣으세요.', '',
        '## 트러블슈팅', '| 증상 | 원인 | 해결 |', '| --- | --- | --- |', '|  |  |  |'
      ].join('\n')
    },
    process: {
      label: '업무 프로세스 (MM/SD)',
      md: [
        '# 프로세스 이름', '',
        notice(NOTICES[4], '이 프로세스가 무엇을 하는지 한 문장으로'), '',
        '## 전체 흐름', '1. **단계 1** : 설명 (T-code)', '2. **단계 2** : 설명 (T-code)', '3. **단계 3** : 설명 (T-code)', '',
        '## 단계별 상세', '### 1. 단계 1', '화면 캡처', '',
        '## 관련 설정 (SPRO)', '> SPRO → 경로 → 경로', '',
        '## 생성되는 문서 / 테이블', '| 문서 | 테이블 | 비고 |', '| --- | --- | --- |', '|  |  |  |'
      ].join('\n')
    }
  };

  var SAP_BLOCKS = {
    tcode: '| T-code | 설명 | 비고 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |',
    table: '| 테이블 | 필드 | 설명 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |',
    beforeAfter: '**BEFORE**\n\n' + code('abap', '" 기존 코드') + '\n\n**AFTER**\n\n' + code('abap', '" 개선 코드'),
    compare: '| 구분 | A | B |\n| --- | --- | --- |\n| 정의 |  |  |\n| 용도 |  |  |\n| 차이점 |  |  |',
    mvt: '| 이동유형 | 설명 | 재고 유형 | 비고 |\n| --- | --- | --- | --- |\n| 101 | GR for PO | 가용재고 |  |\n| 102 | 101 취소 |  |  |',
    steps: '1. **단계 1** : 설명\n2. **단계 2** : 설명\n3. **단계 3** : 설명',
    terms: '| 용어 | 영문 | 설명 |\n| --- | --- | --- |\n|  |  |  |',
    spro: '> **SPRO 경로** : IMG → 경로 → 경로',
    trouble: '| 증상 | 원인 | 해결 |\n| --- | --- | --- |\n|  |  |  |',
    refs: '**참고 자료**\n\n- [SAP Help Portal](https://help.sap.com)\n- [SAP Community](https://community.sap.com)'
  };

  // 슬래시(/) 메뉴 항목
  var MENU = [
    { g: '기본', label: '텍스트', icon: '¶', k: 'text paragraph 텍스트 문단', run: function () { setParagraph(); } },
    { g: '기본', label: '제목 1', icon: 'H1', k: 'h1 heading 제목', run: cmd('heading', { level: 1 }) },
    { g: '기본', label: '제목 2', icon: 'H2', k: 'h2 heading 제목', run: cmd('heading', { level: 2 }) },
    { g: '기본', label: '제목 3', icon: 'H3', k: 'h3 heading 제목', run: cmd('heading', { level: 3 }) },
    { g: '기본', label: '글머리 목록', icon: '•', k: 'bullet list ul 목록', run: cmd('bulletList') },
    { g: '기본', label: '번호 목록', icon: '1.', k: 'number ordered list ol 번호', run: cmd('orderedList') },
    { g: '기본', label: '체크리스트', icon: '☑', k: 'todo task check 체크 할일', run: cmd('taskList') },
    { g: '기본', label: '인용', icon: '❝', k: 'quote 인용', run: cmd('blockQuote') },
    { g: '기본', label: '구분선', icon: '—', k: 'divider hr line 구분선', run: cmd('hr') },
    { g: '기본', label: '표 (3×3)', icon: '▦', k: 'table 표', run: function () { insertMarkdown('|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |'); } },
    { g: '상자', label: NOTICES[0].label, icon: NOTICES[0].icon, k: 'callout info notice 정보 콜아웃', run: md(notice(NOTICES[0])) },
    { g: '상자', label: NOTICES[1].label, icon: NOTICES[1].icon, k: 'callout tip success notice 팁 콜아웃', run: md(notice(NOTICES[1])) },
    { g: '상자', label: NOTICES[2].label, icon: NOTICES[2].icon, k: 'callout warning notice 주의 콜아웃', run: md(notice(NOTICES[2])) },
    { g: '상자', label: NOTICES[3].label, icon: NOTICES[3].icon, k: 'callout danger notice 경고 콜아웃', run: md(notice(NOTICES[3])) },
    { g: '상자', label: NOTICES[4].label, icon: NOTICES[4].icon, k: 'callout primary notice 강조 핵심 콜아웃', run: md(notice(NOTICES[4])) },
    { g: '상자', label: NOTICES[5].label, icon: NOTICES[5].icon, k: 'callout memo notice 메모 콜아웃', run: md(notice(NOTICES[5])) },
    { g: '미디어', label: '이미지 / GIF 업로드', icon: '🖼', k: 'image picture gif 이미지 사진 그림', run: function () { pickFile('image/*'); } },
    { g: '미디어', label: '영상 업로드 (mp4)', icon: '🎬', k: 'video mp4 영상 동영상', run: function () { pickFile('video/*'); } },
    { g: '미디어', label: 'YouTube 영상', icon: '▶', k: 'youtube 유튜브 embed', run: function () { askYoutube(); } },
    { g: '코드', label: 'ABAP 코드', icon: '{}', k: 'abap code 코드', run: md(code('abap', '" 코드를 입력하세요')) },
    { g: '코드', label: 'SQL / CDS 코드', icon: '{}', k: 'sql cds code 코드', run: md(code('sql', '-- 코드를 입력하세요')) },
    { g: '코드', label: 'JavaScript 코드', icon: '{}', k: 'javascript js ui5 code 코드', run: md(code('javascript', '// 코드를 입력하세요')) },
    { g: '코드', label: 'JSON 코드', icon: '{}', k: 'json code 코드', run: md(code('json', '{ }')) },
    { g: '코드', label: 'XML 코드', icon: '{}', k: 'xml view ui5 code 코드', run: md(code('xml', '<!-- 코드를 입력하세요 -->')) },
    { g: 'SAP', label: 'T-code 표', icon: '🧾', k: 'tcode 티코드 트랜잭션', run: md(SAP_BLOCKS.tcode) },
    { g: 'SAP', label: '테이블·필드 표', icon: '🗂', k: 'table field 테이블 필드', run: md(SAP_BLOCKS.table) },
    { g: 'SAP', label: '이동유형 표', icon: '📦', k: 'movement type 이동유형 mm 재고', run: md(SAP_BLOCKS.mvt) },
    { g: 'SAP', label: 'BEFORE / AFTER 코드', icon: '⇄', k: 'before after 비교 코드', run: md(SAP_BLOCKS.beforeAfter) },
    { g: 'SAP', label: 'A vs B 비교 표', icon: '⚖', k: 'compare vs 비교 차이', run: md(SAP_BLOCKS.compare) },
    { g: 'SAP', label: '단계별 절차', icon: '🔢', k: 'steps 단계 절차 프로세스', run: md(SAP_BLOCKS.steps) },
    { g: 'SAP', label: 'SPRO 설정 경로', icon: '⚙', k: 'spro img 설정 경로 config', run: md(SAP_BLOCKS.spro) },
    { g: 'SAP', label: '용어 정리 표', icon: '📖', k: 'terms glossary 용어', run: md(SAP_BLOCKS.terms) },
    { g: 'SAP', label: '트러블슈팅 표', icon: '🛠', k: 'trouble error 에러 오류 해결', run: md(SAP_BLOCKS.trouble) },
    { g: 'SAP', label: '참고 자료 링크', icon: '🔗', k: 'reference link 참고 링크', run: md(SAP_BLOCKS.refs) }
  ];
  var QUICK = ['T-code 표', 'ABAP 코드', NOTICES[1].label, NOTICES[2].label, '테이블·필드 표'];

  function cmd(name, payload) { return function () { editor.exec(name, payload); }; }
  function md(text) { return function () { insertMarkdown(text); }; }

  // ───────────────────────── 상태 ─────────────────────────
  var token = localStorage.getItem(TOKEN_KEY) || '';
  var editor = null;
  var posts = [];
  var cur = null;
  var dirty = false;
  var draftTimer = null;
  var suppressChange = false;
  var isMobile = function () { return window.matchMedia('(max-width: 900px)').matches; };

  function newDoc() {
    return { path: null, sha: null, crlf: false, extra: {}, wwAuthored: true, risky: false, riskyTags: [], pending: {},
      status: 'new', publishAt: '', origDate: '', teaser: 'auto', teaserTouched: false };
  }

  // ───────────────────────── 유틸 ─────────────────────────
  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function stamp() { var d = new Date(); return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  var toastTimer;
  function toast(msg, isErr, ms) {
    var t = $('toast');
    t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || (isErr ? 6000 : 2500));
  }
  function setStatus(s) { $('status').textContent = s || ''; }

  function modal(html, buttons) {
    return new Promise(function (resolve) {
      var box = $('modalBox');
      box.innerHTML = html + '<div class="modal__actions"></div>';
      var acts = box.querySelector('.modal__actions');
      buttons.forEach(function (b) {
        var bt = el('button', 'btn' + (b.primary ? ' btn--primary' : ''));
        bt.textContent = b.label;
        bt.onclick = function () {
          var input = box.querySelector('input');
          var v = typeof b.value === 'function' ? b.value(box) : b.value === '$input' ? (input ? input.value : '') : b.value;
          if (v === undefined) return;   // 함수가 undefined 를 주면 창을 닫지 않음(입력 오류)
          $('modal').hidden = true;
          resolve(v);
        };
        acts.appendChild(bt);
      });
      $('modal').hidden = false;
      var inp = box.querySelector('input:not([type=radio]):not([data-nofocus])');
      if (inp) { inp.focus(); inp.onkeydown = function (e) { if (e.key === 'Enter') acts.lastChild.click(); }; }
    });
  }
  function confirmBox(title, body, ok) {
    return modal('<h3>' + esc(title) + '</h3><p>' + body + '</p>', [
      { label: '취소', value: false }, { label: ok || '확인', value: true, primary: true }
    ]);
  }

  function b64ToBytes(b64) {
    var bin = atob(b64.replace(/\s/g, '')), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function b64ToUtf8(b64) { return new TextDecoder().decode(b64ToBytes(b64)); }
  function blobToB64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  // ───────────────────────── GitHub API ─────────────────────────
  function gh(path, opts) {
    opts = opts || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(path.indexOf('http') === 0 ? path : API + path, {
      method: opts.method || 'GET', headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store'
    }).then(function (res) {
      if (res.status === 204) return null;
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var e = new Error((data && data.message) || ('HTTP ' + res.status)); e.status = res.status; throw e; }
        return data;
      });
    });
  }
  function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }

  // ───────────────────────── 머리말(front matter) ─────────────────────────
  function parsePost(text) {
    var crlf = /\r\n/.test(text);
    var t = text.replace(/\r\n/g, '\n');
    var m = t.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    var fm = {}, body = t;
    if (m) {
      try { fm = jsyaml.load(m[1], { schema: jsyaml.CORE_SCHEMA }) || {}; } catch (e) { fm = {}; }
      body = m[2];
    }
    return { fm: fm, body: body, crlf: crlf };
  }
  function flat(v) {
    if (v == null) return [];
    if (!Array.isArray(v)) return String(v).split(/\s+/).filter(Boolean);
    var out = [];
    (function walk(a) { a.forEach(function (x) { Array.isArray(x) ? walk(x) : (x != null && out.push(String(x))); }); })(v);
    return out;
  }
  function q(s) { return JSON.stringify(String(s == null ? '' : s)); }
  var KNOWN = ['title', 'excerpt', 'categories', 'tags', 'permalink', 'toc', 'toc_sticky', 'date', 'last_modified_at'];

  function buildFrontMatter(meta, extra) {
    var lines = [
      'title: ' + q(meta.title), 'excerpt: ' + q(meta.excerpt), '',
      'categories:', '  - ' + meta.category,
      'tags: [' + meta.tags.map(q).join(', ') + ']', '',
      'permalink: ' + meta.permalink, '',
      'toc: ' + meta.toc, 'toc_sticky: ' + meta.tocSticky, '',
      'date: ' + meta.date, 'last_modified_at: ' + meta.modified
    ];
    var rest = {};
    Object.keys(extra || {}).forEach(function (k) { if (KNOWN.indexOf(k) < 0) rest[k] = extra[k]; });
    var fm = lines.join('\n');
    if (Object.keys(rest).length) fm += '\n' + jsyaml.dump(rest, { schema: jsyaml.CORE_SCHEMA }).replace(/\n$/, '');
    return fm;
  }

  // ───────────────────────── 본문 변환 ─────────────────────────
  // 보기 편집기는 한 줄을 한 문단으로 다루고 "a\nb" 로 저장한다.
  // 블로그(kramdown)는 이를 한 줄로 합치므로, 저장 시 줄 끝에 공백 2칸(강제 줄바꿈)을 붙인다.
  var BLOCK_START = /^\s*([-*+]\s|\d+[.)]\s|#{1,6}\s|\||```|~~~|<|\{:|---\s*$|\*\*\*\s*$|___\s*$)/;
  function eachLine(src, fn) {
    var lines = src.split('\n'), inFence = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^\s*(```|~~~)/.test(lines[i])) { inFence = !inFence; continue; }
      if (!inFence) lines[i] = fn(lines[i], lines[i + 1], i, lines);
    }
    return lines.join('\n');
  }
  function addHardBreaks(src) {
    return eachLine(src, function (line, next) {
      if (next == null || !line.trim() || !next.trim()) return line;
      if (/^\s*\{:.*\}\s*$/.test(line) && !/^\s*\{:/.test(next)) return line + '\n';
      if (/ {2}$/.test(line) || /\\$/.test(line)) return line;
      if (/^\s*\{:/.test(next)) return line;
      var lq = /^\s*>/.test(line), nq = /^\s*>/.test(next);
      if (lq && nq) {
        if (/^\s*>\s*$/.test(line) || /^\s*>\s*$/.test(next)) return line;
        if (BLOCK_START.test(next.replace(/^\s*>\s?/, ''))) return line;
        return line + '  ';
      }
      if (lq || nq) return line;
      if (BLOCK_START.test(line) || BLOCK_START.test(next)) return line;
      if (/^\s{4,}/.test(next)) return line;
      return line + '  ';
    });
  }
  function stripHardBreaks(src) { return eachLine(src, function (line) { return line.replace(/ {2,}$/, ''); }); }

  // 이미지 크기: 편집기에서는 URL 끝 #w=값, 블로그에는 kramdown 속성 {: style="width: 값"}
  function widthToEditor(src) {
    return src.replace(/!\[([^\]]*)\]\(([^)\s]+)\)\{:\s*style="width:\s*(\d+)(px|%)"\s*\}/g, function (m, alt, url, n, u) {
      return '![' + alt + '](' + url + '#w=' + n + (u === '%' ? '%' : '') + ')';
    });
  }
  function widthToBlog(src) {
    return src.replace(/!\[([^\]]*)\]\(([^)\s#]+)#w=(\d+)(%25|%)?\)/g, function (m, alt, url, n, pct) {
      return '![' + alt + '](' + url + '){: style="width: ' + n + (pct ? '%' : 'px') + '"}';
    });
  }

  // 보기 편집에서 사라질 수 있는 HTML이 있는지(코드 블록 제외)
  var SAFE_TAGS = { mark: 1, br: 1, figure: 1, video: 1, iframe: 1, source: 1 };
  function riskyHtml(src) {
    var noCode = src.replace(/(```|~~~)[\s\S]*?\1/g, '').replace(/`[^`\n]*`/g, '');
    var tags = noCode.match(/<\/?([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g) || [];
    var found = {};
    tags.forEach(function (t) {
      var name = t.replace(/^<\/?/, '').split(/[\s>/]/)[0].toLowerCase();
      if (SAFE_TAGS[name]) return;
      if (name === 'span' && /^<\/?span(\s+style="color:\s*#[0-9a-f]{3,6}")?>$/i.test(t)) return;
      found[name] = true;
    });
    return Object.keys(found);
  }

  // 저장소 경로 ↔ 화면 표시 URL
  function toDisplay(src) {
    var pend = cur.pending;
    return src.replace(/(\]\(|src=["'])\/(assets\/[^)"'\s#]+)/g, function (m, pre, p) {
      var key = '/' + p;
      return pre + (pend[key] && pend[key].url ? pend[key].url : RAW + key);
    });
  }
  function toCanonical(src) {
    Object.keys(cur.pending).forEach(function (path) {
      var u = cur.pending[path].url;
      if (u) src = src.split(u).join(path);
    });
    return src.split(RAW + '/assets/').join('/assets/');
  }
  function referencedPending(src) { return Object.keys(cur.pending).filter(function (p) { return src.indexOf(p) >= 0; }); }

  function loadTransform(body) { return cur.wwAuthored ? toDisplay(stripHardBreaks(widthToEditor(body))) : toDisplay(body); }
  function saveTransform(src) { var s = toCanonical(src); return cur.wwAuthored ? addHardBreaks(widthToBlog(s)) : widthToBlog(s); }

  // HTML 정리(스크립트·이벤트 속성 제거, 영상·YouTube iframe 허용)
  function sanitize(html) {
    var d = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    d.querySelectorAll('script,style,object,embed').forEach(function (e) { e.remove(); });
    d.body.querySelectorAll('*').forEach(function (e) {
      Array.prototype.slice.call(e.attributes).forEach(function (a) {
        if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) e.removeAttribute(a.name);
      });
      if (e.tagName === 'IFRAME' && !/^https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)\//.test(e.getAttribute('src') || '')) e.remove();
    });
    return d.body.innerHTML;
  }
  function htmlBlock(tag) {
    return function (node) {
      return [
        { type: 'openTag', tagName: tag, outerNewLine: true, attributes: node.attrs },
        { type: 'html', content: node.childrenHTML || '' },
        { type: 'closeTag', tagName: tag, outerNewLine: true }
      ];
    };
  }
  var HTML_RENDERER = {
    htmlInline: {
      mark: function (node, ctx) {
        return ctx.entering ? { type: 'openTag', tagName: 'mark', attributes: node.attrs } : { type: 'closeTag', tagName: 'mark' };
      }
    },
    htmlBlock: { figure: htmlBlock('figure'), iframe: htmlBlock('iframe') }
  };

  // ───────────────────────── 편집기 플러그인 ─────────────────────────
  var PM = null;            // TUI 가 넘겨주는 ProseMirror 클래스들
  function wwView() { return editor && editor.wwEditor ? editor.wwEditor.view : null; }
  function nodeSel(doc, pos) { return PM.Selection.fromJSON(doc, { type: 'node', anchor: pos }); }
  function textSel(doc, pos) { return PM.TextSelection.near(doc.resolve(Math.max(0, Math.min(pos, doc.content.size)))); }
  var ATOMIC = ['table', 'codeBlock', 'thematicBreak', 'figure', 'iframe', 'customBlock', 'htmlComment'];

  function blogPlugin(context) {
    PM = { Plugin: context.pmState.Plugin, Selection: context.pmState.Selection, TextSelection: context.pmState.TextSelection, Decoration: context.pmView.Decoration, DecorationSet: context.pmView.DecorationSet };
    return {
      wysiwygPlugins: [function () {
        return new PM.Plugin({
          props: {
            decorations: calloutDecorations,
            handleKeyDown: onKeyDown,
            handleTextInput: onTextInput,
            handlePaste: function (view, e) { return onMediaFiles(e.clipboardData && e.clipboardData.files); },
            handleDrop: function (view, e) { return onMediaFiles(e.dataTransfer && e.dataTransfer.files); },
            handleDOMEvents: {
              mousemove: function (view, e) { if (!isMobile()) handleFromDOM(e.target); return false; }
            }
          },
          view: function () {
            return { update: function (view) { afterUpdate(view); } };
          }
        });
      }],
      wysiwygNodeViews: { image: function (node, view, getPos) { return new ImageView(node, view, getPos); } }
    };
  }

  // 콜아웃: "{: .notice--info}" 줄과 바로 위 문단들에 색을 입힘
  function calloutDecorations(state) {
    var decos = [], doc = state.doc, nodes = [];
    doc.forEach(function (n, off) { nodes.push({ n: n, off: off }); });
    nodes.forEach(function (x, i) {
      if (x.n.type.name !== 'paragraph') return;
      var m = x.n.textContent.trim().match(NOTICE_RE);
      if (!m) return;
      decos.push(PM.Decoration.node(x.off, x.off + x.n.nodeSize, { class: 'ial-line' }));
      for (var j = i - 1; j >= 0; j--) {
        var p = nodes[j];
        if (p.n.type.name !== 'paragraph' || !p.n.textContent.trim()) break;
        var first = j === 0 || nodes[j - 1].n.type.name !== 'paragraph' || !nodes[j - 1].n.textContent.trim();
        decos.push(PM.Decoration.node(p.off, p.off + p.n.nodeSize, { class: 'callout ' + m[1] + (j === i - 1 ? ' callout--last' : '') + (first ? ' callout--first' : '') }));
      }
    });
    return PM.DecorationSet.create(doc, decos);
  }

  function onKeyDown(view, e) {
    if (slash.open) {
      if (e.key === 'ArrowDown') { slash.move(1); return true; }
      if (e.key === 'ArrowUp') { slash.move(-1); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { slash.choose(); return true; }
      if (e.key === 'Escape') { slash.close(); return true; }
    }
    var st = view.state, sel = st.selection;
    if (e.key === 'Enter' && sel.empty) {
      var $f = sel.$from;
      if ($f.parent.type.name === 'paragraph' && $f.depth === 1) {
        var t = $f.parent.textContent;
        if (/^```\s*[a-z]*$/i.test(t) && $f.parentOffset === t.length) {
          var lang = t.replace(/^```\s*/, '');
          clearBlockText(view);
          insertMarkdown(code(lang, ''));
          return true;
        }
        if (/^(---|\*\*\*)$/.test(t) && $f.parentOffset === t.length) { clearBlockText(view); editor.exec('hr'); return true; }
      }
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (sel.node && ATOMIC.indexOf(sel.node.type.name) >= 0) { view.dispatch(st.tr.deleteSelection().scrollIntoView()); return true; }
    }
    if (e.key === 'Backspace') {
      if (!sel.empty) return false;
      var $p = sel.$from;
      // 비어 있는 코드 블록 → 일반 문단으로
      if ($p.parent.type.name === 'codeBlock' && !$p.parent.textContent) {
        var start = $p.before($p.depth), end = $p.after($p.depth);
        var tr = st.tr.replaceWith(start, end, st.schema.nodes.paragraph.create());
        view.dispatch(tr.setSelection(textSel(tr.doc, start + 1)));
        return true;
      }
      // 회색 박스(표·코드·영상) 바로 뒤에서 ← : 박스를 선택(한 번 더 누르면 삭제)
      if ($p.depth === 1 && $p.parentOffset === 0 && $p.parent.type.name === 'paragraph') {
        var idx = $p.index(0);
        if (idx > 0) {
          var prev = st.doc.child(idx - 1);
          if (ATOMIC.indexOf(prev.type.name) >= 0) {
            var blockStart = $p.before(1), prevPos = blockStart - prev.nodeSize;
            var tr2 = st.tr;
            if (!$p.parent.content.size && idx < st.doc.childCount - 1) tr2 = tr2.delete(blockStart, $p.after(1));
            view.dispatch(tr2.setSelection(nodeSel(tr2.doc, prevPos)).scrollIntoView());
            return true;
          }
        }
      }
    }
    return false;
  }

  // 마크다운 단축 입력: "# " "- " "1. " "[] " "> "
  function onTextInput(view, from, to, text) {
    if (text !== ' ') return false;
    var $f = view.state.selection.$from;
    if ($f.parent.type.name !== 'paragraph' || $f.depth !== 1) return false;
    var before = $f.parent.textBetween(0, $f.parentOffset);
    var rules = [
      [/^#$/, 'heading', { level: 1 }], [/^##$/, 'heading', { level: 2 }], [/^###$/, 'heading', { level: 3 }],
      [/^[-*]$/, 'bulletList'], [/^1[.)]$/, 'orderedList'], [/^\[ ?\]$/, 'taskList'], [/^>$/, 'blockQuote']
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][0].test(before)) {
        view.dispatch(view.state.tr.delete($f.start(), $f.pos));
        editor.exec(rules[i][1], rules[i][2]);
        return true;
      }
    }
    return false;
  }

  function clearBlockText(view) {
    var $f = view.state.selection.$from;
    view.dispatch(view.state.tr.delete($f.start(), $f.end()));
  }
  function setParagraph() {
    var view = wwView(), st = view.state, $f = st.selection.$from;
    if ($f.depth < 1) return;
    var start = $f.before(1), node = st.doc.child($f.index(0));
    if (node.type.name === 'paragraph') return;
    var tr = st.tr.replaceWith(start, start + node.nodeSize, st.schema.nodes.paragraph.create(null, node.isTextblock ? node.content : null));
    view.dispatch(tr.setSelection(textSel(tr.doc, start + 1)));
  }

  function afterUpdate(view) {
    if (!editor || !editor.wwEditor) return;   // 편집기 생성 중
    slash.check(view);
    bubble.update(view);
    if (isMobile() || view.hasFocus()) handleFromSelection(view);
  }

  // ───────────────────────── 슬래시(/) 메뉴 ─────────────────────────
  var slash = {
    open: false, items: [], idx: 0, fromSlash: false, query: '', el: null,
    check: function (view) {
      var sel = view.state.selection;
      if (!sel.empty) { if (this.fromSlash) this.close(); return; }
      var $f = sel.$from;
      var text = $f.parent.isTextblock ? $f.parent.textBetween(0, $f.parentOffset) : '';
      var m = $f.parent.type.name === 'paragraph' && text.match(/^\/([^\s/]{0,20})$/);
      if (m) {
        this.fromSlash = true;
        this.show(view.coordsAtPos($f.pos), m[1]);
      } else if (this.fromSlash) this.close();
    },
    show: function (coords, query) {
      this.query = (query || '').toLowerCase();
      var qv = this.query;
      this.items = MENU.filter(function (it) { return !qv || (it.label + ' ' + it.k).toLowerCase().indexOf(qv) >= 0; });
      if (!this.items.length) { this.close(); return; }
      if (!this.open) this.idx = 0;
      this.idx = Math.min(this.idx, this.items.length - 1);
      this.open = true;
      this.render();
      var box = this.el, vw = window.innerWidth, vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
      box.hidden = false;
      var w = box.offsetWidth, h = box.offsetHeight;
      var left = Math.min(Math.max(8, coords.left), vw - w - 8);
      var top = coords.bottom + 6;
      if (top + h > vh - 8) top = Math.max(8, coords.top - h - 6);
      box.style.left = left + 'px'; box.style.top = top + 'px';
    },
    openAtCursor: function () {
      if (!editor.isWysiwygMode()) setMode('wysiwyg');
      var view = wwView();
      view.focus();
      this.fromSlash = false;
      this.idx = 0;
      this.open = false;
      this.show(view.coordsAtPos(view.state.selection.from), '');
    },
    render: function () {
      var self = this, html = '', g = '';
      this.items.forEach(function (it, i) {
        if (it.g !== g) { g = it.g; html += '<div class="slash__group">' + esc(g) + '</div>'; }
        html += '<button type="button" class="slash__item' + (i === self.idx ? ' on' : '') + '" data-i="' + i + '"><span class="slash__icon">' + esc(it.icon) + '</span>' + esc(it.label) + '</button>';
      });
      this.el.innerHTML = html;
      var on = this.el.querySelector('.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    },
    move: function (d) { this.idx = (this.idx + d + this.items.length) % this.items.length; this.render(); },
    choose: function (i) {
      var it = this.items[i == null ? this.idx : i];
      var fromSlash = this.fromSlash;
      this.close();
      if (!it) return;
      if (fromSlash) {
        var view = wwView(), $f = view.state.selection.$from;
        view.dispatch(view.state.tr.delete($f.start(), $f.pos));
      }
      it.run();
      markDirty();
      if (editor.isWysiwygMode()) wwView().focus();
    },
    close: function () { this.open = false; this.fromSlash = false; if (this.el) this.el.hidden = true; }
  };

  // ───────────────────────── 선택 툴바(버블) ─────────────────────────
  var COLORS = ['#d63a3a', '#2f6fd6', '#2e9a4b', '#d9822b', '#7a4a8c'];
  var bubble = {
    el: null,
    build: function () {
      var b = this.el = el('div', 'bubble');
      b.hidden = true;
      [
        ['B', '굵게', function () { editor.exec('bold'); }, 'b'],
        ['I', '기울임', function () { editor.exec('italic'); }, 'i'],
        ['S', '취소선', function () { editor.exec('strike'); }, 's'],
        ['형광펜', '형광펜', toggleMark, 'mk'],
        ['</>', '인라인 코드', function () { editor.exec('code'); }, 'cd'],
        ['링크', '링크', addLinkFromSelection, 'ln']
      ].forEach(function (x) {
        var bt = el('button', 'bubble__btn bubble__' + x[3]); bt.type = 'button'; bt.textContent = x[0]; bt.title = x[1];
        bt.addEventListener('mousedown', function (e) { e.preventDefault(); });
        bt.addEventListener('click', function () { x[2](); markDirty(); });
        b.appendChild(bt);
      });
      b.appendChild(el('span', 'bubble__sep'));
      COLORS.forEach(function (c) {
        var bt = el('button', 'bubble__color'); bt.type = 'button'; bt.style.background = c; bt.title = '글자색';
        bt.addEventListener('mousedown', function (e) { e.preventDefault(); });
        bt.addEventListener('click', function () { editor.exec('color', { selectedColor: c }); markDirty(); });
        b.appendChild(bt);
      });
      document.body.appendChild(b);
    },
    update: function (view) {
      var sel = view.state.selection;
      if (sel.empty || sel.node || !editor.isWysiwygMode() || sel.$from.parent.type.name === 'codeBlock') { this.el.hidden = true; return; }
      var a = view.coordsAtPos(sel.from), z = view.coordsAtPos(sel.to);
      this.el.hidden = false;
      var w = this.el.offsetWidth, h = this.el.offsetHeight;
      var left = Math.min(Math.max(8, (a.left + z.left) / 2 - w / 2), window.innerWidth - w - 8);
      var top = isMobile() ? z.bottom + 10 : a.top - h - 8;
      if (top < 8) top = z.bottom + 8;
      this.el.style.left = left + 'px'; this.el.style.top = top + 'px';
    }
  };

  function addLinkFromSelection() {
    var text = editor.getSelectedText();
    modal('<h3>링크 넣기</h3><input placeholder="https://">', [{ label: '취소', value: null }, { label: '넣기', value: '$input', primary: true }]).then(function (url) {
      if (!url) return;
      if (!/^https?:\/\//.test(url) && url.charAt(0) !== '/') url = 'https://' + url;
      editor.exec('addLink', { linkUrl: url, linkText: text || url });
      markDirty();
    });
  }

  // ───────────────────────── 블록 핸들(＋ ⋮⋮) ─────────────────────────
  var handle = {
    el: null, menu: null, pos: null, index: null,
    build: function () {
      var h = this.el = el('div', 'blk-handle');
      h.hidden = true;
      h.innerHTML = '<button type="button" class="blk-handle__add" title="아래에 블록 추가">＋</button><button type="button" class="blk-handle__grip" title="블록 메뉴 (이동·복제·삭제)">⋮⋮</button>';
      var self = this;
      h.addEventListener('mousedown', function (e) { e.preventDefault(); });
      h.querySelector('.blk-handle__add').onclick = function () { self.addBelow(); };
      h.querySelector('.blk-handle__grip').onclick = function (e) { self.openMenu(e.currentTarget); };
      var m = this.menu = el('div', 'blk-menu');
      m.hidden = true;
      [['↑ 위로 이동', 'up'], ['↓ 아래로 이동', 'down'], ['⧉ 복제', 'dup'], ['＋ 아래에 블록 추가', 'add'], ['🗑 삭제', 'del']].forEach(function (x) {
        var bt = el('button', 'blk-menu__item' + (x[1] === 'del' ? ' danger' : '')); bt.type = 'button'; bt.textContent = x[0];
        bt.addEventListener('mousedown', function (e) { e.preventDefault(); });
        bt.onclick = function () { m.hidden = true; self.act(x[1]); };
        m.appendChild(bt);
      });
      document.body.appendChild(m);
      document.addEventListener('mousedown', function (e) { if (!m.contains(e.target) && !h.contains(e.target)) m.hidden = true; });
      document.addEventListener('touchstart', function (e) { if (!m.contains(e.target) && !h.contains(e.target)) m.hidden = true; }, { passive: true });
    },
    container: function () { return document.querySelector('.toastui-editor-ww-container .toastui-editor'); },
    showFor: function (index) {
      var view = wwView(), doc = view.state.doc;
      if (index == null || index < 0 || index >= doc.childCount || !editor.isWysiwygMode()) return this.hide();
      var pos = 0;
      for (var i = 0; i < index; i++) pos += doc.child(i).nodeSize;
      var dom = view.nodeDOM(pos);
      var box = this.container();
      if (!dom || !dom.getBoundingClientRect || !box) return this.hide();
      if (this.el.parentNode !== box) { box.appendChild(this.el); box.addEventListener('scroll', function () { if (handle.index != null) handle.showFor(handle.index); }); }
      this.pos = pos; this.index = index;
      var br = box.getBoundingClientRect(), r = dom.getBoundingClientRect();
      var top = r.top - br.top + box.scrollTop + Math.max(0, Math.min(r.height, 30) / 2 - 13);
      this.el.hidden = false;
      this.el.style.top = top + 'px';
    },
    hide: function () { if (this.el) this.el.hidden = true; this.index = null; },
    openMenu: function (anchor) {
      var r = anchor.getBoundingClientRect(), m = this.menu;
      m.hidden = false;
      m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px';
      var top = r.bottom + 4;
      if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
      m.style.top = top + 'px';
    },
    addBelow: function () {
      var view = wwView(), st = view.state;
      if (this.index == null) return;
      var at = this.pos + st.doc.child(this.index).nodeSize;
      var tr = st.tr.insert(at, st.schema.nodes.paragraph.create());
      view.dispatch(tr.setSelection(textSel(tr.doc, at + 1)).scrollIntoView());
      view.focus();
      slash.openAtCursor();
    },
    act: function (what) {
      var view = wwView(), st = view.state, doc = st.doc, i = this.index, pos = this.pos;
      if (i == null || i >= doc.childCount) return;
      if (what === 'add') return this.addBelow();
      var node = doc.child(i), tr = st.tr;
      if (what === 'del') {
        tr.delete(pos, pos + node.nodeSize);
        if (!tr.doc.childCount) tr.insert(0, st.schema.nodes.paragraph.create());
        tr.setSelection(textSel(tr.doc, Math.min(pos + 1, tr.doc.content.size)));
      } else if (what === 'dup') {
        tr.insert(pos + node.nodeSize, node);
        i++;
      } else if (what === 'up') {
        if (i === 0) return;
        var prev = doc.child(i - 1);
        tr.delete(pos, pos + node.nodeSize).insert(pos - prev.nodeSize, node);
        i--;
      } else if (what === 'down') {
        if (i >= doc.childCount - 1) return;
        var next = doc.child(i + 1);
        tr.delete(pos, pos + node.nodeSize).insert(pos + next.nodeSize, node);
        i++;
      }
      view.dispatch(tr.scrollIntoView());
      markDirty();
      var self = this;
      setTimeout(function () { if (what === 'del') self.hide(); else self.showFor(i); }, 0);
    }
  };
  function handleFromDOM(target) {
    if (!handle.menu.hidden) return;
    var view = wwView(), root = view.dom, n = target;
    if (handle.el.contains(target)) return;
    while (n && n.parentNode !== root) n = n.parentNode;
    if (!n) return;
    var doc = view.state.doc;
    for (var i = 0, pos = 0; i < doc.childCount; pos += doc.child(i).nodeSize, i++) {
      if (view.nodeDOM(pos) === n) return handle.showFor(i);
    }
  }
  function handleFromSelection(view) {
    if (!handle.menu.hidden) return;
    var sel = view.state.selection;
    if (sel.node && sel.$from.depth === 0) return handle.showFor(sel.$from.index(0));
    if (sel.$from.depth >= 1) handle.showFor(sel.$from.index(0));
  }

  // ───────────────────────── 이미지(크기 조절) ─────────────────────────
  function splitWidth(url) {
    var m = String(url || '').match(/^(.*?)#w=(\d+)(%25|%)?$/);
    return m ? { base: m[1], w: m[2] + (m[3] ? '%' : '') } : { base: url, w: '' };
  }
  function cssWidth(w) { return w ? (/%$/.test(w) ? w : w + 'px') : ''; }
  function ImageView(node, view, getPos) {
    this.node = node; this.view = view; this.getPos = getPos;
    var dom = this.dom = el('span', 'img-wrap');
    dom.contentEditable = 'false';
    var img = this.img = el('img');
    img.draggable = false;
    var grip = this.grip = el('span', 'img-wrap__grip');
    var bar = this.bar = el('span', 'img-wrap__bar');
    var self = this;
    [['25%', '25%'], ['50%', '50%'], ['75%', '75%'], ['100%', '100%'], ['원래', '']].forEach(function (x) {
      var b = el('button'); b.type = 'button'; b.textContent = x[0];
      b.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
      b.addEventListener('click', function (e) { e.stopPropagation(); self.commit(x[1]); });
      bar.appendChild(b);
    });
    var del = el('button', 'danger'); del.type = 'button'; del.textContent = '삭제';
    del.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
    del.addEventListener('click', function (e) {
      e.stopPropagation();
      var pos = self.getPos();
      self.view.dispatch(self.view.state.tr.delete(pos, pos + self.node.nodeSize));
      markDirty();
    });
    bar.appendChild(del);
    dom.appendChild(img); dom.appendChild(grip); dom.appendChild(bar);
    this.render();

    img.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var v = self.view;
      v.dispatch(v.state.tr.setSelection(nodeSel(v.state.doc, self.getPos())));
      v.focus();
    });
    img.addEventListener('touchend', function (e) {
      var v = self.view;
      v.dispatch(v.state.tr.setSelection(nodeSel(v.state.doc, self.getPos())));
      e.preventDefault();
    });
    grip.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var startX = e.clientX, startW = dom.getBoundingClientRect().width;
      var maxW = self.view.dom.clientWidth - 40;
      try { grip.setPointerCapture(e.pointerId); } catch (err) { }
      dom.classList.add('resizing');
      function mv(ev) { var w = Math.round(Math.max(40, Math.min(maxW, startW + ev.clientX - startX))); dom.style.width = w + 'px'; img.style.width = '100%'; self.label(w + 'px'); }
      function up() {
        grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
        dom.classList.remove('resizing');
        self.commit(String(Math.round(dom.getBoundingClientRect().width)));
      }
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
  }
  ImageView.prototype.render = function () {
    var s = splitWidth(this.node.attrs.imageUrl);
    if (this.img.getAttribute('src') !== s.base) this.img.src = s.base;
    this.img.alt = this.node.attrs.altText || '';
    this.dom.style.width = cssWidth(s.w);
    this.img.style.width = s.w ? '100%' : '';
    this.label(s.w ? cssWidth(s.w) : '원래 크기');
  };
  ImageView.prototype.label = function (t) { this.dom.setAttribute('data-size', t); };
  ImageView.prototype.commit = function (w) {
    var s = splitWidth(this.node.attrs.imageUrl), pos = this.getPos();
    var tr = this.view.state.tr.setNodeMarkup(pos, null, Object.assign({}, this.node.attrs, { imageUrl: s.base + (w ? '#w=' + w : '') }));
    this.view.dispatch(tr.setSelection(nodeSel(tr.doc, pos)));
    markDirty();
  };
  ImageView.prototype.update = function (node) { if (node.type !== this.node.type) return false; this.node = node; this.render(); return true; };
  ImageView.prototype.selectNode = function () { this.dom.classList.add('sel'); };
  ImageView.prototype.deselectNode = function () { this.dom.classList.remove('sel'); };
  ImageView.prototype.stopEvent = function (e) { return this.bar.contains(e.target) || e.target === this.grip; };
  ImageView.prototype.ignoreMutation = function () { return true; };

  // ───────────────────────── 업로드 ─────────────────────────
  function mediaPath(kind, ext) {
    var d = new Date(), dir = kind === 'video' ? CFG.videoDir : CFG.imgDir;
    return '/' + dir + '/' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + stamp() + '-' + Math.random().toString(36).slice(2, 6) + '.' + ext;
  }
  function extOf(file) {
    if (file.name && /\.([a-z0-9]+)$/i.test(file.name)) return file.name.match(/\.([a-z0-9]+)$/i)[1].toLowerCase();
    return ((file.type || '').split('/')[1] || 'bin').replace('jpeg', 'jpg').replace('svg+xml', 'svg').replace('quicktime', 'mov');
  }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; }
  function canvasBlob(c, type, q) { return new Promise(function (res) { c.toBlob(function (b) { res(b); }, type, q); }); }
  // 큰 사진은 가로 IMG_MAX_W 이하로 줄이고 WebP/PNG 중 더 작은 쪽으로 저장한다. GIF·SVG는 그대로 둔다.
  function prepareImage(file) {
    if (!/^image\/(png|jpeg|webp|bmp)$/.test(file.type || '')) return Promise.resolve(file);
    var url = URL.createObjectURL(file);
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = url; })
      .then(function (im) {
        var w = im.naturalWidth, h = im.naturalHeight;
        if (!w || (w <= IMG_MAX_W && file.size <= IMG_KEEP_BYTES)) return file;
        var scale = Math.min(1, IMG_MAX_W / w), c = document.createElement('canvas');
        c.width = Math.round(w * scale); c.height = Math.round(h * scale);
        var ctx = c.getContext('2d');
        if (!/png|webp/.test(file.type)) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(im, 0, 0, c.width, c.height);
        return Promise.all([canvasBlob(c, 'image/webp', 0.9), canvasBlob(c, 'image/png')]).then(function (bs) {
          var cands = bs.filter(function (b) { return b && b.size; });
          if (scale === 1) cands.push(file);          // 줄일 필요가 없으면 원본보다 작을 때만 바꾼다
          cands.sort(function (a, b) { return a.size - b.size; });
          return cands[0] || file;
        });
      })
      .catch(function () { return file; })
      .then(function (r) { URL.revokeObjectURL(url); return r; });
  }
  function uploadBlob(file, kind) {
    var max = kind === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB, before = file.size;
    if (kind === 'image') setStatus('사진 최적화 중…');
    var prep = kind === 'image' ? prepareImage(file) : Promise.resolve(file);
    return prep.then(function (f) {
      var mb = f.size / 1024 / 1024;
      if (mb > max) throw new Error(mb.toFixed(1) + 'MB — ' + max + 'MB 이하만 올릴 수 있어요.' + (kind === 'video' ? ' 긴 영상은 YouTube에 올린 뒤 "YouTube 영상" 블록을 쓰세요.' : ''));
      var path = mediaPath(kind, extOf(f)), shrunk = f !== file;
      setStatus((kind === 'video' ? '영상' : '사진') + ' 업로드 중… ' + (shrunk ? kb(before) + ' → ' + kb(f.size) : kb(f.size)));
      return blobToB64(f)
        .then(function (b64) { return gh('/git/blobs', { method: 'POST', body: { content: b64, encoding: 'base64' } }); })
        .then(function (res) {
          var url = URL.createObjectURL(f);
          cur.pending[path] = { sha: res.sha, url: url };
          setStatus(shrunk ? '사진 압축 ' + kb(before) + ' → ' + kb(f.size) : '');
          return { path: path, url: url };
        });
    }).catch(function (e) { setStatus(''); throw e; });
  }
  function onImage(blob, callback) {
    uploadBlob(blob, 'image').then(function (r) { callback(r.url, ''); markDirty(); })
      .catch(function (e) { toast('이미지 업로드 실패: ' + e.message, true, 8000); });
  }
  function insertVideo(file) {
    return uploadBlob(file, 'video').then(function (r) {
      insertMarkdown('<figure class="video"><video src="' + r.url + '" controls playsinline preload="metadata" style="max-width: 100%"></video></figure>');
    }).catch(function (e) { toast('영상 업로드 실패: ' + e.message, true, 9000); });
  }
  function onMediaFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    var videos = list.filter(function (f) { return /^video\//.test(f.type); });
    if (!videos.length) return false;
    videos.reduce(function (p, f) { return p.then(function () { return insertVideo(f); }); }, Promise.resolve());
    return true;
  }
  function pickFile(accept) {
    var inp = el('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = true;
    inp.onchange = function () {
      Array.prototype.slice.call(inp.files || []).reduce(function (p, f) {
        return p.then(function () {
          if (/^video\//.test(f.type)) return insertVideo(f);
          return uploadBlob(f, 'image').then(function (r) { insertMarkdown('![](' + r.url + ')'); })
            .catch(function (e) { toast('이미지 업로드 실패: ' + e.message, true, 8000); });
        });
      }, Promise.resolve());
    };
    inp.click();
  }
  function youtubeId(url) {
    var m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  function askYoutube() {
    modal('<h3>YouTube 영상 넣기</h3><p class="muted">영상 주소를 붙여넣으세요.</p><input placeholder="https://www.youtube.com/watch?v=...">',
      [{ label: '취소', value: null }, { label: '넣기', value: '$input', primary: true }]).then(function (url) {
      if (!url) return;
      var id = youtubeId(url);
      if (!id) return toast('YouTube 주소를 인식하지 못했습니다.', true);
      insertMarkdown('<iframe src="https://www.youtube.com/embed/' + id + '" width="640" height="360" style="max-width: 100%" frameborder="0" allowfullscreen></iframe>');
    });
  }

  // ───────────────────────── 편집기 ─────────────────────────
  function toggleMark() {
    if (editor.isWysiwygMode()) {
      var view = wwView(), st = view.state, sel = st.selection, mt = st.schema.marks.mark;
      if (!mt || sel.empty) return toast('형광펜을 칠할 글자를 먼저 선택하세요');
      var tr = st.doc.rangeHasMark(sel.from, sel.to, mt)
        ? st.tr.removeMark(sel.from, sel.to, mt)
        : st.tr.addMark(sel.from, sel.to, mt.create({ htmlAttrs: {}, htmlInline: true }));
      view.dispatch(tr);
      view.focus();
    } else {
      var text = editor.getSelectedText();
      if (!text) return toast('형광펜을 칠할 글자를 먼저 선택하세요');
      var m = text.match(/^<mark>([\s\S]*)<\/mark>$/);
      editor.replaceSelection(m ? m[1] : '<mark>' + text + '</mark>');
    }
  }
  var ICON_UNDO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
  var ICON_REDO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>';
  function toolbarButton(label, title, cls, fn) {
    var b = el('button', 'toastui-editor-toolbar-icons tb-text ' + cls);
    b.type = 'button'; if (/^</.test(label)) b.innerHTML = label; else b.textContent = label; b.setAttribute('aria-label', title);
    b.addEventListener('mousedown', function (e) { e.preventDefault(); fn(); });
    return b;
  }

  function createEditor() {
    editor = new toastui.Editor({
      el: $('editor'),
      height: '600px',
      initialEditType: 'wysiwyg',
      previewStyle: 'tab',
      hideModeSwitch: true,
      language: 'ko-KR',
      usageStatistics: false,
      placeholder: "내용을 입력하세요. '/'를 누르면 블록 메뉴가 열립니다.",
      plugins: [toastui.colorSyntax, blogPlugin],
      customHTMLSanitizer: sanitize,
      customHTMLRenderer: HTML_RENDERER,
      toolbarItems: [
        [{ name: 'undo', tooltip: '실행 취소 (Ctrl+Z)', el: toolbarButton(ICON_UNDO, '실행 취소', 'tb-undo', function () { editor.exec('undo'); }) },
          { name: 'redo', tooltip: '다시 실행 (Ctrl+Y)', el: toolbarButton(ICON_REDO, '다시 실행', 'tb-redo', function () { editor.exec('redo'); }) }],
        ['heading', 'bold', 'italic', 'strike'],
        [{ name: 'mark', tooltip: '형광펜', el: toolbarButton('형광펜', '형광펜', 'tb-mark', toggleMark) }],
        ['hr', 'quote'],
        ['ul', 'ol', 'task'],
        ['table', 'image', 'link'],
        ['code', 'codeblock']
      ],
      hooks: { addImageBlobHook: onImage },
      events: { change: function () { if (!suppressChange) markDirty(); clearTimeout(teaserTimer); teaserTimer = setTimeout(refreshTeaser, 700); } }
    });
    fitEditor();
    window.addEventListener('resize', fitEditor);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fitEditor);
    // 마크다운 모드에서도 영상 붙여넣기 지원
    $('editor').addEventListener('paste', function (e) {
      if (editor.isWysiwygMode()) return;
      if (onMediaFiles(e.clipboardData && e.clipboardData.files)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  function fitEditor() {
    var box = $('editor');
    var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    var h = vh - box.getBoundingClientRect().top - (isMobile() ? 6 : 14);
    editor.setHeight(Math.max(isMobile() ? 260 : 360, h) + 'px');
  }

  function resetHistory() {
    [editor.wwEditor && editor.wwEditor.view, editor.mdEditor && editor.mdEditor.view].forEach(function (v) {
      if (!v) return;
      var s = v.state;
      v.updateState(s.constructor.create({ schema: s.schema, doc: s.doc, plugins: s.plugins, selection: s.selection }));
    });
  }
  function hideFloating() { handle.hide(); bubble.el.hidden = true; slash.close(); }
  function setRaw(src) {
    suppressChange = true;
    editor.setMarkdown(src, false);
    suppressChange = false;
    resetHistory();
    hideFloating();
  }
  function setBody(src) { setRaw(loadTransform(src)); }
  function getBody() { return saveTransform(editor.getMarkdown()); }

  function setMode(mode, silent) {
    if (mode === 'wysiwyg' && cur.risky && !silent) {
      return confirmBox('보기 편집으로 전환할까요?',
        '이 글에는 보기 편집에서 사라질 수 있는 HTML(<code>' + esc(cur.riskyTags.join(', ')) + '</code>)이 있습니다. ' +
        '전환하면 해당 부분이 바뀌거나 삭제될 수 있습니다.', '그래도 전환').then(function (ok) {
        if (ok) { cur.risky = false; $('riskNote').hidden = true; setMode('wysiwyg', true); }
      });
    }
    suppressChange = true;
    editor.changeMode(mode, true);
    suppressChange = false;
    hideFloating();
    document.querySelectorAll('.mode button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === mode); });
  }

  // 마크다운 조각을 커서 위치에 삽입(빈 줄이면 그 자리를 대체)
  function insertMarkdown(src) {
    if (editor.isWysiwygMode()) {
      var tmp = el('div');
      tmp.style.display = 'none';
      document.body.appendChild(tmp);
      var t = new toastui.Editor({ el: tmp, initialEditType: 'markdown', initialValue: src, usageStatistics: false, customHTMLRenderer: HTML_RENDERER, customHTMLSanitizer: sanitize });
      var json = t.convertor.toWysiwygModel(t.toastMark.getRootNode()).toJSON();
      t.destroy(); tmp.remove();
      var view = wwView(), st = view.state;
      var frag = st.schema.nodeFromJSON(json).content;
      var $f = st.selection.$from, tr, at;
      if ($f.depth >= 1) {
        var idx = $f.index(0), node = st.doc.child(idx), start = $f.before(1);
        if (node.type.name === 'paragraph' && !node.content.size) { tr = st.tr.replaceWith(start, start + node.nodeSize, frag); at = start; }
        else { at = start + node.nodeSize; tr = st.tr.insert(at, frag); }
      } else { at = st.selection.from; tr = st.tr.insert(at, frag); }
      if (at + frag.size >= tr.doc.content.size) tr.insert(tr.doc.content.size, st.schema.nodes.paragraph.create());
      tr.setSelection(textSel(tr.doc, at + 1));
      view.dispatch(tr.scrollIntoView());
      view.focus();
    } else {
      editor.insertText('\n\n' + toDisplay(src) + '\n\n');
    }
    markDirty();
  }

  // ───────────────────────── 메타 ─────────────────────────
  function catInfo(name) { return CATEGORIES.filter(function (c) { return c.name === name; })[0]; }
  function readMeta() {
    return {
      title: $('title').value.trim(), excerpt: $('excerpt').value.trim(), category: $('category').value,
      tags: $('tags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      permalink: $('permalink').value.trim(), toc: $('toc').checked, tocSticky: $('tocSticky').checked,
      date: $('date').value || today(), modified: $('modified').value || today()
    };
  }
  function writeMeta(m) {
    $('title').value = m.title || ''; $('excerpt').value = m.excerpt || '';
    $('category').value = m.category || CATEGORIES[0].name;
    $('tags').value = (m.tags || []).join(', '); $('permalink').value = m.permalink || '';
    $('toc').checked = m.toc !== false; $('tocSticky').checked = m.tocSticky !== false;
    $('date').value = m.date || today(); $('modified').value = m.modified || today();
    updateFilePreview();
  }
  var PERMALINK_RE = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*\/$/;
  function slugFromPermalink(p) { return p.replace(/^\/|\/$/g, '').replace(/\//g, '-'); }
  function newPath(meta) { return CFG.postsDir + '/' + meta.date + '-' + slugFromPermalink(meta.permalink) + '.md'; }
  function updateFilePreview() {
    var m = readMeta(), ok = PERMALINK_RE.test(m.permalink);
    $('permalink').classList.toggle('invalid', !!m.permalink && !ok);
    $('permalinkHint').textContent = m.permalink && !ok ? '형식: /영문소문자-숫자/  예) /sdview/pricing/' : '';
    $('filePreview').textContent = cur.path || (ok ? newPath(m) + '  (비공개·예약이면 ' + draftPathFor(m) + ')' : '주소를 입력하면 정해집니다');
  }
  function onCategoryChange(init) {
    var c = catInfo($('category').value), p = $('permalink').value.trim();
    if (c && !cur.path) {
      var rest = p.replace(/^\/[a-z0-9-]*\/?/, '');
      if (!p || CATEGORIES.some(function (x) { return p === '/' + x.prefix + '/' || p.indexOf('/' + x.prefix + '/') === 0; })) $('permalink').value = '/' + c.prefix + '/' + rest;
      var curTags = $('tags').value.trim();
      if (!curTags || CATEGORIES.some(function (x) { return x.tags.join(', ') === curTags; })) $('tags').value = c.tags.join(', ');
    }
    if (init === true) updateFilePreview(); else markDirty();
  }

  // ───────────────────────── 임시저장 ─────────────────────────
  function draftKey() { return DRAFT_PREFIX + (cur.path || 'new'); }
  function markDirty() {
    dirty = true;
    updateFilePreview();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 800);
  }
  function saveDraft() {
    if (!cur || !dirty) return;
    var src = toCanonical(editor.getMarkdown());
    if (!cur.path && !src.trim() && !$('title').value.trim()) return;
    var pend = {};
    referencedPending(src).forEach(function (p) { pend[p] = cur.pending[p].sha; });
    try {
      localStorage.setItem(draftKey(), JSON.stringify({
        meta: readMeta(), md: src, pending: pend, baseSha: cur.sha, wwAuthored: cur.wwAuthored, risky: cur.risky, riskyTags: cur.riskyTags,
        mode: editor.isWysiwygMode() ? 'wysiwyg' : 'markdown', teaser: cur.teaser, teaserTouched: cur.teaserTouched, savedAt: Date.now()
      }));
      setStatus('임시저장됨 ' + new Date().toTimeString().slice(0, 5));
    } catch (e) { setStatus('임시저장 실패(저장공간 부족)'); }
  }
  function clearDraft() { localStorage.removeItem(draftKey()); }
  function mimeOf(p) {
    var ext = p.split('.').pop().toLowerCase();
    return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', png: 'image/png', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' })[ext] || 'application/octet-stream';
  }
  function restoreDraft(d) {
    var paths = Object.keys(d.pending || {});
    return Promise.all(paths.map(function (p) {
      return gh('/git/blobs/' + d.pending[p]).then(function (b) {
        cur.pending[p] = { sha: d.pending[p], url: URL.createObjectURL(new Blob([b64ToBytes(b.content)], { type: mimeOf(p) })) };
      }).catch(function () { });
    })).then(function () {
      cur.wwAuthored = d.wwAuthored !== false;
      if (d.risky != null) { cur.risky = d.risky; cur.riskyTags = d.riskyTags || []; $('riskNote').hidden = !cur.risky; }
      writeMeta(d.meta);
      setMode(d.mode === 'markdown' ? 'markdown' : 'wysiwyg', true);
      setRaw(toDisplay(d.md));   // 임시저장본은 편집기 형식 그대로
      if (d.teaser != null) { cur.teaser = d.teaser; cur.teaserTouched = !!d.teaserTouched; }
      refreshTeaser();
      dirty = true;
    });
  }
  function maybeRestore() {
    var raw = localStorage.getItem(draftKey());
    if (!raw) return Promise.resolve(false);
    var d; try { d = JSON.parse(raw); } catch (e) { return Promise.resolve(false); }
    var when = new Date(d.savedAt).toLocaleString('ko-KR');
    return modal('<h3>임시저장된 글이 있어요</h3><p>' + esc(when) + '에 저장된 내용을 이어서 쓸까요?</p>' +
      (cur.path && d.baseSha && d.baseSha !== cur.sha ? '<p class="muted">※ 그 사이 GitHub의 원본이 바뀌었습니다. 이어 쓰면 원본 변경분을 덮어쓸 수 있어요.</p>' : ''),
      [{ label: '버리기', value: 'discard' }, { label: '이어 쓰기', value: 'restore', primary: true }]
    ).then(function (v) {
      if (v === 'restore') return restoreDraft(d).then(function () { return true; });
      clearDraft();
      return false;
    });
  }

  // ───────────────────────── 글 열기 ─────────────────────────
  function leaveCurrent() { if (dirty) saveDraft(); closeDrawers(); }

  function openNew() {
    leaveCurrent();
    cur = newDoc();
    highlight(null);
    $('fileLabel').textContent = '새 글';
    $('viewLink').hidden = true;
    $('riskNote').hidden = true;
    writeMeta({ category: CATEGORIES[0].name, date: today(), modified: today() });
    setMode('wysiwyg', true);
    setBody('');
    renderPubState(); refreshTeaser();
    dirty = false;
    return maybeRestore().then(function (restored) {
      if (!restored) onCategoryChange(true);
      dirty = restored;
      if (!isMobile()) $('title').focus();
    });
  }

  function openPost(p) {
    leaveCurrent();
    setStatus('불러오는 중…');
    return gh('/contents/' + encPath(p.path) + '?ref=' + CFG.branch).then(function (file) {
      var parsed = parsePost(b64ToUtf8(file.content)), fm = parsed.fm;
      cur = newDoc();
      cur.path = p.path; cur.sha = file.sha; cur.crlf = parsed.crlf; cur.extra = fm;
      cur.origDate = String(fm.date || '');
      cur.publishAt = fm.publish_at ? String(fm.publish_at) : '';
      cur.status = isDraftPath(p.path) ? (cur.publishAt ? 'scheduled' : 'private') : 'post';
      cur.teaser = (fm.header && (fm.header.teaser || fm.header.og_image)) || '';
      var cats = flat(fm.categories);
      if (cats[0] && !catInfo(cats[0]) && !Array.prototype.some.call($('category').options, function (o) { return o.value === cats[0]; })) {
        var o = el('option'); o.value = o.textContent = cats[0]; $('category').appendChild(o);
      }
      writeMeta({
        title: fm.title, excerpt: fm.excerpt, category: cats[0], tags: flat(fm.tags), permalink: fm.permalink,
        toc: fm.toc !== false && fm.toc !== 'false', tocSticky: fm.toc_sticky !== false && fm.toc_sticky !== 'false',
        date: String(fm.date || '').slice(0, 10), modified: today()
      });
      cur.riskyTags = riskyHtml(parsed.body);
      cur.risky = cur.riskyTags.length > 0;
      cur.wwAuthored = !cur.risky;
      var why = '';
      if (cur.risky) why = 'HTML(<code>' + esc(cur.riskyTags.join(', ')) + '</code>)이 있어';
      else {
        // 보기 편집으로 열었다가 그대로 저장해도 원문과 같은지 미리 확인
        setMode('wysiwyg', true);
        setBody(parsed.body);
        if (getBody().trim() !== parsed.body.trim()) {
          cur.risky = true; cur.wwAuthored = false; cur.riskyTags = ['format'];
          why = '보기 편집에서 바뀌는 서식이 있어';
        }
      }
      $('riskNote').hidden = !cur.risky;
      $('riskNote').innerHTML = '이 글에는 ' + why + ' 원본 보존을 위해 <b>Markdown 모드</b>로 열었습니다. 보기 편집으로 바꾸면 일부 서식이 달라질 수 있습니다.';
      setMode(cur.risky ? 'markdown' : 'wysiwyg', true);
      setBody(parsed.body);
      $('fileLabel').textContent = p.path;
      $('viewLink').href = CFG.site + (fm.permalink || '/');
      $('viewLink').hidden = cur.status !== 'post';
      renderPubState(); refreshTeaser();
      highlight(p.path);
      dirty = false;
      setStatus('');
      return maybeRestore();
    }).catch(function (e) { setStatus(''); toast('글을 불러오지 못했습니다: ' + e.message, true); });
  }

  // ───────────────────────── 글 목록 ─────────────────────────
  function isDraftPath(path) { return String(path || '').indexOf(CFG.draftsDir + '/') === 0; }
  function listDir(dir) {
    return gh('/contents/' + dir + '?ref=' + CFG.branch).catch(function (e) { if (e.status === 404) return []; throw e; });
  }
  var postsMetaLoaded = false;
  function loadPosts() {
    postsMetaLoaded = false;
    return Promise.all([listDir(CFG.postsDir), listDir(CFG.draftsDir)]).then(function (lists) {
      posts = lists[0].concat(lists[1]).filter(function (f) { return /\.(md|markdown)$/.test(f.name); }).map(function (f) {
        var draft = isDraftPath(f.path);
        return { path: f.path, name: f.name, sha: f.sha, title: f.name.replace(/\.md$/, ''), date: draft ? '' : f.name.slice(0, 10), status: draft ? 'private' : 'post', publishAt: '' };
      });
      renderList();
      var i = 0;
      (function next() {
        var batch = posts.slice(i, i + 6); i += 6;
        if (!batch.length) { postsMetaLoaded = true; return; }
        Promise.all(batch.map(function (p) {
          return gh('/contents/' + encPath(p.path) + '?ref=' + CFG.branch).then(function (f) {
            var fm = parsePost(b64ToUtf8(f.content)).fm;
            p.title = fm.title || p.title; p.category = flat(fm.categories)[0] || ''; p.date = String(fm.date || p.date).slice(0, 10);
            if (p.status !== 'post' && fm.publish_at) { p.status = 'scheduled'; p.publishAt = String(fm.publish_at); }
          }).catch(function () { });
        })).then(function () { renderList(); next(); });
      })();
    }).catch(function (e) { $('postList').innerHTML = '<li class="muted">목록을 불러오지 못했습니다: ' + esc(e.message) + '</li>'; });
  }
  function badge(p) {
    if (p.status === 'scheduled') return '<span class="badge badge--sched">예약 ' + esc(fmtKst(p.publishAt)) + '</span>';
    if (p.status === 'private') return '<span class="badge badge--private">비공개</span>';
    return '';
  }
  var treeClosed = (function () { try { return JSON.parse(localStorage.getItem(TREE_KEY) || '{}'); } catch (e) { return {}; } })();
  function postItem(p) {
    return '<li class="post' + (cur && cur.path === p.path ? ' on' : '') + '" data-path="' + esc(p.path) + '">' + badge(p) + '<span class="t">' + esc(p.title) +
      '</span><span class="d">' + esc(p.date || '') + (p.status !== 'post' && p.category ? ' · ' + esc(p.category) : '') + '</span></li>';
  }
  function treeNode(id, label, items, inner, level, searching) {
    var open = searching || !treeClosed[id];
    return '<li class="tree tree--' + level + (open ? ' open' : '') + '" data-node="' + esc(id) + '">' +
      '<button type="button" class="tree__head"><span class="tree__caret" aria-hidden="true"></span><span class="tree__label">' + esc(label) +
      '</span><span class="tree__count">' + items.length + '</span></button><ul class="tree__kids">' + inner + '</ul></li>';
  }
  function renderList() {
    var qv = $('search').value.trim().toLowerCase(), searching = !!qv;
    var list = posts.filter(function (p) { return !qv || (p.title + ' ' + (p.category || '')).toLowerCase().indexOf(qv) >= 0; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.name < b.name ? 1 : -1); });
    var drafts = list.filter(function (p) { return p.status !== 'post'; }), pub = list.filter(function (p) { return p.status === 'post'; });
    var html = '', known = [];
    if (drafts.length) html += treeNode('drafts', '비공개 · 예약', drafts, drafts.map(postItem).join(''), 1, searching);
    GROUPS.forEach(function (g) {
      known = known.concat(g.cats);
      var inGroup = pub.filter(function (p) { return g.cats.indexOf(p.category) >= 0; });
      if (!inGroup.length) return;
      var sub = g.cats.map(function (c) {
        var ps = inGroup.filter(function (p) { return p.category === c; });
        return ps.length ? treeNode(g.name + '/' + c, c, ps, ps.map(postItem).join(''), 2, searching) : '';
      }).join('');
      html += treeNode(g.name, g.name, inGroup, sub, 1, searching);
    });
    var rest = pub.filter(function (p) { return known.indexOf(p.category) < 0; });
    if (rest.length) {
      var cats = [];
      rest.forEach(function (p) { var c = p.category || '분류 불러오는 중'; if (cats.indexOf(c) < 0) cats.push(c); });
      html += treeNode('etc', '기타', rest, cats.map(function (c) {
        var ps = rest.filter(function (p) { return (p.category || '분류 불러오는 중') === c; });
        return treeNode('etc/' + c, c, ps, ps.map(postItem).join(''), 2, searching);
      }).join(''), 1, searching);
    }
    $('postList').innerHTML = html || '<li class="muted">' + (qv ? '검색 결과가 없습니다' : '글이 없습니다') + '</li>';
  }
  function toggleNode(li) {
    li.classList.toggle('open');
    treeClosed[li.dataset.node] = !li.classList.contains('open');
    if (!treeClosed[li.dataset.node]) delete treeClosed[li.dataset.node];
    try { localStorage.setItem(TREE_KEY, JSON.stringify(treeClosed)); } catch (e) { }
  }
  function highlight(path) {
    document.querySelectorAll('#postList li.post').forEach(function (li) { li.classList.toggle('on', li.dataset.path === path); });
  }

  // ───────────────────────── 발행 ─────────────────────────
  // ── 시간(한국 표준시) ──
  function kstParts(d) {
    var k = new Date(d.getTime() + 9 * 3600 * 1000);
    return { y: k.getUTCFullYear(), m: pad(k.getUTCMonth() + 1), d: pad(k.getUTCDate()), h: pad(k.getUTCHours()), i: pad(k.getUTCMinutes()), s: pad(k.getUTCSeconds()) };
  }
  function kstDate(d) { var k = kstParts(d); return k.y + '-' + k.m + '-' + k.d; }
  function kstStamp(d) { var k = kstParts(d); return k.y + '-' + k.m + '-' + k.d + ' ' + k.h + ':' + k.i + ':' + k.s + ' +0900'; }
  function kstIso(d) { var k = kstParts(d); return k.y + '-' + k.m + '-' + k.d + 'T' + k.h + ':' + k.i + ':00+09:00'; }
  function kstInput(d) { var k = kstParts(d); return k.y + '-' + k.m + '-' + k.d + 'T' + k.h + ':' + k.i; }
  function parseKstInput(v) { return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? new Date(v + ':00+09:00') : null; }
  function fmtKst(iso) { var d = new Date(iso); if (isNaN(d)) return String(iso); var k = kstParts(d); return (+k.m) + '/' + (+k.d) + ' ' + k.h + ':' + k.i; }

  function renderPubState() {
    var t = { 'new': '새 글 (아직 저장 안 됨)', post: '공개됨', 'private': '비공개 저장됨 — 블로그에 안 보임', scheduled: '예약됨 — ' + fmtKst(cur.publishAt) + ' (한국 시간) 공개' }[cur.status] || '';
    $('pubState').textContent = t;
    $('pubState').className = 'pubstate pubstate--' + cur.status;
  }

  // ── 대표 이미지 ──
  var teaserTimer = null;
  var IMG_IN_BODY = /!\[[^\]]*\]\((\/assets\/[^)\s#]+)/g;
  function bodyImages() {
    var src = toCanonical(editor.getMarkdown()), out = [], m;
    IMG_IN_BODY.lastIndex = 0;
    while ((m = IMG_IN_BODY.exec(src))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
    return out;
  }
  function displayUrl(p) { return cur.pending[p] && cur.pending[p].url ? cur.pending[p].url : RAW + p; }
  function refreshTeaser() {
    if (!cur || !editor) return;
    var sel = $('teaser'), imgs = bodyImages(), v = cur.teaser || '';
    var opts = [['', '없음'], ['auto', '본문 첫 번째 사진 (자동)']];
    imgs.forEach(function (p, i) { opts.push([p, '사진 ' + (i + 1) + ' · ' + p.split('/').pop()]); });
    if (v && v !== 'auto' && imgs.indexOf(v) < 0) opts.push([v, '현재 지정 · ' + v.split('/').pop()]);
    sel.innerHTML = opts.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    sel.value = v;
    var shown = v === 'auto' ? imgs[0] : v, pv = $('teaserPreview');
    if (shown) { if (pv.getAttribute('src') !== displayUrl(shown)) pv.src = displayUrl(shown); pv.hidden = false; }
    else { pv.hidden = true; pv.removeAttribute('src'); }
  }
  function resolveTeaser(body) {
    if (cur.teaser !== 'auto') return cur.teaser || '';
    IMG_IN_BODY.lastIndex = 0;
    var m = IMG_IN_BODY.exec(body);
    return m ? m[1] : '';
  }
  function applyTeaser(extra, body) {
    if (cur.path && !cur.teaserTouched) return;          // 기존 글은 직접 바꿨을 때만 손댄다
    var t = resolveTeaser(body), h = extra.header && typeof extra.header === 'object' ? extra.header : {};
    if (t) { h.teaser = t; h.og_image = t; } else { delete h.teaser; delete h.og_image; }
    if (Object.keys(h).length) extra.header = h; else delete extra.header;
  }

  // ── 저장 경로 ──
  function postPathFor(date, meta) { return CFG.postsDir + '/' + date + '-' + slugFromPermalink(meta.permalink) + '.md'; }
  function draftPathFor(meta) { return CFG.draftsDir + '/' + slugFromPermalink(meta.permalink) + '.md'; }
  function targetPath(mode, meta) {
    if (mode === 'post') return cur.path && !isDraftPath(cur.path) ? cur.path : postPathFor(cur.path ? today() : meta.date, meta);
    return cur.path && isDraftPath(cur.path) ? cur.path : draftPathFor(meta);
  }

  function validate(meta) {
    if (!meta.title) return '제목을 입력하세요.';
    if (!meta.category) return '카테고리를 선택하세요.';
    if (!PERMALINK_RE.test(meta.permalink)) return '주소(permalink)를 /영문소문자/ 형태로 입력하세요. 예) /sdview/pricing/';
    return '';
  }

  function askMode(media) {
    var def = cur.status === 'private' || cur.status === 'scheduled' ? cur.status : 'post';
    var at = cur.publishAt && !isNaN(new Date(cur.publishAt)) ? new Date(cur.publishAt) : null;
    if (!at || at < new Date()) { at = new Date(Date.now() + 86400000); at = parseKstInput(kstDate(at) + 'T09:00'); }
    function opt(v, title, desc, extra) {
      return '<label class="pubopt"><input type="radio" name="pubmode" value="' + v + '"' + (v === def ? ' checked' : '') + '>' +
        '<span><b>' + title + '</b><small>' + desc + '</small>' + (extra || '') + '</span></label>';
    }
    var html = '<h3>어떻게 저장할까요?</h3>' + (media ? '<p class="muted">이미지·영상 ' + media + '개 포함</p>' : '') +
      '<div class="pubopts">' +
      opt('post', '지금 공개 발행', '블로그에 바로 올라갑니다. 반영까지 1~2분.') +
      opt('scheduled', '예약 발행', '정한 시간(한국 시간)이 지나면 자동으로 공개됩니다. 보통 15분 안에 반영돼요.',
        '<input type="datetime-local" id="schedAt" data-nofocus value="' + kstInput(at) + '">') +
      opt('private', '비공개 저장', '블로그에는 안 보이고, 다른 기기에서 열어 이어 쓸 수 있어요.') +
      '</div><p class="muted" id="modeErr"></p>';
    var p = modal(html, [{ label: '취소', value: null }, {
      label: '확인', primary: true, value: function (box) {
        var r = box.querySelector('input[name=pubmode]:checked'), mode = r ? r.value : 'post';
        if (mode !== 'scheduled') return { mode: mode };
        var d = parseKstInput(box.querySelector('#schedAt').value);
        if (!d || d.getTime() < Date.now() + 60000) { box.querySelector('#modeErr').textContent = '예약 시간은 지금보다 뒤여야 합니다.'; return undefined; }
        return { mode: mode, at: d };
      }
    }]);
    var box = $('modalBox'), sched = box.querySelector('#schedAt');
    sched.addEventListener('focus', function () { box.querySelector('input[value=scheduled]').checked = true; });
    return p;
  }

  function publish() {
    var meta = readMeta(), err = validate(meta);
    if (err) { if (isMobile() && !/제목/.test(err)) openDrawer('meta'); return toast(err, true); }
    var body = getBody();
    if (!body.trim()) return toast('본문이 비어 있습니다.', true);
    if (!/^\n/.test(body)) body = '\n' + body;
    var media = referencedPending(body);
    askMode(media.length).then(function (choice) {
      if (!choice) return;
      var mode = choice.mode, path = targetPath(mode, meta), oldPath = cur.path;
      if (path !== oldPath && posts.some(function (p) { return p.path === path; })) return toast('같은 파일이 이미 있습니다: ' + path + ' — 주소(permalink)를 바꿔 주세요.', true, 8000);
      if (mode === 'post' && !oldPath && meta.date > today()) return toast('작성일이 오늘 이후입니다. 나중에 공개하려면 "예약 발행"을 쓰세요.', true, 8000);
      var warn = oldPath && !isDraftPath(oldPath) && mode !== 'post'
        ? confirmBox('블로그에서 내려갈까요?', '공개된 글을 ' + (mode === 'private' ? '비공개' : '예약') + '로 바꾸면 블로그에서 사라집니다.', '계속') : Promise.resolve(true);
      return warn.then(function (ok) { if (ok) return save(mode, choice.at, meta, body, path, oldPath, media); });
    });
  }

  function save(mode, at, meta, body, path, oldPath, media) {
    var now = new Date(), extra = JSON.parse(JSON.stringify(cur.extra || {})), date;
    if (mode === 'post') {
      if (oldPath && isDraftPath(oldPath)) { date = kstStamp(now); meta.date = kstDate(now); }               // 비공개·예약 글을 지금 공개
      else if (cur.origDate && cur.origDate.slice(0, 10) === meta.date) date = cur.origDate;              // 기존 시각 유지
      else if (meta.date === today()) date = kstStamp(now);                                                // 오늘 글은 시각까지
      else date = meta.date;
      delete extra.publish_at;
    } else if (mode === 'scheduled') {
      meta.date = kstDate(at); date = meta.date; extra.publish_at = kstIso(at);
    } else {
      date = meta.date; delete extra.publish_at;
    }
    applyTeaser(extra, body);
    var text = '---\n' + buildFrontMatter(Object.assign({}, meta, { date: date }), extra) + '\n---\n' + body;
    if (!/\n$/.test(text)) text += '\n';
    if (cur.crlf) text = text.replace(/\n/g, '\r\n');

    $('publishBtn').disabled = true;
    setStatus(mode === 'post' ? '발행 중…' : '저장 중…');
    var headSha;
    var check = !oldPath ? Promise.resolve() : gh('/contents/' + encPath(oldPath) + '?ref=' + CFG.branch).then(function (f) {
      if (f.sha !== cur.sha) {
        return confirmBox('원본이 바뀌었습니다', '이 글을 연 뒤 GitHub에서 원본이 수정되었습니다. 덮어쓸까요?', '덮어쓰기').then(function (yes) {
          if (!yes) throw new Error('CANCEL');
        });
      }
    });
    var label = { post: oldPath && !isDraftPath(oldPath) ? 'Update: ' : 'Publish: ', 'private': 'Save draft: ', scheduled: 'Schedule ' + (at ? kstStamp(at).slice(0, 16) : '') + ' KST: ' }[mode];
    return check.then(function () { return gh('/git/ref/heads/' + CFG.branch); })
      .then(function (ref) { headSha = ref.object.sha; return gh('/git/commits/' + headSha); })
      .then(function (commit) {
        var tree = [{ path: path, mode: '100644', type: 'blob', content: text }];
        if (oldPath && oldPath !== path) tree.push({ path: oldPath, mode: '100644', type: 'blob', sha: null });   // 옮기기 = 옛 파일 삭제
        media.forEach(function (p) { tree.push({ path: p.replace(/^\//, ''), mode: '100644', type: 'blob', sha: cur.pending[p].sha }); });
        return gh('/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: tree } });
      })
      .then(function (tree) { return gh('/git/commits', { method: 'POST', body: { message: label + meta.title, tree: tree.sha, parents: [headSha] } }); })
      .then(function (commit) { return gh('/git/refs/heads/' + CFG.branch, { method: 'PATCH', body: { sha: commit.sha } }).then(function () { return commit; }); })
      .then(function (commit) {
        clearDraft();
        cur.path = path;
        clearDraft();
        return gh('/contents/' + encPath(path) + '?ref=' + commit.sha).then(function (f) {
          cur.sha = f.sha; dirty = false;
          cur.status = mode; cur.publishAt = extra.publish_at || ''; cur.extra = extra;
          cur.origDate = mode === 'post' ? date : ''; cur.teaserTouched = false;
          cur.teaser = (extra.header && extra.header.teaser) || (cur.teaser === 'auto' ? '' : cur.teaser);
          writeMeta(meta);
          $('fileLabel').textContent = path;
          $('viewLink').href = CFG.site + meta.permalink; $('viewLink').hidden = mode !== 'post';
          posts = posts.filter(function (p) { return p.path !== oldPath && p.path !== path; });
          posts.unshift({ path: path, name: path.split('/').pop(), title: meta.title, category: meta.category, date: meta.date, status: mode, publishAt: cur.publishAt });
          renderList(); highlight(path); updateFilePreview(); renderPubState(); refreshTeaser();
          if (mode === 'post') { toast('발행했습니다. 블로그 반영까지 1~2분 걸립니다.'); watchBuild(commit.sha); }
          else if (mode === 'scheduled') { setStatus('예약 저장됨'); toast(fmtKst(cur.publishAt) + '(한국 시간)에 자동 공개됩니다.'); }
          else { setStatus('비공개 저장됨'); toast('비공개로 저장했습니다. 블로그에는 보이지 않습니다.'); }
        });
      })
      .catch(function (e) { setStatus(''); if (e.message !== 'CANCEL') toast('저장 실패: ' + e.message, true); })
      .then(function () { $('publishBtn').disabled = false; });
  }
  function watchBuild(sha) {
    var tries = 0;
    setStatus('블로그 반영 중…');
    (function poll() {
      tries++;
      gh('/actions/runs?head_sha=' + sha + '&per_page=5').then(function (r) {
        var run = (r.workflow_runs || [])[0];
        if (run && run.status === 'completed') {
          setStatus(run.conclusion === 'success' ? '블로그 반영 완료 ✓' : '블로그 빌드 실패');
          if (run.conclusion !== 'success') toast('블로그 빌드가 실패했습니다. GitHub → Actions에서 오류를 확인하세요.', true, 9000);
          return;
        }
        if (tries < 40) setTimeout(poll, 8000); else setStatus('');
      }).catch(function () { setStatus('발행 완료 (반영까지 1~2분)'); });
    })();
  }

  // ───────────────────────── 모바일 서랍 ─────────────────────────
  function openDrawer(which) {
    document.body.classList.remove('show-posts', 'show-meta');
    document.body.classList.add('show-' + which);
    hideFloating();
  }
  function closeDrawers() { document.body.classList.remove('show-posts', 'show-meta'); }

  // ───────────────────────── 시작 ─────────────────────────
  function buildToolbars() {
    var sel = $('skeleton');
    Object.keys(SKELETONS).forEach(function (k) { var o = el('option'); o.value = k; o.textContent = SKELETONS[k].label; sel.appendChild(o); });
    sel.onchange = function () {
      var k = sel.value; sel.value = '';
      if (!k) return;
      if (!editor.isWysiwygMode()) setMode('wysiwyg', true);
      var empty = !editor.getMarkdown().trim();
      (empty ? Promise.resolve('replace') : modal('<h3>글 뼈대 넣기</h3><p>이미 작성한 내용이 있습니다.</p>', [
        { label: '취소', value: '' }, { label: '커서 위치에 추가', value: 'insert' }, { label: '전체 바꾸기', value: 'replace', primary: true }
      ])).then(function (how) {
        if (how === 'replace') { setRaw(SKELETONS[k].md); markDirty(); }
        else if (how === 'insert') insertMarkdown(SKELETONS[k].md);
      });
    };
    $('addBlockBtn').addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('addBlockBtn').onclick = function () { slash.openAtCursor(); };
    var wrap = $('blocks');
    QUICK.forEach(function (label) {
      var it = MENU.filter(function (m) { return m.label === label; })[0];
      if (!it) return;
      var b = el('button'); b.type = 'button'; b.textContent = label.replace(' 상자', '');
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.onclick = function () { if (!editor.isWysiwygMode()) setMode('wysiwyg'); it.run(); markDirty(); };
      wrap.appendChild(b);
    });
    document.querySelectorAll('.mode button').forEach(function (b) { b.onclick = function () { setMode(b.dataset.mode); }; });
    fillCategorySelect();

    slash.el = el('div', 'slash'); slash.el.hidden = true; document.body.appendChild(slash.el);
    slash.el.addEventListener('mousedown', function (e) { e.preventDefault(); });
    slash.el.addEventListener('click', function (e) { var b = e.target.closest('.slash__item'); if (b) slash.choose(+b.dataset.i); });
    document.addEventListener('mousedown', function (e) { if (slash.open && !slash.el.contains(e.target) && e.target !== $('addBlockBtn')) slash.close(); });
    bubble.build();
    handle.build();
  }

  function bind() {
    $('newBtn').onclick = openNew;
    $('publishBtn').onclick = publish;
    $('search').oninput = renderList;
    $('postList').onclick = function (e) {
      var head = e.target.closest('.tree__head');
      if (head) { if (!$('search').value.trim()) toggleNode(head.parentElement); return; }
      var li = e.target.closest('li.post');
      if (li) openPost(posts.filter(function (p) { return p.path === li.dataset.path; })[0]);
    };
    $('category').onchange = function () { onCategoryChange(); };
    $('catManageBtn').onclick = function (e) { e.preventDefault(); openCatManager(); };
    $('catBody').onclick = onCatAction;
    $('catBody').onkeydown = function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { var b = $('catBody').querySelector('.btn--primary'); if (b) b.click(); } };
    $('catCancel').onclick = function () { $('catModal').hidden = true; };
    $('catSave').onclick = saveCategories;
    ['title', 'tags', 'permalink', 'excerpt', 'date', 'modified', 'toc', 'tocSticky'].forEach(function (id) {
      $(id).addEventListener('input', markDirty); $(id).addEventListener('change', markDirty);
    });
    $('logoutBtn').onclick = function () {
      confirmBox('토큰을 지울까요?', '이 브라우저에 저장된 GitHub 토큰을 삭제합니다. 임시저장 글은 남습니다.', '지우기').then(function (ok) {
        if (ok) { localStorage.removeItem(TOKEN_KEY); location.reload(); }
      });
    };
    $('menuBtn').onclick = function () { openDrawer('posts'); };
    $('metaBtn').onclick = function () { openDrawer('meta'); refreshTeaser(); };
    $('teaser').onchange = function () { cur.teaser = this.value; cur.teaserTouched = true; refreshTeaser(); markDirty(); };
    $('scrim').onclick = closeDrawers;
    document.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeDrawers; });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveDraft(); toast('임시저장했습니다'); }
    });
    window.addEventListener('beforeunload', function () { if (dirty) saveDraft(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && dirty) saveDraft(); });
  }

  // ───────────────────────── 카테고리 ─────────────────────────
  // 블로그 쪽 정의: _data/navigation.yml 의 categories(왼쪽 메뉴) + _pages/categories/category-슬러그.md(카테고리 페이지)
  var NAV_PATH = '_data/navigation.yml', CAT_DIR = '_pages/categories';
  var catSrc = null;   // { navText, crlf, pages: { slug: {path, text, fm} } }

  function fillCategorySelect() {
    var sel = $('category'), v = sel.value;
    sel.innerHTML = '';
    GROUPS.forEach(function (g) {
      var og = el('optgroup'); og.label = g.name;
      g.cats.forEach(function (n) { if (catInfo(n)) { var o = el('option'); o.value = o.textContent = n; og.appendChild(o); } });
      if (og.children.length) sel.appendChild(og);
    });
    CATEGORIES.forEach(function (c) {
      if (GROUPS.some(function (g) { return g.cats.indexOf(c.name) >= 0; })) return;
      var o = el('option'); o.value = o.textContent = c.name; sel.appendChild(o);
    });
    if (v && !catInfo(v)) { var o = el('option'); o.value = o.textContent = v; sel.appendChild(o); }
    if (v) sel.value = v;
  }
  function fmOf(text) { try { return parsePost(text).fm || {}; } catch (e) { return {}; } }
  function defaultTags(name, group) {
    var known = { MM_Overview: ['MM'], SD_Overview: ['SD'], Inventory: ['MM'], Purchasing: ['MM'], Invoice: ['MM'], 'Mat.Planning': ['MM'], ABAP: ['ABAP'], NewABAP: ['ABAP'], UI5: ['UI5'], RAP: ['RAP'] };
    return known[name] || [group === 'SAP ABAP' ? 'ABAP' : group];
  }
  function loadCategories() {
    return Promise.all([gh('/contents/' + NAV_PATH + '?ref=' + CFG.branch), listDir(CAT_DIR)]).then(function (r) {
      var navText = b64ToUtf8(r[0].content);
      return Promise.all(r[1].filter(function (f) { return /\.md$/.test(f.name); }).map(function (f) {
        return gh('/contents/' + encPath(f.path) + '?ref=' + CFG.branch).then(function (x) { return { path: f.path, text: b64ToUtf8(x.content) }; });
      })).then(function (pages) {
        var bySlug = {};
        pages.forEach(function (p) {
          var fm = fmOf(p.text), m = String(fm.permalink || '').match(/^\/categories\/([^\/]+)\/?$/);
          if (m) bySlug[m[1]] = { path: p.path, text: p.text, fm: fm };
        });
        var nav = (jsyaml.load(navText.replace(/\r\n/g, '\n'), { schema: jsyaml.CORE_SCHEMA }) || {}).categories || [];
        var groups = [], cats = [], used = {};
        nav.forEach(function (g) {
          var gg = { name: String(g.title || ''), cats: [] };
          (g.children || []).forEach(function (ch) {
            var m = String(ch.url || '').match(/^\/categories\/([^\/]+)\/?$/), slug = m ? m[1] : '';
            var pg = bySlug[slug], name = pg && pg.fm.taxonomy ? String(pg.fm.taxonomy) : String(ch.title || '');
            if (!name || used[name]) return;
            used[name] = 1; gg.cats.push(name);
            var tags = pg && pg.fm.default_tags ? flat(pg.fm.default_tags) : defaultTags(name, gg.name);
            cats.push({ name: name, prefix: slug || name.toLowerCase(), tags: tags, group: gg.name });
          });
          groups.push(gg);
        });
        Object.keys(bySlug).forEach(function (slug) {     // 메뉴에 없는 카테고리 페이지
          var pg = bySlug[slug], name = String(pg.fm.taxonomy || pg.fm.title || slug);
          if (used[name]) return;
          used[name] = 1;
          var etc = groups.filter(function (g) { return g.name === '기타'; })[0];
          if (!etc) { etc = { name: '기타', cats: [] }; groups.push(etc); }
          etc.cats.push(name);
          cats.push({ name: name, prefix: slug, tags: pg.fm.default_tags ? flat(pg.fm.default_tags) : defaultTags(name, '기타'), group: '기타' });
        });
        if (!cats.length) return;
        catSrc = { navText: navText, crlf: /\r\n/.test(navText), pages: bySlug };
        GROUPS = groups; CATEGORIES = cats;
        fillCategorySelect(); renderList();
      });
    }).catch(function (e) { console.warn('카테고리 정보를 불러오지 못해 기본값을 씁니다', e); });
  }

  // ── 저장용 텍스트 생성 ──
  function navTextFor(groups) {
    var src = catSrc.navText.replace(/\r\n/g, '\n'), lines = src.split('\n');
    var start = -1, end = lines.length;
    for (var i = 0; i < lines.length; i++) { if (/^categories:\s*$/.test(lines[i])) { start = i; break; } }
    if (start >= 0) {
      for (var j = start + 1; j < lines.length; j++) { if (/^[^\s#]/.test(lines[j])) { end = j; break; } }
    }
    var block = ['categories:'];
    groups.forEach(function (g, gi) {
      if (gi) block.push('');
      block.push('  - title: ' + q(g.name));
      if (g.cats.length) {
        block.push('    children:');
        g.cats.forEach(function (c) { block.push('      - title: ' + q(c.name)); block.push('        url: /categories/' + c.slug + '/'); });
      }
    });
    var before = start >= 0 ? lines.slice(0, start) : lines.concat(['', '# sidebar navigation (categories)']);
    var after = start >= 0 ? lines.slice(end) : [];
    while (after.length && !after[0].trim()) after.shift();
    var out = before.join('\n') + '\n' + block.join('\n') + '\n' + (after.length ? '\n' + after.join('\n') : '');
    out = out.replace(/\n+$/, '\n');
    return catSrc.crlf ? out.replace(/\n/g, '\r\n') : out;
  }
  function pageTextFor(c, old) {
    var fm = old ? JSON.parse(JSON.stringify(old.fm)) : {};
    ['title', 'layout', 'permalink', 'author_profile', 'taxonomy', 'sidebar', 'default_tags'].forEach(function (k) { delete fm[k]; });
    var lines = ['title: ' + q(c.name), 'layout: category', 'permalink: /categories/' + c.slug + '/', 'author_profile: true',
      'taxonomy: ' + q(c.name), 'sidebar:', '  nav: "categories"', 'default_tags: [' + c.tags.map(q).join(', ') + ']'];
    var rest = Object.keys(fm).length ? '\n' + jsyaml.dump(fm, { schema: jsyaml.CORE_SCHEMA }).replace(/\n$/, '') : '';
    var t = '---\n' + lines.join('\n') + rest + '\n---\n';
    return old && /\r\n/.test(old.text) ? t.replace(/\n/g, '\r\n') : t;
  }
  // 글 머리말의 categories 에서 이름 바꾸기 (줄 단위, 나머지는 그대로)
  function renameCategoryInPost(text, from, to) {
    var crlf = /\r\n/.test(text), t = text.replace(/\r\n/g, '\n');
    var m = t.match(/^---\n([\s\S]*?)\n---/);
    if (!m) return null;
    var lines = m[1].split('\n'), inCats = false, changed = false;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], km = L.match(/^categories:\s*(.*)$/);
      if (km) {
        inCats = !km[1].trim();
        if (km[1].trim()) {
          var v; try { v = jsyaml.load(km[1], { schema: jsyaml.CORE_SCHEMA }); } catch (e) { v = null; }
          var arr = Array.isArray(v) ? v.map(String) : v != null ? [String(v)] : [];
          if (arr.indexOf(from) >= 0) {
            arr = arr.map(function (x) { return x === from ? to : x; });
            lines[i] = 'categories: ' + (Array.isArray(v) ? '[' + arr.map(q).join(', ') + ']' : q(arr[0])); changed = true;
          }
        }
        continue;
      }
      if (inCats) {
        var lm = L.match(/^(\s+-\s*)(.*?)\s*$/);
        if (lm) { if (lm[2].replace(/^["']|["']$/g, '') === from) { lines[i] = lm[1] + to; changed = true; } continue; }
        if (/^\S/.test(L) || !L.trim()) inCats = false;
      }
    }
    if (!changed) return null;
    var out = '---\n' + lines.join('\n') + '\n---' + t.slice(m[0].length);
    return crlf ? out.replace(/\n/g, '\r\n') : out;
  }

  // ── 관리 창 ──
  var cm = null;   // 편집 중인 사본 { groups:[{name, cats:[{name, slug, tags, orig}]}], editing }
  var NAME_RE = /^[A-Za-z0-9가-힣][A-Za-z0-9가-힣 ._&+-]{0,39}$/, SLUG_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  function postsIn(name) { return posts.filter(function (p) { return p.category === name; }).length; }
  function openCatManager() {
    if (!catSrc) return toast('카테고리 정보를 아직 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.', true);
    cm = { groups: GROUPS.map(function (g) {
      return { name: g.name, orig: g.name, cats: g.cats.map(function (n) {
        var c = catInfo(n); return { name: n, slug: c.prefix, tags: c.tags.slice(), orig: { name: n, slug: c.prefix, tags: c.tags.join(',') } };
      }) };
    }), deleted: [], editing: null };
    renderCatManager();
    $('catModal').hidden = false;
  }
  function renderCatManager(err) {
    var h = '';
    cm.groups.forEach(function (g, gi) {
      var editingG = cm.editing && cm.editing.g === gi && cm.editing.c == null;
      h += '<div class="catm__group">';
      h += editingG
        ? '<div class="catm__row catm__row--edit"><input id="cmGName" value="' + esc(g.name) + '" placeholder="메인 카테고리 이름"><button class="btn" data-a="cancel">취소</button><button class="btn btn--primary" data-a="gapply" data-g="' + gi + '">적용</button></div>'
        : '<div class="catm__row catm__row--group"><span class="catm__move"><button data-a="gup" data-g="' + gi + '" title="위로">▲</button><button data-a="gdown" data-g="' + gi + '" title="아래로">▼</button></span>' +
          '<b class="catm__name">' + esc(g.name) + '</b><span class="catm__acts"><button data-a="gedit" data-g="' + gi + '">이름 변경</button><button data-a="cadd" data-g="' + gi + '">＋ 서브</button><button class="danger" data-a="gdel" data-g="' + gi + '">삭제</button></span></div>';
      g.cats.forEach(function (c, ci) {
        var ed = cm.editing && cm.editing.g === gi && cm.editing.c === ci;
        if (ed) {
          h += '<div class="catm__row catm__row--edit catm__sub"><div class="catm__form">' +
            '<label>이름 <input id="cmName" value="' + esc(c.name) + '" placeholder="예) Purchasing"></label>' +
            '<label>주소 <span class="catm__slug">/<input id="cmSlug" value="' + esc(c.slug) + '" placeholder="purchasing">/</span></label>' +
            '<label>기본 태그 <input id="cmTags" value="' + esc(c.tags.join(', ')) + '" placeholder="MM"></label>' +
            '<label>메인 카테고리 <select id="cmGroup">' + cm.groups.map(function (gg, k) { return '<option value="' + k + '"' + (k === gi ? ' selected' : '') + '>' + esc(gg.name) + '</option>'; }).join('') + '</select></label>' +
            (c.orig && c.orig.slug !== c.slug ? '' : '') +
            '<p class="muted">주소는 카테고리 페이지(/categories/주소/)와 새 글 주소 앞부분에 쓰입니다. 이미 발행된 글의 주소는 바뀌지 않습니다.</p>' +
            '</div><div class="catm__formacts"><button class="btn" data-a="cancel">취소</button><button class="btn btn--primary" data-a="capply" data-g="' + gi + '" data-c="' + ci + '">적용</button></div></div>';
        } else {
          var n = c.orig ? postsIn(c.orig.name) : 0;
          h += '<div class="catm__row catm__sub"><span class="catm__move"><button data-a="cup" data-g="' + gi + '" data-c="' + ci + '" title="위로">▲</button><button data-a="cdown" data-g="' + gi + '" data-c="' + ci + '" title="아래로">▼</button></span>' +
            '<span class="catm__name">' + esc(c.name) + (c.orig && c.orig.name !== c.name ? ' <small class="catm__was">← ' + esc(c.orig.name) + '</small>' : '') + (c.orig ? '' : ' <small class="catm__new">새로 추가</small>') +
            '<small>/categories/' + esc(c.slug) + '/ · 태그 ' + esc(c.tags.join(', ') || '없음') + ' · 글 ' + n + '개</small></span>' +
            '<span class="catm__acts"><button data-a="cedit" data-g="' + gi + '" data-c="' + ci + '">수정</button><button class="danger" data-a="cdel" data-g="' + gi + '" data-c="' + ci + '">삭제</button></span></div>';
        }
      });
      h += '</div>';
    });
    if (cm.editing && cm.editing.newGroup) {
      h += '<div class="catm__row catm__row--edit"><input id="cmGName" placeholder="새 메인 카테고리 이름 (예: FI)"><button class="btn" data-a="cancel">취소</button><button class="btn btn--primary" data-a="gcreate">추가</button></div>';
    } else h += '<button class="btn catm__addg" data-a="gadd">＋ 메인 카테고리 추가</button>';
    $('catBody').innerHTML = h;
    $('catErr').textContent = err || (postsMetaLoaded ? '' : '글 목록을 불러오는 중입니다… (글 개수 확인 후 저장할 수 있어요)');
    var f = $('catBody').querySelector('input'); if (f && cm.editing) f.focus();
  }
  function allCatNames(exceptG, exceptC) {
    var out = [];
    cm.groups.forEach(function (g, gi) { g.cats.forEach(function (c, ci) { if (!(gi === exceptG && ci === exceptC)) out.push(c); }); });
    return out;
  }
  function swap(arr, i, j) { if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  function onCatAction(e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.dataset.a, gi = +b.dataset.g, ci = +b.dataset.c, g = cm.groups[gi], err = '';
    if (cm.editing && ['cancel', 'capply', 'gapply', 'gcreate'].indexOf(a) < 0) { $('catErr').textContent = '편집 중인 항목을 먼저 "적용"하거나 "취소"하세요.'; return; }
    if (a === 'cancel') { if (cm.editing && cm.editing.fresh) cm.groups[cm.editing.g].cats.splice(cm.editing.c, 1); cm.editing = null; }
    else if (a === 'gup' || a === 'gdown') swap(cm.groups, gi, gi + (a === 'gup' ? -1 : 1));
    else if (a === 'cup' || a === 'cdown') swap(g.cats, ci, ci + (a === 'cup' ? -1 : 1));
    else if (a === 'gedit') cm.editing = { g: gi };
    else if (a === 'gadd') cm.editing = { newGroup: true };
    else if (a === 'gapply' || a === 'gcreate') {
      var nm = $('cmGName').value.trim();
      if (!NAME_RE.test(nm)) err = '이름은 한글·영문·숫자로 1~40자 (공백 . _ - & + 사용 가능)';
      else if (cm.groups.some(function (x, k) { return x.name === nm && k !== gi; })) err = '같은 이름의 메인 카테고리가 있습니다.';
      else if (a === 'gcreate') { cm.groups.push({ name: nm, orig: null, cats: [] }); cm.editing = null; }
      else { g.name = nm; cm.editing = null; }
    }
    else if (a === 'gdel') {
      if (g.cats.length) err = '"' + g.name + '" 안에 서브 카테고리가 있어 삭제할 수 없습니다. 먼저 옮기거나 삭제하세요.';
      else cm.groups.splice(gi, 1);
    }
    else if (a === 'cadd') { g.cats.push({ name: '', slug: '', tags: [g.name === 'SAP ABAP' ? 'ABAP' : g.name], orig: null }); cm.editing = { g: gi, c: g.cats.length - 1, fresh: true }; }
    else if (a === 'cedit') cm.editing = { g: gi, c: ci };
    else if (a === 'capply') {
      var c = g.cats[ci], name = $('cmName').value.trim(), slug = $('cmSlug').value.trim().toLowerCase(),
        tags = $('cmTags').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), to = +$('cmGroup').value;
      var others = allCatNames(gi, ci);
      if (!NAME_RE.test(name)) err = '이름은 한글·영문·숫자로 1~40자 (공백 . _ - & + 사용 가능)';
      else if (!SLUG_RE.test(slug)) err = '주소는 영문 소문자·숫자·하이픈(-)만 쓸 수 있어요. 예) purchasing';
      else if (others.some(function (o) { return o.name === name; })) err = '같은 이름의 카테고리가 있습니다.';
      else if (others.some(function (o) { return o.slug === slug; })) err = '같은 주소를 쓰는 카테고리가 있습니다.';
      else if (cm.deleted.some(function (o) { return o.slug === slug; }) && !(c.orig && c.orig.slug === slug)) err = '방금 삭제한 카테고리의 주소입니다. 저장 후 다시 시도하세요.';
      else {
        c.name = name; c.slug = slug; c.tags = tags;
        if (to !== gi) { g.cats.splice(ci, 1); cm.groups[to].cats.push(c); }
        cm.editing = null;
      }
    }
    else if (a === 'cdel') {
      var cc = g.cats[ci], n = cc.orig ? postsIn(cc.orig.name) : 0;
      if (!postsMetaLoaded) err = '글 목록을 다 불러온 뒤 삭제할 수 있어요.';
      else if (n) err = '"' + cc.name + '"에 글이 ' + n + '개 있어 삭제할 수 없습니다. 글의 카테고리를 먼저 바꾸세요.';
      else { if (cc.orig) cm.deleted.push(cc.orig); g.cats.splice(ci, 1); }
    }
    if (err) { $('catErr').textContent = err; return; }   // 입력값은 그대로 두고 오류만 표시
    renderCatManager();
  }
  function saveCategories() {
    if (cm.editing) return renderCatManager('편집 중인 항목을 먼저 "적용"하거나 "취소"하세요.');
    if (!postsMetaLoaded) return renderCatManager('글 목록을 불러오는 중입니다. 잠시 뒤 저장하세요.');
    if (cm.groups.some(function (g) { return !g.name || g.cats.some(function (c) { return !NAME_RE.test(c.name) || !SLUG_RE.test(c.slug); }); })) return renderCatManager('이름이나 주소가 비어 있는 카테고리가 있습니다.');
    var renames = [], files = [];
    var nav = navTextFor(cm.groups);
    if (nav !== catSrc.navText) files.push({ path: NAV_PATH, content: nav });
    cm.groups.forEach(function (g) {
      g.cats.forEach(function (c) {
        var o = c.orig, old = o ? catSrc.pages[o.slug] : null;
        var changed = !o || o.name !== c.name || o.slug !== c.slug || o.tags !== c.tags.join(',') || !old;
        if (o && o.name !== c.name) renames.push({ from: o.name, to: c.name });
        if (!changed) return;
        var path = CAT_DIR + '/category-' + c.slug + '.md';
        files.push({ path: path, content: pageTextFor(c, old) });
        if (old && old.path !== path) files.push({ path: old.path, del: true });
      });
    });
    cm.deleted.forEach(function (o) { var pg = catSrc.pages[o.slug]; if (pg) files.push({ path: pg.path, del: true }); });
    if (!files.length && !renames.length) { $('catModal').hidden = true; return; }
    $('catSave').disabled = true; $('catErr').textContent = '저장 중…';
    // 이름이 바뀐 카테고리를 쓰는 글(_posts·_drafts) 머리말도 함께 수정
    var scan = renames.length ? Promise.all(posts.map(function (p) {
      return gh('/contents/' + encPath(p.path) + '?ref=' + CFG.branch).then(function (f) {
        var t = b64ToUtf8(f.content);
        renames.forEach(function (r) { var n = renameCategoryInPost(t, r.from, r.to); if (n != null) t = n; });
        if (t !== b64ToUtf8(f.content)) files.push({ path: p.path, content: t });
      });
    })) : Promise.resolve();
    var headSha, changedPosts = [];
    scan.then(function () { return gh('/git/ref/heads/' + CFG.branch); })
      .then(function (ref) { headSha = ref.object.sha; return gh('/git/commits/' + headSha); })
      .then(function (commit) {
        var tree = files.map(function (f) {
          if (f.path.indexOf(CFG.postsDir + '/') === 0 || isDraftPath(f.path)) changedPosts.push(f.path);
          return f.del ? { path: f.path, mode: '100644', type: 'blob', sha: null } : { path: f.path, mode: '100644', type: 'blob', content: f.content };
        });
        return gh('/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: tree } });
      })
      .then(function (tree) { return gh('/git/commits', { method: 'POST', body: { message: 'Update categories' + (renames.length ? ' (' + renames.map(function (r) { return r.from + ' → ' + r.to; }).join(', ') + ')' : ''), tree: tree.sha, parents: [headSha] } }); })
      .then(function (commit) { return gh('/git/refs/heads/' + CFG.branch, { method: 'PATCH', body: { sha: commit.sha } }).then(function () { return commit; }); })
      .then(function (commit) {
        $('catModal').hidden = true;
        var curRen = renames.filter(function (r) { return r.from === $('category').value; })[0];
        var refreshCur = cur.path && changedPosts.indexOf(cur.path) >= 0
          ? gh('/contents/' + encPath(cur.path) + '?ref=' + commit.sha).then(function (f) { cur.sha = f.sha; var fm = fmOf(b64ToUtf8(f.content)); cur.extra = fm; }) : Promise.resolve();
        return refreshCur.then(function () { return loadCategories(); }).then(function () {
          if (curRen) { $('category').value = curRen.to; }
          loadPosts();
          toast('카테고리를 저장했습니다. 블로그 반영까지 1~2분 걸립니다.');
          watchBuild(commit.sha);
        });
      })
      .catch(function (e) { $('catErr').textContent = '저장 실패: ' + e.message; })
      .then(function () { $('catSave').disabled = false; });
  }

  function start() {
    $('login').hidden = true;
    $('app').hidden = false;
    buildToolbars();
    createEditor();
    bind();
    loadPosts();
    loadCategories();
    openNew();
  }

  function login() {
    var t = $('token').value.trim();
    if (!t) return;
    token = t;
    $('loginMsg').textContent = '확인 중…';
    gh('').then(function (repo) {
      if (repo.permissions && repo.permissions.push === false) throw new Error('이 계정은 저장소 쓰기 권한이 없습니다.');
      localStorage.setItem(TOKEN_KEY, t);
      start();
    }).catch(function (e) {
      token = '';
      $('loginMsg').textContent = e.status === 401 ? '토큰이 올바르지 않습니다.' : e.status === 404 ? '저장소에 접근할 수 없습니다. 토큰의 저장소 선택을 확인하세요.' : e.message;
    });
  }

  // ───────────────────────── 자동 업데이트 ─────────────────────────
  // version.json 이 지금 버전과 다르면 한 번 새로고침해서 새 파일을 받는다.
  // index.html 이 app.js?v=버전 으로 불러오므로, 새 index.html 만 받으면 나머지도 새 주소로 받아진다.
  function checkUpdate() {
    return fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === VERSION) return false;
      var key = 'heyhyo-admin-updated-to';
      if (sessionStorage.getItem(key) === j.v) return false;   // 같은 버전으로는 한 번만 시도
      sessionStorage.setItem(key, j.v);
      return Promise.all(['./', 'index.html'].map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () { }); })).then(function () {
        if (dirty) saveDraft();
        location.reload();
        return true;
      });
    }).catch(function () { return false; });
  }
  checkUpdate();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !dirty) checkUpdate(); });
  $('ver').textContent = 'v' + VERSION;

  $('loginBtn').onclick = login;
  $('token').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  if (token) gh('').then(start).catch(function () { token = ''; $('login').hidden = false; $('loginMsg').textContent = '저장된 토큰이 만료되었거나 올바르지 않습니다.'; });
  else $('login').hidden = false;

  window.__admin = {
    addHardBreaks: addHardBreaks, stripHardBreaks: stripHardBreaks, widthToBlog: widthToBlog, widthToEditor: widthToEditor,
    riskyHtml: riskyHtml, parsePost: parsePost, buildFrontMatter: buildFrontMatter,
    get editor() { return editor; }, get cur() { return cur; }, slash: slash, handle: handle, getBody: function () { return getBody(); }, renameCategoryInPost: renameCategoryInPost
  };
})();
