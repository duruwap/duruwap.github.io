// Markdown 원문 문서 렌더러 (두둑 이용약관·개인정보 처리방침)
// <article data-src="../legal/privacy.md">의 MD 원문을 그대로 읽어 다른 앱 문서와 같은 모양(번호 붙은 섹션,
// 목차, 표)으로 그린다. 문구는 HTML에 두지 않으므로 원문과 화면이 어긋나지 않는다.
// 외부 라이브러리·쿠키·저장소(localStorage 등)·추적을 쓰지 않는다.
//
// 원문 규칙
//   # 제목                     → h1 (문서 제목)
//   제목 바로 아래 목록         → 문서 정보 줄(시행일 · 버전)
//   첫 ## 앞의 문단             → 머리 요약(lead)
//   ## 1. 제목 {#앵커}          → 번호 01이 붙은 섹션, 목차 항목. "제1조 (목적)"은 번호 "제1조"
//   ### 제목 {#앵커}            → 섹션 안 소제목
//   표: 2열이면 항목-내용 표(머리글 줄 없음), 3열 이상이면 일반 표(좁은 화면에서 카드)
//   **굵게**, `코드`, [글](주소), 맨 주소·이메일 자동 링크, 목록(들여쓰기 중첩), 표, <!-- 주석(숨김) -->
(function () {
  'use strict';

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function safeHref(url) {
    url = url.trim();
    return /^(https?:|mailto:|#|\.{0,2}\/|[\w-]+(\.html)?(#[\w-]*)?$)/i.test(url) ? url : '#';
  }
  function emphasis(s) { return s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); }

  function inline(src) {
    var slots = [];
    function hold(html) { slots.push(html); return '\u0000' + (slots.length - 1) + '\u0000'; }
    var s = src;
    s = s.replace(/`([^`]+)`/g, function (_, c) { return hold('<code>' + esc(c) + '</code>'); });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, text, url) {
      var href = safeHref(url);
      return hold('<a href="' + esc(href) + '"' + (/^https?:/i.test(href) ? ' rel="noopener"' : '') + '>' + emphasis(esc(text)) + '</a>');
    });
    s = s.replace(/https?:\/\/[^\s<>()|]+[^\s<>()|.,]/g, function (url) {
      return hold('<a href="' + esc(url) + '" rel="noopener">' + esc(url.replace(/^https?:\/\//, '')) + '</a>');
    });
    s = s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, function (mail) {
      return hold('<a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a>');
    });
    s = emphasis(esc(s));
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return slots[+i]; });
  }
  function plain(src) { return src.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'); }

  function heading(text) {
    var m = text.match(/^(.*?)\s*\{#([A-Za-z][\w-]*)\}\s*$/);
    var h = { text: m ? m[1] : text, id: m ? m[2] : null, num: '' };
    if ((m = h.text.match(/^(\d+)\.\s+(.+)$/))) { h.num = (m[1].length < 2 ? '0' : '') + m[1]; h.text = m[2]; }
    else if ((m = h.text.match(/^(제\d+조)\s*\((.+)\)$/))) { h.num = m[1]; h.text = m[2]; }
    return h;
  }
  function numSpan(h) { return h.num ? '<span class="num">' + esc(h.num) + '</span>' : ''; }

  function cells(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
  }

  var LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
  function list(items, start) {
    var base = items[start].indent, ordered = items[start].ordered;
    var html = ordered ? '<ol>' : '<ul>', i = start;
    while (i < items.length && items[i].indent >= base) {
      if (items[i].indent > base) { i++; continue; }
      if (items[i].ordered !== ordered) break;
      html += '<li>' + inline(items[i].text);
      var j = i + 1;
      if (j < items.length && items[j].indent > base) { var sub = list(items, j); html += sub.html; j = sub.next; }
      html += '</li>';
      i = j;
    }
    return { html: html + (ordered ? '</ol>' : '</ul>'), next: i };
  }

  function render(md) {
    var lines = md.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '').split('\n');
    var out = [], toc = [], title = '', state = 'start', open = false, auto = 0, i = 0;

    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }

      var hm = line.match(/^(#{1,3})\s+(.*)$/);
      if (hm) {
        var h = heading(hm[2]);
        if (hm[1].length === 1) {
          title = h.text;
          out.push('<h1>' + inline(h.text) + '</h1>');
          state = 'title';
        } else if (hm[1].length === 2) {
          var id = h.id || 's' + (++auto);
          if (open) out.push('</section>');
          if (state !== 'body') out.push('<!--toc-->');
          out.push('<section id="' + esc(id) + '"><h2>' + numSpan(h) + inline(h.text) + '</h2>');
          toc.push({ id: id, num: h.num, text: plain(h.text) });
          open = true;
          state = 'body';
        } else {
          out.push('<h3' + (h.id ? ' id="' + esc(h.id) + '"' : '') + ' class="sub-title">' + inline(h.text) + '</h3>');
        }
        i++;
        continue;
      }

      if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
        var head = cells(line), kv = head.length === 2;
        // 2열 표는 다른 문서와 같은 항목-내용 표(kv)로 그리고 머리글 줄은 두지 않는다
        var t = '<div class="table-wrap"><table' + (kv ? ' class="kv"' : '') + '>';
        if (!kv) {
          t += '<thead><tr>';
          head.forEach(function (c) { t += '<th scope="col">' + inline(c) + '</th>'; });
          t += '</tr></thead>';
        }
        t += '<tbody>';
        i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          t += '<tr>';
          cells(lines[i]).forEach(function (c, k) {
            if (kv && k === 0) t += '<th scope="row">' + inline(c) + '</th>';
            else t += '<td data-label="' + esc(plain(head[k] || '')) + '">' + inline(c) + '</td>';
          });
          t += '</tr>';
          i++;
        }
        out.push(t + '</tbody></table></div>');
        continue;
      }

      if (LIST.test(line)) {
        var items = [];
        while (i < lines.length && lines[i].trim()) {
          var m = lines[i].match(LIST);
          if (m) items.push({ indent: m[1].replace(/\t/g, '    ').length, ordered: /\d/.test(m[2]), text: m[3] });
          else if (items.length) items[items.length - 1].text += ' ' + lines[i].trim();
          i++;
        }
        if (state === 'title') {
          // 제목 아래 문서 정보: 시행일 · 버전
          out.push('<p class="meta">' + items.map(function (it) { return inline(it.text); }).join(' · ') + '</p>');
          state = 'intro';
          continue;
        }
        for (var p = 0; p < items.length;) { var r = list(items, p); out.push(r.html); p = r.next; }
        continue;
      }

      var para = [];
      while (i < lines.length && lines[i].trim() && !/^#{1,3}\s/.test(lines[i]) && !LIST.test(lines[i]) && !/^\s*\|/.test(lines[i])) {
        para.push(lines[i].trim());
        i++;
      }
      out.push((state === 'body' ? '<p>' : '<p class="lead">') + inline(para.join(' ')) + '</p>');
    }
    if (open) out.push('</section>');
    return { html: out.join('\n'), toc: toc, title: title };
  }

  function tocItems(toc) {
    return toc.map(function (t) {
      return '<li><a href="#' + esc(t.id) + '">' + (t.num ? '<span class="num">' + esc(t.num) + '</span>' : '') + esc(t.text) + '</a></li>';
    }).join('');
  }

  function scrollToHash() {
    if (!location.hash) return;
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = location.hash.slice(1); }
    var el = document.getElementById(id);
    if (!el) return;
    var root = document.documentElement, prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    el.scrollIntoView();
    root.style.scrollBehavior = prev;
  }

  var article = document.querySelector('article[data-src]');
  if (!article) return;
  var body = article.querySelector('.doc-body');
  var src = article.getAttribute('data-src');

  function show(doc) {
    var items = tocItems(doc.toc);
    // 좁은 화면: 본문 위 목차 / 넓은 화면: 왼쪽 목차(.toc, toc.js가 읽는 위치 표시)
    var inlineToc = '<nav class="toc-inline" aria-label="목차"><p class="toc-title">목차</p><ol>' + items + '</ol></nav>';
    body.innerHTML = doc.html.replace('<!--toc-->', inlineToc);
    var side = document.querySelector('nav.toc ol');
    if (side) side.innerHTML = items;
    if (doc.title) document.title = (article.getAttribute('data-app') || '') + ' ' + doc.title;
    var toc = article.getAttribute('data-toc');
    if (toc) { var s = document.createElement('script'); s.src = toc; document.body.appendChild(s); }
    scrollToHash();
  }

  fetch(src, { cache: 'no-cache', credentials: 'omit' })
    .then(function (res) { if (!res.ok) throw new Error(res.status); return res.text(); })
    .then(function (md) { show(render(md)); })
    .catch(function () {
      body.querySelector('.meta').innerHTML = '문서를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 <a href="">다시 시도</a>해 주세요. ' +
        '<a href="' + esc(src) + '">원문 보기</a>';
    });
  window.addEventListener('hashchange', scrollToHash);
})();
