/*
 * 두둑 법적 문서 렌더러
 * legal/*.md 원문을 그대로 읽어 화면에 그린다. 원문과 화면이 어긋나지 않도록
 * 문서 내용은 HTML에 두지 않고 이 파일이 Markdown을 해석해 만든다.
 * 외부 라이브러리·쿠키·저장소(localStorage 등)·네트워크 추적을 쓰지 않는다.
 *
 * 지원하는 문법: # ~ ### 제목(끝에 {#앵커}), 문단, 굵게(**), 인라인 코드(`),
 * 링크([글](주소)), 맨 주소·이메일 자동 링크, 순서 있는/없는 목록(들여쓰기 중첩),
 * 표, HTML 주석(<!-- -->, 화면에 표시하지 않음).
 * 제목 바로 아래 첫 목록은 문서 정보(서비스·시행일·버전)로 보여 준다.
 */
(function () {
  "use strict";

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function safeHref(url) {
    url = url.trim();
    if (/^(https?:|mailto:)/i.test(url) || /^[#./]/.test(url) || /^[\w-]+\/?(#[\w-]*)?$/.test(url)) return url;
    return "#";
  }

  function inline(src) {
    var slots = [];
    function hold(html) { slots.push(html); return "\u0000" + (slots.length - 1) + "\u0000"; }

    var s = src;
    // 인라인 코드
    s = s.replace(/`([^`]+)`/g, function (_, c) { return hold("<code>" + esc(c) + "</code>"); });
    // [글](주소)
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, text, url) {
      var href = safeHref(url);
      var ext = /^https?:/i.test(href) ? ' rel="noopener"' : "";
      return hold('<a href="' + esc(href) + '"' + ext + ">" + emphasis(esc(text)) + "</a>");
    });
    // 맨 주소
    s = s.replace(/https?:\/\/[^\s<>()【】|]+[^\s<>()【】|.,)]/g, function (url) {
      return hold('<a href="' + esc(url) + '" rel="noopener">' + esc(url) + "</a>");
    });
    // 이메일
    s = s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, function (mail) {
      return hold('<a href="mailto:' + esc(mail) + '">' + esc(mail) + "</a>");
    });
    s = emphasis(esc(s));
    // 【확인 필요…】 표시
    s = s.replace(/【([^】]*)】/g, '<mark class="todo">【$1】</mark>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return slots[+i]; });
  }

  function emphasis(s) {
    return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  function headingParts(text) {
    var m = text.match(/^(.*?)\s*\{#([A-Za-z][\w-]*)\}\s*$/);
    return m ? { text: m[1], id: m[2] } : { text: text, id: null };
  }

  function splitRow(line) {
    var t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    return t.split("|").map(function (c) { return c.trim(); });
  }

  var LIST_RE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

  function renderList(items, start) {
    // items: [{indent, ordered, text}] — start 위치의 들여쓰기 수준을 하나의 목록으로 만든다.
    var base = items[start].indent;
    var ordered = items[start].ordered;
    var html = ordered ? "<ol>" : "<ul>";
    var i = start;
    while (i < items.length && items[i].indent >= base) {
      if (items[i].indent > base) { i++; continue; }
      if (items[i].ordered !== ordered) break;
      html += "<li>" + inline(items[i].text);
      var j = i + 1;
      if (j < items.length && items[j].indent > base) {
        var sub = renderList(items, j);
        html += sub.html;
        j = sub.next;
      }
      html += "</li>";
      i = j;
    }
    html += ordered ? "</ol>" : "</ul>";
    return { html: html, next: i };
  }

  function render(md) {
    md = md.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?-->/g, "");
    var lines = md.split("\n");
    var out = [];
    var toc = [];
    var title = "";
    var afterTitle = false;
    var autoId = 0;
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (!line.trim()) { i++; continue; }

      var h = line.match(/^(#{1,3})\s+(.*)$/);
      if (h) {
        var level = h[1].length;
        var parts = headingParts(h[2]);
        if (level === 1) {
          title = parts.text;
          out.push('<h1 id="top">' + inline(parts.text) + "</h1>");
          afterTitle = true;
        } else {
          var id = parts.id || "section-" + (++autoId);
          out.push("<h" + level + ' id="' + esc(id) + '">' + inline(parts.text) + "</h" + level + ">");
          if (level === 2) toc.push({ id: id, text: parts.text });
          afterTitle = false;
        }
        i++;
        continue;
      }

      if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
        var head = splitRow(line);
        i += 2;
        var t = '<div class="table-wrap"><table><thead><tr>';
        head.forEach(function (c) { t += "<th scope=\"col\">" + inline(c) + "</th>"; });
        t += "</tr></thead><tbody>";
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          t += "<tr>";
          splitRow(lines[i]).forEach(function (c) { t += "<td>" + inline(c) + "</td>"; });
          t += "</tr>";
          i++;
        }
        t += "</tbody></table></div>";
        if (head.length <= 2) t = t.replace('class="table-wrap"', 'class="table-wrap narrow"');
        out.push(t);
        afterTitle = false;
        continue;
      }

      if (LIST_RE.test(line)) {
        var items = [];
        while (i < lines.length && lines[i].trim()) {
          var m = lines[i].match(LIST_RE);
          if (m) {
            items.push({ indent: m[1].replace(/\t/g, "    ").length, ordered: /\d/.test(m[2]), text: m[3] });
          } else if (items.length) {
            items[items.length - 1].text += " " + lines[i].trim();
          }
          i++;
        }
        var pos = 0;
        while (pos < items.length) {
          var r = renderList(items, pos);
          var listHtml = r.html;
          if (afterTitle) {
            listHtml = listHtml.replace(/^<(ul|ol)>/, '<$1 class="doc-meta">');
            afterTitle = false;
          }
          out.push(listHtml);
          pos = r.next;
        }
        continue;
      }

      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3})\s/.test(lines[i]) && !LIST_RE.test(lines[i]) && !/^\s*\|/.test(lines[i])) {
        para.push(lines[i].trim());
        i++;
      }
      out.push("<p>" + inline(para.join(" ")) + "</p>");
      afterTitle = false;
    }

    return { html: out.join("\n"), toc: toc, title: title };
  }

  function scrollToHash() {
    if (!location.hash) return;
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = location.hash.slice(1); }
    var el = document.getElementById(id);
    if (!el) return;
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    el.scrollIntoView();
    root.style.scrollBehavior = prev;
  }

  function show(doc) {
    var article = document.getElementById("doc");
    var nav = document.getElementById("toc");
    article.innerHTML = doc.html;

    if (doc.toc.length) {
      var list = '<h2 class="toc-title">목차</h2><ol>';
      doc.toc.forEach(function (t) {
        list += '<li><a href="#' + esc(t.id) + '">' + inline(t.text).replace(/<\/?a\b[^>]*>/g, "") + "</a></li>";
      });
      nav.innerHTML = list + "</ol>";
      nav.hidden = false;
      // 목차를 제목·문서 정보 바로 뒤로 옮긴다.
      var anchor = article.querySelector(".doc-meta") || article.querySelector("h1");
      if (anchor) anchor.insertAdjacentElement("afterend", nav);
    }
    if (doc.title) document.title = doc.title + " · 두둑";
    document.documentElement.setAttribute("aria-busy", "false");
    scrollToHash();
  }

  function fail(src) {
    var article = document.getElementById("doc");
    article.innerHTML =
      '<p class="error">문서를 불러오지 못했어요. 네트워크 연결을 확인한 뒤 ' +
      '<a href="">다시 시도</a>해 주세요. 원문은 <a href="' + esc(src) + '">여기</a>에서도 볼 수 있어요.</p>';
    document.documentElement.setAttribute("aria-busy", "false");
  }

  var article = document.getElementById("doc");
  var src = article && article.getAttribute("data-src");
  if (!src) return;

  fetch(src, { cache: "no-cache", credentials: "omit" })
    .then(function (res) { if (!res.ok) throw new Error(res.status); return res.text(); })
    .then(function (md) { show(render(md)); })
    .catch(function () { fail(src); });

  window.addEventListener("hashchange", scrollToHash);
})();
