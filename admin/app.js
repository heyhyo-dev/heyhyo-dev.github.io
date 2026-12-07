/* heyhyo Devlog 글쓰기 도구
 * - TOAST UI Editor(MIT)로 편집, GitHub REST API로 _posts 와 이미지를 한 번에 커밋
 * - 토큰은 이 브라우저의 localStorage 에만 저장
 */
(function () {
  'use strict';

  // ───────────────────────── 설정 ─────────────────────────
  var CFG = {
    owner: 'heyhyo-dev',
    repo: 'heyhyo-dev.github.io',
    branch: 'master',
    site: 'https://heyhyo-dev.github.io',
    postsDir: '_posts',
    imgDir: 'assets/images/posts_img'
  };
  var API = 'https://api.github.com/repos/' + CFG.owner + '/' + CFG.repo;
  var RAW = 'https://raw.githubusercontent.com/' + CFG.owner + '/' + CFG.repo + '/' + CFG.branch;
  var TOKEN_KEY = 'heyhyo-admin-token';
  var DRAFT_PREFIX = 'heyhyo-admin-draft:';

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

  // ───────────────────────── 템플릿 ─────────────────────────
  var FENCE = '```';
  var SKELETONS = {
    concept: {
      label: '개념 정리 (MM/SD)',
      md: [
        '# 주제명', '',
        '> **한 줄 정의** : 이 개념을 한 문장으로 정리합니다.', '',
        '---', '',
        '## 개요',
        '- 핵심 포인트 1',
        '- 핵심 포인트 2', '',
        '## 주요 T-code',
        '| T-code | 설명 | 비고 |',
        '| --- | --- | --- |',
        '| MM01 | 자재 마스터 생성 |  |',
        '| MM02 | 자재 마스터 변경 |  |', '',
        '## 관련 테이블',
        '| 테이블 | 설명 | 주요 필드 |',
        '| --- | --- | --- |',
        '| MARA | 자재 일반 데이터 | MATNR, MTART |', '',
        '## 프로세스 / 화면',
        '여기에 캡처를 붙여넣으세요.', '',
        '## 정리',
        '- '
      ].join('\n')
    },
    abap: {
      label: 'ABAP 문법',
      md: [
        '## ✅ 구문 이름', '',
        '### 개념',
        '- 한 줄 설명', '',
        '### 기본 문법',
        FENCE + 'abap', '" 문법 형태', FENCE, '',
        '### 예시',
        '**BEFORE**',
        FENCE + 'abap', '" 기존 방식', FENCE, '',
        '**AFTER**',
        FENCE + 'abap', '" 새 문법', FENCE, '',
        '### 정리',
        '- '
      ].join('\n')
    },
    lab: {
      label: 'UI5 / RAP 실습',
      md: [
        '# 실습 제목', '',
        '> **목표** : 이 실습에서 만들 결과물', '',
        '## 사전 준비',
        '- ', '',
        '## 1. 단계 이름',
        '설명', '',
        FENCE + 'javascript', '// 코드', FENCE, '',
        '## 2. 단계 이름',
        '설명', '',
        '## 결과',
        '결과 화면 캡처를 붙여넣으세요.', '',
        '## 트러블슈팅',
        '| 증상 | 원인 | 해결 |',
        '| --- | --- | --- |',
        '|  |  |  |'
      ].join('\n')
    }
  };

  var BLOCKS = [
    { label: '정의 인용구', md: '> **정의** : 개념을 한 문장으로 정리합니다.' },
    { label: 'T-code 표', md: '| T-code | 설명 | 비고 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |' },
    { label: '테이블·필드 표', md: '| 테이블 | 필드 | 설명 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |' },
    { label: 'ABAP 코드', md: FENCE + 'abap\n" 코드를 입력하세요\n' + FENCE },
    { label: 'BEFORE / AFTER', md: '**BEFORE**\n\n' + FENCE + 'abap\n" 기존 코드\n' + FENCE + '\n\n**AFTER**\n\n' + FENCE + 'abap\n" 개선 코드\n' + FENCE },
    { label: 'A vs B 비교', md: '> **A vs B**\n>\n> A : 설명\n>\n> B : 설명' },
    { label: '구분선', md: '---' }
  ];

  // ───────────────────────── 상태 ─────────────────────────
  var token = localStorage.getItem(TOKEN_KEY) || '';
  var editor = null;
  var posts = [];            // [{path, name, title, category, date}]
  var cur = null;            // 현재 글
  var dirty = false;
  var draftTimer = null;
  var suppressChange = false;

  function newDoc() {
    return {
      path: null, sha: null, crlf: false, extra: {},
      wwAuthored: true, risky: false,
      pending: {}            // '/assets/..png' -> {sha, url}
    };
  }

  // ───────────────────────── 유틸 ─────────────────────────
  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function stamp() { var d = new Date(); return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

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
        var el = document.createElement('button');
        el.className = 'btn' + (b.primary ? ' btn--primary' : '');
        el.textContent = b.label;
        el.onclick = function () { $('modal').hidden = true; resolve(b.value); };
        acts.appendChild(el);
      });
      $('modal').hidden = false;
    });
  }
  function confirmBox(title, body, ok) {
    return modal('<h3>' + esc(title) + '</h3><p>' + body + '</p>', [
      { label: '취소', value: false }, { label: ok || '확인', value: true, primary: true }
    ]);
  }

  function utf8ToB64(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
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
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).then(function (res) {
      if (res.status === 204) return null;
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var e = new Error((data && data.message) || ('HTTP ' + res.status));
          e.status = res.status;
          throw e;
        }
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
      'title: ' + q(meta.title),
      'excerpt: ' + q(meta.excerpt),
      '',
      'categories:',
      '  - ' + meta.category,
      'tags: [' + meta.tags.map(q).join(', ') + ']',
      '',
      'permalink: ' + meta.permalink,
      '',
      'toc: ' + meta.toc,
      'toc_sticky: ' + meta.tocSticky,
      '',
      'date: ' + meta.date,
      'last_modified_at: ' + meta.modified
    ];
    var rest = {};
    Object.keys(extra || {}).forEach(function (k) { if (KNOWN.indexOf(k) < 0) rest[k] = extra[k]; });
    var fm = lines.join('\n');
    if (Object.keys(rest).length) fm += '\n' + jsyaml.dump(rest, { schema: jsyaml.CORE_SCHEMA }).replace(/\n$/, '');
    return fm;
  }

  // ───────────────────────── 줄바꿈 처리 ─────────────────────────
  // 보기 편집기는 한 줄을 한 문단으로 다루고 "a\nb" 로 저장한다.
  // 블로그(kramdown)는 이를 한 줄로 합치므로, 저장 시 줄 끝에 공백 2칸(강제 줄바꿈)을 붙인다.
  var BLOCK_START = /^\s*([-*+]\s|\d+[.)]\s|#{1,6}\s|\||```|~~~|<|---\s*$|\*\*\*\s*$|___\s*$)/;
  function eachLine(md, fn) {
    var lines = md.split('\n'), inFence = false;
    for (var i = 0; i < lines.length; i++) {
      var isFence = /^\s*(```|~~~)/.test(lines[i]);
      if (isFence) { inFence = !inFence; continue; }
      if (!inFence) lines[i] = fn(lines[i], lines[i + 1], i, lines);
    }
    return lines.join('\n');
  }
  function addHardBreaks(md) {
    return eachLine(md, function (line, next) {
      if (next == null || !line.trim() || !next.trim()) return line;
      if (/ {2}$/.test(line) || /\\$/.test(line)) return line;
      var lineQuote = /^\s*>/.test(line), nextQuote = /^\s*>/.test(next);
      if (lineQuote && nextQuote) {
        if (/^\s*>\s*$/.test(line) || /^\s*>\s*$/.test(next)) return line;
        if (BLOCK_START.test(next.replace(/^\s*>\s?/, ''))) return line;
        return line + '  ';
      }
      if (lineQuote || nextQuote) return line;
      if (BLOCK_START.test(line) || BLOCK_START.test(next)) return line;
      if (/^\s{4,}/.test(next)) return line;
      return line + '  ';
    });
  }
  function stripHardBreaks(md) {
    return eachLine(md, function (line) { return line.replace(/ {2,}$/, ''); });
  }

  // 보기 편집에서 사라질 수 있는 HTML이 있는지(코드 블록 제외)
  function riskyHtml(md) {
    var noCode = md.replace(/(```|~~~)[\s\S]*?\1/g, '').replace(/`[^`\n]*`/g, '');
    var tags = noCode.match(/<\/?([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g) || [];
    var found = {};
    tags.forEach(function (t) {
      var name = t.replace(/^<\/?/, '').split(/[\s>/]/)[0].toLowerCase();
      if (name !== 'mark' && name !== 'br' && !(name === 'span' && /^<\/?span(\s+style="color:\s*#[0-9a-f]{3,6}")?>$/i.test(t))) found[name] = true;
    });
    return Object.keys(found);
  }

  // ───────────────────────── 이미지 경로 ─────────────────────────
  function toDisplay(md) {
    var pend = cur.pending;
    return md.replace(/(\]\(|src=["'])\/(assets\/[^)"'\s]+)/g, function (m, pre, p) {
      var key = '/' + p;
      return pre + (pend[key] && pend[key].url ? pend[key].url : RAW + key);
    });
  }
  function toCanonical(md) {
    Object.keys(cur.pending).forEach(function (path) {
      var u = cur.pending[path].url;
      if (u) md = md.split(u).join(path);
    });
    return md.split(RAW + '/assets/').join('/assets/');
  }
  function referencedPending(md) {
    return Object.keys(cur.pending).filter(function (p) { return md.indexOf(p) >= 0; });
  }

  // ───────────────────────── 편집기 ─────────────────────────
  function markBtn() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'toastui-editor-toolbar-icons tb-mark';
    b.textContent = '형광펜';
    b.setAttribute('aria-label', '형광펜');
    b.addEventListener('mousedown', function (e) { e.preventDefault(); toggleMark(); });
    return b;
  }

  function toggleMark() {
    if (editor.isWysiwygMode()) {
      var view = editor.wwEditor.view, st = view.state, sel = st.selection, mt = st.schema.marks.mark;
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

  function createEditor() {
    editor = new toastui.Editor({
      el: $('editor'),
      height: '600px',
      initialEditType: 'wysiwyg',
      previewStyle: 'tab',
      hideModeSwitch: true,
      language: 'ko-KR',
      usageStatistics: false,
      placeholder: '내용을 입력하세요. 캡처는 Ctrl+V로 붙여넣을 수 있습니다.',
      plugins: [toastui.colorSyntax],
      toolbarItems: [
        ['heading', 'bold', 'italic', 'strike'],
        [{ name: 'mark', tooltip: '형광펜', el: markBtn() }],
        ['hr', 'quote'],
        ['ul', 'ol', 'task'],
        ['table', 'image', 'link'],
        ['code', 'codeblock']
      ],
      customHTMLRenderer: {
        htmlInline: {
          mark: function (node, ctx) {
            return ctx.entering
              ? { type: 'openTag', tagName: 'mark', attributes: node.attrs }
              : { type: 'closeTag', tagName: 'mark' };
          }
        }
      },
      hooks: { addImageBlobHook: onImage },
      events: { change: function () { if (!suppressChange) markDirty(); } }
    });
    fitEditor();
    window.addEventListener('resize', fitEditor);
  }
  function fitEditor() {
    var el = $('editor');
    var h = window.innerHeight - el.getBoundingClientRect().top - 14;
    editor.setHeight(Math.max(360, h) + 'px');
  }

  function setBody(md) {
    suppressChange = true;
    editor.setMarkdown(toDisplay(md), false);
    suppressChange = false;
    if (editor.isWysiwygMode()) editor.moveCursorToStart && editor.moveCursorToStart();
  }
  function getBody() {
    var md = toCanonical(editor.getMarkdown());
    return cur.wwAuthored ? addHardBreaks(md) : md;
  }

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
    document.querySelectorAll('.mode button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === mode); });
  }

  // 템플릿을 현재 커서 위치(다음 블록)에 삽입
  function insertMarkdown(md) {
    if (editor.isWysiwygMode()) {
      var tmp = document.createElement('div');
      tmp.style.display = 'none';
      document.body.appendChild(tmp);
      var t = new toastui.Editor({ el: tmp, initialEditType: 'markdown', initialValue: md, usageStatistics: false, customHTMLRenderer: editor.options.customHTMLRenderer });
      var json = t.convertor.toWysiwygModel(t.toastMark.getRootNode()).toJSON();
      t.destroy(); tmp.remove();
      var view = editor.wwEditor.view, st = view.state;
      var node = st.schema.nodeFromJSON(json);
      var $from = st.selection.$from;
      var pos = $from.depth >= 1 ? $from.after(1) : st.doc.content.size;
      view.dispatch(st.tr.insert(pos, node.content).scrollIntoView());
      view.focus();
    } else {
      editor.insertText('\n\n' + md + '\n\n');
    }
    markDirty();
  }

  // 붙여넣기 / 이미지 버튼 → 저장소에 blob 생성(커밋은 발행 때 한 번에)
  function onImage(blob, callback) {
    var ext = ((blob.type || '').split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    if (blob.name && /\.([a-z0-9]+)$/i.test(blob.name)) ext = blob.name.match(/\.([a-z0-9]+)$/i)[1].toLowerCase();
    var d = new Date();
    var path = '/' + CFG.imgDir + '/' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + stamp() + '-' + Math.random().toString(36).slice(2, 6) + '.' + ext;
    if (blob.size > 5 * 1024 * 1024) toast('5MB가 넘는 이미지입니다. 블로그 로딩이 느려질 수 있어요.', true);
    setStatus('이미지 업로드 중…');
    blobToB64(blob)
      .then(function (b64) { return gh('/git/blobs', { method: 'POST', body: { content: b64, encoding: 'base64' } }); })
      .then(function (res) {
        var url = URL.createObjectURL(blob);
        cur.pending[path] = { sha: res.sha, url: url };
        callback(url, '');
        setStatus('');
        markDirty();
      })
      .catch(function (e) { setStatus(''); toast('이미지 업로드 실패: ' + e.message, true); });
  }

  // ───────────────────────── 메타 ─────────────────────────
  function catInfo(name) { return CATEGORIES.filter(function (c) { return c.name === name; })[0]; }

  function readMeta() {
    return {
      title: $('title').value.trim(),
      excerpt: $('excerpt').value.trim(),
      category: $('category').value,
      tags: $('tags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      permalink: $('permalink').value.trim(),
      toc: $('toc').checked,
      tocSticky: $('tocSticky').checked,
      date: $('date').value || today(),
      modified: $('modified').value || today()
    };
  }
  function writeMeta(m) {
    $('title').value = m.title || '';
    $('excerpt').value = m.excerpt || '';
    $('category').value = m.category || CATEGORIES[0].name;
    $('tags').value = (m.tags || []).join(', ');
    $('permalink').value = m.permalink || '';
    $('toc').checked = m.toc !== false;
    $('tocSticky').checked = m.tocSticky !== false;
    $('date').value = m.date || today();
    $('modified').value = m.modified || today();
    updateFilePreview();
  }

  var PERMALINK_RE = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*\/$/;
  function slugFromPermalink(p) { return p.replace(/^\/|\/$/g, '').replace(/\//g, '-'); }
  function newPath(meta) { return CFG.postsDir + '/' + meta.date + '-' + slugFromPermalink(meta.permalink) + '.md'; }

  function updateFilePreview() {
    var m = readMeta();
    var ok = PERMALINK_RE.test(m.permalink);
    $('permalink').classList.toggle('invalid', !!m.permalink && !ok);
    $('permalinkHint').textContent = m.permalink && !ok ? '형식: /영문소문자-숫자/  예) /sdview/pricing/' : '';
    $('filePreview').textContent = cur.path || (ok ? newPath(m) : '주소를 입력하면 정해집니다');
  }

  function onCategoryChange(init) {
    var c = catInfo($('category').value);
    var p = $('permalink').value.trim();
    if (c && !cur.path) {
      var rest = p.replace(/^\/[a-z0-9-]*\/?/, '');
      if (!p || CATEGORIES.some(function (x) { return p === '/' + x.prefix + '/' || p.indexOf('/' + x.prefix + '/') === 0; })) {
        $('permalink').value = '/' + c.prefix + '/' + rest;
      }
      var curTags = $('tags').value.trim();
      var isDefault = !curTags || CATEGORIES.some(function (x) { return x.tags.join(', ') === curTags; });
      if (isDefault) $('tags').value = c.tags.join(', ');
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
    var pend = {};
    var md = toCanonical(editor.getMarkdown());
    if (!cur.path && !md.trim() && !$('title').value.trim()) return;
    referencedPending(md).forEach(function (p) { pend[p] = cur.pending[p].sha; });
    try {
      localStorage.setItem(draftKey(), JSON.stringify({
        meta: readMeta(), md: md, pending: pend, baseSha: cur.sha,
        wwAuthored: cur.wwAuthored, mode: editor.isWysiwygMode() ? 'wysiwyg' : 'markdown', savedAt: Date.now()
      }));
      setStatus('임시저장됨 ' + new Date().toTimeString().slice(0, 5));
    } catch (e) { setStatus('임시저장 실패(저장공간 부족)'); }
  }
  function clearDraft() { localStorage.removeItem(draftKey()); }

  function restoreDraft(d) {
    var paths = Object.keys(d.pending || {});
    return Promise.all(paths.map(function (p) {
      return gh('/git/blobs/' + d.pending[p]).then(function (b) {
        var ext = p.split('.').pop();
        var type = ext === 'jpg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/' + ext;
        cur.pending[p] = { sha: d.pending[p], url: URL.createObjectURL(new Blob([b64ToBytes(b.content)], { type: type })) };
      }).catch(function () { /* 이미지가 사라졌으면 경로만 유지 */ });
    })).then(function () {
      cur.wwAuthored = d.wwAuthored !== false;
      writeMeta(d.meta);
      setMode(d.mode === 'markdown' ? 'markdown' : 'wysiwyg', true);
      setBody(cur.wwAuthored ? stripHardBreaks(d.md) : d.md);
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
  function confirmLeave() {
    if (!dirty) return Promise.resolve(true);
    saveDraft();
    return Promise.resolve(true); // 임시저장되므로 그대로 이동
  }

  function openNew() {
    return confirmLeave().then(function () {
      cur = newDoc();
      highlight(null);
      $('fileLabel').textContent = '새 글';
      $('viewLink').hidden = true;
      $('riskNote').hidden = true;
      writeMeta({ category: CATEGORIES[0].name, date: today(), modified: today() });
      setMode('wysiwyg', true);
      setBody('');
      dirty = false;
      return maybeRestore().then(function (restored) {
        if (!restored) onCategoryChange(true);
        dirty = restored;
        $('title').focus();
      });
    });
  }

  function openPost(p) {
    return confirmLeave().then(function () {
      setStatus('불러오는 중…');
      return gh('/contents/' + encPath(p.path) + '?ref=' + CFG.branch);
    }).then(function (file) {
      var parsed = parsePost(b64ToUtf8(file.content));
      var fm = parsed.fm;
      cur = newDoc();
      cur.path = p.path; cur.sha = file.sha; cur.crlf = parsed.crlf; cur.extra = fm;
      var tags = flat(fm.categories);
      writeMeta({
        title: fm.title, excerpt: fm.excerpt,
        category: tags[0],
        tags: flat(fm.tags),
        permalink: fm.permalink,
        toc: fm.toc !== false && fm.toc !== 'false',
        tocSticky: fm.toc_sticky !== false && fm.toc_sticky !== 'false',
        date: String(fm.date || '').slice(0, 10),
        modified: today()
      });
      if (tags[0] && !catInfo(tags[0])) {
        var o = document.createElement('option'); o.value = o.textContent = tags[0]; $('category').appendChild(o); $('category').value = tags[0];
      }
      cur.riskyTags = riskyHtml(parsed.body);
      cur.risky = cur.riskyTags.length > 0;
      cur.wwAuthored = !cur.risky;
      $('riskNote').hidden = !cur.risky;
      $('riskNote').innerHTML = '이 글에는 HTML(<code>' + esc(cur.riskyTags.join(', ')) + '</code>)이 있어 원본 보존을 위해 <b>Markdown 모드</b>로 열었습니다.';
      setMode(cur.risky ? 'markdown' : 'wysiwyg', true);
      setBody(cur.wwAuthored ? stripHardBreaks(parsed.body) : parsed.body);
      $('fileLabel').textContent = p.path;
      $('viewLink').href = CFG.site + (fm.permalink || '/');
      $('viewLink').hidden = false;
      highlight(p.path);
      dirty = false;
      setStatus('');
      return maybeRestore();
    }).catch(function (e) { setStatus(''); toast('글을 불러오지 못했습니다: ' + e.message, true); });
  }

  // ───────────────────────── 글 목록 ─────────────────────────
  function loadPosts() {
    return gh('/contents/' + CFG.postsDir + '?ref=' + CFG.branch).then(function (files) {
      posts = files.filter(function (f) { return /\.(md|markdown)$/.test(f.name); }).map(function (f) {
        return { path: f.path, name: f.name, sha: f.sha, title: f.name.replace(/\.md$/, ''), date: f.name.slice(0, 10) };
      }).sort(function (a, b) { return a.name < b.name ? 1 : -1; });
      renderList();
      // 제목은 순차로 채움
      var i = 0;
      function next() {
        var batch = posts.slice(i, i + 6); i += 6;
        if (!batch.length) return;
        Promise.all(batch.map(function (p) {
          return gh('/contents/' + encPath(p.path) + '?ref=' + CFG.branch).then(function (f) {
            var fm = parsePost(b64ToUtf8(f.content)).fm;
            p.title = fm.title || p.title;
            p.category = flat(fm.categories)[0] || '';
            p.date = String(fm.date || p.date).slice(0, 10);
          }).catch(function () {});
        })).then(function () { renderList(); next(); });
      }
      next();
    }).catch(function (e) { $('postList').innerHTML = '<li class="muted">목록을 불러오지 못했습니다: ' + esc(e.message) + '</li>'; });
  }
  function renderList() {
    var qv = $('search').value.trim().toLowerCase();
    var html = posts.filter(function (p) { return !qv || (p.title + ' ' + (p.category || '')).toLowerCase().indexOf(qv) >= 0; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; })
      .map(function (p) {
        return '<li class="post' + (cur && cur.path === p.path ? ' on' : '') + '" data-path="' + esc(p.path) + '"><span class="t">' + esc(p.title) +
          '</span><span class="d">' + esc(p.date) + (p.category ? ' · ' + esc(p.category) : '') + '</span></li>';
      }).join('');
    $('postList').innerHTML = html || '<li class="muted">글이 없습니다</li>';
  }
  function highlight(path) {
    document.querySelectorAll('#postList li.post').forEach(function (li) { li.classList.toggle('on', li.dataset.path === path); });
  }

  // ───────────────────────── 발행 ─────────────────────────
  function validate(meta) {
    if (!meta.title) return '제목을 입력하세요.';
    if (!meta.category) return '카테고리를 선택하세요.';
    if (!PERMALINK_RE.test(meta.permalink)) return '주소(permalink)를 /영문소문자/ 형태로 입력하세요. 예) /sdview/pricing/';
    if (!cur.path) {
      var path = newPath(meta);
      if (posts.some(function (p) { return p.path === path; })) return '같은 파일이 이미 있습니다: ' + path;
    }
    return '';
  }

  function publish() {
    var meta = readMeta();
    var err = validate(meta);
    if (err) return toast(err, true);
    var body = getBody();
    if (!body.trim()) return toast('본문이 비어 있습니다.', true);
    if (!/^\n/.test(body)) body = '\n' + body;
    var text = '---\n' + buildFrontMatter(meta, cur.extra) + '\n---\n' + body;
    if (!/\n$/.test(text)) text += '\n';
    if (cur.crlf) text = text.replace(/\n/g, '\r\n');
    var path = cur.path || newPath(meta);
    var imgs = referencedPending(body);
    var isNew = !cur.path;

    confirmBox(isNew ? '새 글을 발행할까요?' : '수정 내용을 발행할까요?',
      '<code>' + esc(path) + '</code>' + (imgs.length ? '<br>이미지 ' + imgs.length + '개 포함' : '') +
      '<br><span class="muted">GitHub에 커밋되고, 보통 1~2분 뒤 블로그에 반영됩니다.</span>', '발행').then(function (ok) {
      if (!ok) return;
      $('publishBtn').disabled = true;
      setStatus('발행 중…');
      var headSha;
      var check = isNew ? Promise.resolve() : gh('/contents/' + encPath(path) + '?ref=' + CFG.branch).then(function (f) {
        if (f.sha !== cur.sha) {
          return confirmBox('원본이 바뀌었습니다', '이 글을 연 뒤 GitHub에서 원본이 수정되었습니다. 덮어쓸까요?', '덮어쓰기').then(function (yes) {
            if (!yes) throw new Error('발행을 취소했습니다.');
          });
        }
      });
      check.then(function () { return gh('/git/ref/heads/' + CFG.branch); })
        .then(function (ref) { headSha = ref.object.sha; return gh('/git/commits/' + headSha); })
        .then(function (commit) {
          var tree = [{ path: path, mode: '100644', type: 'blob', content: text }];
          imgs.forEach(function (p) { tree.push({ path: p.replace(/^\//, ''), mode: '100644', type: 'blob', sha: cur.pending[p].sha }); });
          return gh('/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: tree } });
        })
        .then(function (tree) {
          return gh('/git/commits', { method: 'POST', body: { message: (isNew ? 'Publish: ' : 'Update: ') + meta.title, tree: tree.sha, parents: [headSha] } });
        })
        .then(function (commit) {
          return gh('/git/refs/heads/' + CFG.branch, { method: 'PATCH', body: { sha: commit.sha } }).then(function () { return commit; });
        })
        .then(function (commit) {
          clearDraft();
          cur.path = path;
          clearDraft();
          return gh('/contents/' + encPath(path) + '?ref=' + commit.sha).then(function (f) {
            cur.sha = f.sha;
            dirty = false;
            $('fileLabel').textContent = path;
            $('viewLink').href = CFG.site + meta.permalink;
            $('viewLink').hidden = false;
            if (isNew) posts.unshift({ path: path, name: path.split('/').pop(), title: meta.title, category: meta.category, date: meta.date });
            else posts.forEach(function (p) { if (p.path === path) { p.title = meta.title; p.category = meta.category; p.date = meta.date; } });
            renderList(); highlight(path); updateFilePreview();
            toast('발행했습니다. 블로그 반영까지 1~2분 걸립니다.');
            watchBuild(commit.sha);
          });
        })
        .catch(function (e) { setStatus(''); if (e.message !== '발행을 취소했습니다.') toast('발행 실패: ' + e.message, true); })
        .then(function () { $('publishBtn').disabled = false; });
    });
  }

  // GitHub Pages 빌드 상태(Actions 읽기 권한이 있을 때만)
  function watchBuild(sha) {
    var tries = 0;
    setStatus('블로그 반영 중…');
    (function poll() {
      tries++;
      gh('/actions/runs?head_sha=' + sha + '&per_page=5').then(function (r) {
        var run = (r.workflow_runs || [])[0];
        if (run && run.status === 'completed') {
          setStatus(run.conclusion === 'success' ? '블로그 반영 완료 ✓' : '블로그 빌드 실패 — GitHub Actions 확인 필요');
          if (run.conclusion !== 'success') toast('블로그 빌드가 실패했습니다. GitHub → Actions에서 오류를 확인하세요.', true, 9000);
          return;
        }
        if (tries < 40) setTimeout(poll, 8000); else setStatus('');
      }).catch(function () { setStatus('발행 완료 (반영까지 1~2분)'); });
    })();
  }

  // ───────────────────────── 시작 ─────────────────────────
  function buildToolbars() {
    var sel = $('skeleton');
    Object.keys(SKELETONS).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = SKELETONS[k].label; sel.appendChild(o);
    });
    sel.onchange = function () {
      var k = sel.value; sel.value = '';
      if (!k) return;
      var empty = !editor.getMarkdown().trim();
      (empty ? Promise.resolve('replace') : modal('<h3>글 뼈대 넣기</h3><p>이미 작성한 내용이 있습니다.</p>', [
        { label: '취소', value: '' }, { label: '커서 위치에 추가', value: 'insert' }, { label: '전체 바꾸기', value: 'replace', primary: true }
      ])).then(function (how) {
        if (how === 'replace') { setBody(SKELETONS[k].md); markDirty(); }
        else if (how === 'insert') insertMarkdown(SKELETONS[k].md);
      });
    };
    var wrap = $('blocks');
    BLOCKS.forEach(function (b) {
      var el = document.createElement('button');
      el.type = 'button'; el.textContent = b.label;
      el.addEventListener('mousedown', function (e) { e.preventDefault(); });
      el.onclick = function () { insertMarkdown(b.md); };
      wrap.appendChild(el);
    });
    document.querySelectorAll('.mode button').forEach(function (b) {
      b.onclick = function () { setMode(b.dataset.mode); };
    });
    CATEGORIES.forEach(function (c) {
      var o = document.createElement('option'); o.value = o.textContent = c.name; $('category').appendChild(o);
    });
  }

  function bind() {
    $('newBtn').onclick = openNew;
    $('publishBtn').onclick = publish;
    $('search').oninput = renderList;
    $('postList').onclick = function (e) {
      var li = e.target.closest('li.post');
      if (li) openPost(posts.filter(function (p) { return p.path === li.dataset.path; })[0]);
    };
    $('category').onchange = function () { onCategoryChange(); };
    ['title', 'tags', 'permalink', 'excerpt', 'date', 'modified', 'toc', 'tocSticky'].forEach(function (id) {
      $(id).addEventListener('input', markDirty);
      $(id).addEventListener('change', markDirty);
    });
    $('logoutBtn').onclick = function () {
      confirmBox('토큰을 지울까요?', '이 브라우저에 저장된 GitHub 토큰을 삭제합니다. 임시저장 글은 남습니다.', '지우기').then(function (ok) {
        if (ok) { localStorage.removeItem(TOKEN_KEY); location.reload(); }
      });
    };
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveDraft(); toast('임시저장했습니다'); }
    });
    window.addEventListener('beforeunload', function () { if (dirty) saveDraft(); });
  }

  function start() {
    $('login').hidden = true;
    $('app').hidden = false;
    buildToolbars();
    createEditor();
    bind();
    loadPosts();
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

  $('loginBtn').onclick = login;
  $('token').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });

  if (token) {
    gh('').then(start).catch(function () { token = ''; $('login').hidden = false; $('loginMsg').textContent = '저장된 토큰이 만료되었거나 올바르지 않습니다.'; });
  } else {
    $('login').hidden = false;
  }

  // 테스트용 노출
  window.__admin = { addHardBreaks: addHardBreaks, stripHardBreaks: stripHardBreaks, riskyHtml: riskyHtml, parsePost: parsePost, buildFrontMatter: buildFrontMatter, get editor() { return editor; }, get cur() { return cur; } };
})();
