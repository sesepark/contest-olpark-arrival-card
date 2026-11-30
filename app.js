/* 올팍 도착카드 화면 */
(function () {
  "use strict";
  var E = window.Engine, D = window.DEMO, RC = window.REAL_CONG;
  var SITE = location.origin + location.pathname;
  var state = { mode: "demo", label: "", rows: null, model: null, events: [], sel: 0, month: "2026-12" };
  var $ = function (id) { return document.getElementById(id); };
  var WD = ["일", "월", "화", "수", "목", "금", "토"];

  function demoRows() {
    return D.rows.map(function (r) { return { date: r[0], hour: r[1], in: r[2], out: r[3], venue: r[4], start: r[5], rain: r[6] }; });
  }
  function hh(h) { return (h < 10 ? "0" : "") + h + ":00"; }
  function md(date) { var d = new Date(date + "T12:00:00"); return (d.getMonth() + 1) + "월 " + d.getDate() + "일(" + WD[d.getDay()] + ")"; }
  function mdShort(date) { var d = new Date(date + "T12:00:00"); return (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")"; }
  function toast(t) { var x = $("toast"); x.textContent = t; x.classList.add("on"); setTimeout(function () { x.classList.remove("on"); }, 1600); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function tagDemo() { return state.mode === "demo" ? ' <span class="tag">시연값</span>' : ""; }

  function setBanner() {
    var b = $("banner");
    if (state.mode === "demo") {
      b.className = "banner demo page";
      b.innerHTML = "<b>시연 중</b><span>달력·카드의 시간대별 예측은 <b>시연용 가상 데이터</b>(인증키가 필요한 연계 데이터 15164822와 같은 형태로 만든 예시 값)로 계산합니다. " +
        "<b>‘실제 기록’ 표시가 붙은 숫자</b>는 공공데이터포털에서 받은 주차장 혼잡도 정보(15164156) 실제 파일 값입니다. 가상 데이터는 이 실제 기록의 주말 첫 만차 시각(가운데 값 13시대)에 맞춰 보정했습니다. " +
        "<a href='#' data-go='data'>④ 실제 데이터 넣기</a>에서 공공데이터포털 파일을 넣으면 같은 화면이 실제 값으로 바뀝니다.</span>";
    } else {
      b.className = "banner real page";
      b.innerHTML = "<b>실제 데이터</b><span>" + esc(state.label) + " 로 계산 중입니다. <a href='#' id='back-demo'>시연 데이터로 돌아가기</a></span>";
      var bd = $("back-demo"); if (bd) bd.onclick = function (e) { e.preventDefault(); useDemo(); };
    }
  }

  function predictFor(ev) { return E.predict(state.model, ev); }

  /* ---------- 달력 ---------- */
  function renderCal() {
    var y = +state.month.slice(0, 4), m = +state.month.slice(5, 7);
    $("cal-title").textContent = y + "년 " + m + "월 공연·행사 달력";
    var first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
    var html = WD.map(function (w, i) { return '<div class="dow' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</div>"; }).join("");
    for (var i = 0; i < first.getDay(); i++) html += '<div class="day empty"></div>';
    var high = 0, mid = 0, list = [];
    for (var d = 1; d <= days; d++) {
      var ds = state.month + "-" + (d < 10 ? "0" : "") + d;
      var hol = E.isWeekend(ds) && new Date(ds + "T12:00:00").getDay() % 6 !== 0;
      html += '<div class="day' + (hol ? " hol" : "") + '"><div class="dn">' + d + (hol ? " 휴일" : "") + "</div>";
      state.events.forEach(function (ev, idx) {
        if (ev.date !== ds) return;
        var p = predictFor(ev);
        if (p.risk === "high") high++; else if (p.risk === "mid") mid++;
        list.push({ ev: ev, p: p, idx: idx });
        html += '<button class="chip ' + p.risk + (idx === state.sel ? " sel" : "") + '" data-ev="' + idx + '"><span class="t">' + esc(ev.venue || "공원 방문") + " " + (ev.start != null ? ev.start + "시" : "") + "</span>" +
          (p.fullHour != null ? "만차 " + p.fullHour + "시대" : p.busyHour != null ? "혼잡 " + p.busyHour + "시대" : "여유") + "</button>";
      });
      html += "</div>";
    }
    $("cal").innerHTML = html;
    $("stats").innerHTML =
      stat(state.events.filter(function (e) { return e.date.slice(0, 7) === state.month; }).length + "건", "이달 공연·행사") +
      stat(high + "일", "만차 위험 높음" + (state.mode === "demo" ? " (시연값)" : "")) +
      stat(mid + "일", "주의") +
      stat(state.mode === "demo" ? "가상" : "실제", "계산에 쓴 데이터");
    list.sort(function (a, b) { var r = { high: 0, mid: 1, low: 2 }; return r[a.p.risk] - r[b.p.risk] || (a.ev.date < b.ev.date ? -1 : 1); });
    $("risklist").innerHTML = list.filter(function (x) { return x.p.risk !== "low"; }).map(function (x) {
      return '<div style="padding:7px 0;border-bottom:1px solid var(--line)"><b>' + mdShort(x.ev.date) + " " + esc(x.ev.venue) + " " + x.ev.start + "시</b> — " +
        (x.p.fullHour != null ? "<span class='bad-t'>" + x.p.fullHour + "시대 만차 예상</span>, " : "") +
        "도착 권장 " + (x.p.arriveBy != null ? x.p.arriveBy + "시 전" : "-") +
        (x.p.risk === "high" ? "<br><span class='small'>→ 전날 알림 발송 · 안내요원 증원 검토 · 대중교통 안내 강화</span>" : "") + "</div>";
    }).join("") || "이달에는 만차가 예상되는 날이 없습니다.";
    Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (b) {
      b.onclick = function () { state.sel = +b.dataset.ev; renderAll(); go("card"); };
    });
  }
  function stat(n, l) { return '<div class="stat"><div class="n">' + n + '</div><div class="l">' + l + "</div></div>"; }

  /* ---------- 카드 ---------- */
  function cardHTML(ev, p) {
    var from = Math.max(8, (ev.start != null ? ev.start : 15) - 7), to = Math.min(23, (ev.start != null ? ev.start : 15) + 4);
    var n = to - from + 1, cells = "", labels = "";
    for (var h = from; h <= to; h++) {
      var pct = Math.round(100 * p.curve[h] / p.capacity);
      cells += '<div class="' + p.levels[h] + (h === ev.start ? " st" : "") + '" title="' + h + "시대 약 " + pct + '%"></div>';
      labels += "<span>" + h + "</span>";
    }
    var full = p.fullHour != null;
    var bigCls = p.arriveBy == null ? "big okk" : "big";
    var bigTxt = p.arriveBy == null ? "주차 여유 예상" : hh(p.arriveBy) + " 전 도착";
    var bigSub = p.arriveBy == null ? "평소처럼 오셔도 됩니다" : (full ? "이 시각 전에 오면 주차할 자리가 있을 가능성이 큽니다. 이후엔 만차" : "이 시각부터 붐빕니다");
    return '<div class="phone"><div class="card-h"><div class="k">올림픽공원 공연 도착 안내</div><div class="ttl">' + md(ev.date) + " " + esc(ev.venue || "공원 방문") +
      (ev.start != null ? " " + hh(ev.start) + " 공연" : "") + "</div></div>" +
      '<div class="card-b"><div class="' + bigCls + '"><div class="s">자가용이라면</div><div class="v">' + bigTxt + '</div><div class="s">' + bigSub + "</div></div>" +
      '<div style="margin-top:14px;font-size:13px;font-weight:700">시간대별 주차장 상황' + tagDemo() + "</div>" +
      '<div class="strip" style="--n:' + n + ';margin-top:20px">' + cells + '</div><div class="strip-l" style="--n:' + n + '">' + labels + "</div>" +
      '<div class="legend" style="margin-top:6px;font-size:11.5px"><span><i style="background:var(--ok)"></i>여유</span><span><i style="background:var(--busy)"></i>혼잡</span><span><i style="background:var(--full)"></i>만차</span></div>' +
      '<div class="rows">' +
      (full ? '<div class="row"><span class="ic">🅿️</span><span><b>' + p.fullHour + "시대</b>에 공원 주차장이 가득 찰 것으로 보여요.</span></div>" : "") +
      '<div class="row"><span class="ic">🚇</span><span>' + (full ? "<b>지하철을 권해요.</b> " : "") + "5·9호선 올림픽공원역, 8호선 몽촌토성역, 9호선 한성백제역</span></div>" +
      (p.exitHour != null && ev.start != null ? '<div class="row"><span class="ic">🚗</span><span>공연이 끝난 뒤 <b>' + p.exitHour + "시대</b>에 출차가 몰려요. 급하지 않다면 조금 늦게 나오세요.</span></div>" : "") +
      '<div class="row"><span class="ic">📍</span><span>당일에는 실시간 주차현황(동2·남2·북2문)을 이 카드에서 확인할 수 있게 연결합니다.' + (state.mode === "demo" ? ' <span class="tag">시범 단계</span>' : "") + "</span></div>" +
      realRow(ev) +
      "</div></div>" +
      '<div class="card-f">한국체육산업개발(주) 개방 공공데이터(연계 데이터·주차장 혼잡도·공연정보)로 계산한 안내입니다.' + (state.mode === "demo" ? " <b>지금은 시연용 가상 데이터</b>입니다." : "") + "</div></div>";
  }

  var HOLI = ["2026-12-25", "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-03-01", "2027-03-02"];
  function isWkHoli(date) { var w = new Date(date + "T12:00:00").getDay(); return w === 0 || w === 6 || HOLI.indexOf(date) >= 0; }
  function realRow(ev) {
    if (!RC) return "";
    var S = RC.summary, wk = S.full_days_weekend_holiday, fd = S.full_days, n = S.first_full_days_valid, late = 0;
    for (var k in S.first_full_hour_hist) if (+k >= S.first_full_hour_median) late += S.first_full_hour_hist[k];
    var t = isWkHoli(ev.date)
      ? "<b>실제 기록</b>: 주말·공휴일 만차 날의 첫 만차는 가운데 값 <b>" + S.first_full_hour_median + "시대</b>였어요. 첫 만차 시각이 남은 만차 날 " + n + "일 중 " + late + "일(" + Math.round(100 * late / n) + "%)은 " + S.first_full_hour_median + "시 이후에 처음 찼어요."
      : "<b>실제 기록</b>: 평일 만차는 드물었어요(만차 날 " + fd + "일 중 " + (fd - wk) + "일).";
    return '<div class="row"><span class="ic">📊</span><span>' + t + ' <span class="tag real">혼잡도 정보 15164156</span></span></div>';
  }
  function renderReal() {
    var box = $("realbox"); if (!box || !RC) return;
    var S = RC.summary, H = S.first_full_hour_hist, n = S.first_full_days_valid, mx = 0, h;
    for (h in H) mx = Math.max(mx, H[h]);
    var bars = "", cum = 0;
    for (h = 9; h <= 17; h++) {
      var c = H[String(h)] || 0; cum += c;
      bars += '<div class="rb"><div class="rv">' + c + '일</div><div class="rbar" style="height:' + Math.round(90 * c / mx) + 'px;background:' + (c >= 0.6 * mx ? "var(--full)" : c >= 0.3 * mx ? "var(--busy)" : "#f3b3b5") + '"></div><div class="rl">' + h + '시</div><div class="rc">' + Math.round(100 * cum / n) + '%</div></div>';
    }
    var wd = S.full_days_by_weekday;
    box.innerHTML = '<div class="stats">' +
      stat(S.full_days + "일", "만차가 나온 날 (기록 있는 " + S.days + "일 중, " + S.period[0].slice(0, 7).replace("-", ".") + "~" + S.period[1].slice(0, 7).replace("-", ".") + ")") +
      stat(Math.round(100 * S.full_days_weekend_holiday / S.full_days) + "%", "그중 주말·공휴일") +
      stat(S.first_full_hour_median + "시대", "첫 만차 시각 가운데 값") +
      stat(Math.round(100 * S.first_full_before["16"] / n) + "%", "16시 전에 이미 첫 만차") + "</div>" +
      '<div class="rbars">' + bars + '</div>' +
      '<p class="small" style="margin:6px 0 0">막대: 만차가 나온 날, 처음 만차가 기록된 시각(' + n + '일). 아래 %는 그 시각까지의 누적 비율. 요일별 만차 날: 토 ' + wd["토"] + " · 일 " + wd["일"] + " · 금 " + wd["금"] + " · 목 " + wd["목"] + " · 월~수 0. " +
      "기록 " + S.records.toLocaleString() + "건, 주차구역 " + S.areas.length + "곳. 이 파일에 기록이 있는 날은 " + S.days + "일(그중 주말·공휴일 " + S.weekend_holiday_days_recorded + "일)뿐이라, 기록이 없는 날의 상황은 알 수 없습니다. 18시 공연에 17시에 오면 이미 늦을 수 있습니다.</p>";
  }

  function renderCard() {
    var ev = state.events[state.sel]; if (!ev) return;
    var p = predictFor(ev);
    $("card").innerHTML = cardHTML(ev, p);
    var pct = function (h) { return Math.round(100 * p.curve[h] / p.capacity); };
    $("why").innerHTML =
      "<p style='margin:0 0 8px'>비슷한 과거 날 <b>" + p.n + "일</b>을 모았습니다. 기준은 " + esc(p.rule) + "입니다.</p>" +
      "<table class='t'><tr><th>시간대</th><th>예상 주차(용량 대비)</th><th>상태</th></tr>" +
      [ev.start - 4, ev.start - 3, ev.start - 2, ev.start - 1, ev.start].filter(function (h) { return h >= 0 && h < 24; }).map(function (h) {
        return "<tr><td>" + h + "시대</td><td>" + pct(h) + "%</td><td>" + { ok: "여유", busy: "혼잡", full: "만차" }[p.levels[h]] + "</td></tr>";
      }).join("") + "</table>" +
      "<p style='margin:8px 0 0'>용량 " + Math.round(p.capacity).toLocaleString() + "대 기준" + (state.mode === "demo" ? "(시연용 가정값)" : "") + ". 80% 이상은 혼잡, 95% 이상은 만차로 봅니다.</p>";
    var link = SITE + "?card=" + encodeURIComponent([ev.date, ev.venue, ev.start, ev.rain ? 1 : 0].join("|"));
    $("linkview").textContent = link;
    $("copy-link").onclick = function () { copy(link); };
    renderMsg(ev, p, link);
  }

  /* ---------- 문안 ---------- */
  function bytes(s) { var n = 0; for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) > 127 ? 2 : 1; return n; }
  function renderMsg(ev, p, link) {
    var short = "https://bit.ly/올팍";
    var when = mdShort(ev.date) + " " + (ev.venue || "") + " " + (ev.start != null ? ev.start + "시" : "");
    var sms, lms, web, staff;
    if (p.arriveBy != null) {
      sms = "[올림픽공원]" + mdShort(ev.date) + " 공연 자가용은 " + p.arriveBy + "시전 도착권장. 지하철 이용 권장";
      lms = "[올림픽공원 공연 도착 안내]\n" + when + " 공연 관람객께 알려 드립니다.\n\n" +
        "■ 자가용: " + hh(p.arriveBy) + " 전 도착을 권합니다." + (p.fullHour != null ? " " + p.fullHour + "시대에 공원 주차장이 가득 찰 것으로 예상됩니다." : "") + "\n" +
        "■ 대중교통: 5·9호선 올림픽공원역, 8호선 몽촌토성역, 9호선 한성백제역\n" +
        (p.exitHour != null ? "■ 귀가: 공연 후 " + p.exitHour + "시대에 출차가 몰립니다.\n" : "") +
        "\n시간대별 주차 예상 보기: " + link;
      web = "🅿️ " + when + " 공연일, 자가용은 " + hh(p.arriveBy) + " 전 도착을 권합니다. 지하철 5·9호선 올림픽공원역 이용을 추천해요.";
      staff = when + "\n· " + (p.busyHour != null ? p.busyHour + "시대 혼잡 시작" : "") + (p.fullHour != null ? " / " + p.fullHour + "시대 만차 예상" : "") +
        "\n· 만차 전 우회 안내 시작: " + (p.fullHour != null ? hh(Math.max(0, p.fullHour - 1)) : "-") + "\n· 출차 몰림: " + (p.exitHour != null ? p.exitHour + "시대" : "-");
    } else {
      sms = "[올림픽공원]" + mdShort(ev.date) + " 공연 주차 여유 예상. 지하철 5·9호선 올림픽공원역";
      lms = "[올림픽공원 공연 도착 안내]\n" + when + " 공연일에는 공원 주차장에 여유가 있을 것으로 예상됩니다.\n■ 대중교통: 5·9호선 올림픽공원역, 8호선 몽촌토성역, 9호선 한성백제역\n" +
        (p.exitHour != null ? "■ 귀가: 공연 후 " + p.exitHour + "시대에 출차가 몰립니다.\n" : "") + "\n시간대별 주차 예상 보기: " + link;
      web = "🅿️ " + when + " 공연일 주차 여유 예상. 그래도 지하철 이용을 권해요.";
      staff = when + "\n· 만차 예상 없음 · 출차 몰림: " + (p.exitHour != null ? p.exitHour + "시대" : "-");
    }
    $("m-sms").textContent = sms; $("m-lms").textContent = lms; $("m-web").textContent = web; $("m-staff").textContent = staff;
    var b = bytes(sms);
    $("c-sms").innerHTML = (b <= 90 ? "<span class='ok-t'>" : "<span class='bad'>") + b + "바이트 / 90바이트</span> · 링크는 발송처의 단축 주소를 붙입니다";
    $("c-lms").textContent = bytes(lms) + "바이트 / 2,000바이트";
    if (state.mode === "demo") $("c-sms").innerHTML += " · <span class='tag'>시연값</span>";
  }

  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("복사했습니다"); }, function () { toast("복사하지 못했습니다"); });
    else toast("이 브라우저는 복사를 지원하지 않습니다");
  }

  /* ---------- 실제 데이터 ---------- */
  var ROLE = {
    date: { name: "날짜", re: /일자|날짜|기준일|입차일|^date|ymd|^dt$|일시/i },
    hour: { name: "시간(시)", re: /시간대|^시간$|^시$|hour|^hh|시각/i },
    in: { name: "입차 대수", re: /입차.*(수|대수|건)|입차$|^in|entry|입고/i },
    out: { name: "출차 대수", re: /출차.*(수|대수|건)|출차$|^out|exit|출고/i },
    venue: { name: "공연장(선택)", re: /공연장|장소|시설명|venue|place|hall/i },
    start: { name: "공연 시작(선택)", re: /시작|개시|start|공연시간|공연시각/i },
    rain: { name: "강수(선택)", re: /강수|rain|precip|^rn|날씨/i }
  };

  function decode(buf) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, ""); }
    catch (e) { return new TextDecoder("euc-kr").decode(buf); }
  }
  function parseCSV(t) {
    var rows = [], row = [], f = "", q = false;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === "," || c === "\t") { row.push(f); f = ""; }
      else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
      else if (c !== "\r") f += c;
    }
    if (f !== "" || row.length) { row.push(f); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ""; }); });
    var head = rows.shift().map(function (h) { return h.trim(); });
    return { head: head, rows: rows.map(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = (r[j] || "").trim(); }); return o; }) };
  }
  function parseXML(t) {
    var doc = new DOMParser().parseFromString(t, "application/xml");
    var cand = doc.getElementsByTagName("item");
    if (!cand.length) {
      var cnt = {}, all = doc.getElementsByTagName("*");
      for (var i = 0; i < all.length; i++) if (all[i].children.length > 1) cnt[all[i].tagName] = (cnt[all[i].tagName] || 0) + 1;
      var best = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
      cand = best ? doc.getElementsByTagName(best) : [];
    }
    var rows = [], head = [];
    Array.prototype.forEach.call(cand, function (el) {
      var o = {};
      Array.prototype.forEach.call(el.children, function (c) { o[c.tagName] = c.textContent.trim(); if (head.indexOf(c.tagName) < 0) head.push(c.tagName); });
      rows.push(o);
    });
    return { head: head, rows: rows };
  }
  function parseJSON(t) {
    var j = JSON.parse(t), arr = null;
    (function find(o) { if (arr) return; if (Array.isArray(o) && o.length && typeof o[0] === "object") { arr = o; return; } if (o && typeof o === "object") Object.keys(o).forEach(function (k) { find(o[k]); }); })(j);
    arr = arr || [];
    var head = []; arr.forEach(function (o) { Object.keys(o).forEach(function (k) { if (head.indexOf(k) < 0) head.push(k); }); });
    return { head: head, rows: arr };
  }
  function normDate(s) {
    var m = String(s).match(/(\d{4})\D?(\d{1,2})\D?(\d{1,2})/);
    if (!m) return null;
    return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  }
  function normHour(s, dateField) {
    var t = String(s == null ? "" : s).trim();
    if (t === "" && dateField) { var m2 = String(dateField).match(/\d{4}\D?\d{1,2}\D?\d{1,2}[ T]?(\d{1,2})[:시]/); return m2 ? +m2[1] : null; }
    var m = t.match(/(\d{1,2})\s*(?:[:시~-]|$)/) || t.match(/^(\d{2})\d{2}$/);
    return m ? +m[1] : null;
  }
  function num(s) { var n = parseFloat(String(s).replace(/,/g, "")); return isNaN(n) ? 0 : n; }

  var loaded = { hourly: null, perCar: null, cong: null, names: [] };

  function handleFiles(files) {
    var todo = files.length; if (!todo) return;
    Array.prototype.forEach.call(files, function (file) {
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var t = decode(rd.result), tab;
          var s = t.trim();
          if (/\.xml$/i.test(file.name) || s[0] === "<") tab = parseXML(t);
          else if (/\.json$/i.test(file.name) || s[0] === "{" || s[0] === "[") tab = parseJSON(t);
          else tab = parseCSV(t);
          classify(file.name, tab);
        } catch (e) { $("dstate").innerHTML += "<p class='bad-t'>" + esc(file.name) + ": 읽지 못했습니다 (" + esc(e.message) + ")</p>"; }
        if (--todo === 0) showMapping();
      };
      rd.readAsArrayBuffer(file);
    });
  }

  function classify(name, tab) {
    var h = tab.head.join("|");
    loaded.names.push(name + " (" + tab.rows.length.toLocaleString() + "행)");
    var hasCong = tab.rows.slice(0, 200).some(function (r) { return Object.keys(r).some(function (k) { return /^(원활|혼잡|만차)$/.test(String(r[k]).trim()); }); });
    if (hasCong) { loaded.cong = tab; return; }
    if (/입차.*(일시|시간|시각)/.test(h) && /출차.*(일시|시간|시각)/.test(h) && !/입차.*(수|대수)/.test(h)) { loaded.perCar = tab; return; }
    loaded.hourly = tab;
  }

  function guess(head, re) { for (var i = 0; i < head.length; i++) if (re.test(head[i])) return head[i]; return ""; }

  function showMapping() {
    var out = "<div class='panel'><b>읽은 파일</b><div class='small'>" + loaded.names.map(esc).join("<br>") + "</div>";
    if (loaded.hourly) {
      var head = loaded.hourly.head;
      out += "<h3 style='font-size:15px;margin:14px 0 4px'>시간대별 입·출차 파일: 열 맞추기</h3><div class='small'>자동으로 짐작했습니다. 다르면 바꿔 주세요.</div><div class='map'>";
      Object.keys(ROLE).forEach(function (k) {
        var g = guess(head, ROLE[k].re);
        out += "<label class='f'>" + ROLE[k].name + "<select data-role='" + k + "'><option value=''>(없음)</option>" +
          head.map(function (x) { return "<option" + (x === g ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>";
      });
      out += "</div>";
    }
    if (loaded.perCar) out += "<p class='small'>차량별 입·출차 기록을 찾았습니다. 입차·출차 시각을 시간대별 대수로 묶어 계산합니다.</p>";
    if (loaded.hourly || loaded.perCar) {
      out += "<div class='map' style='grid-template-columns:1fr 2fr'><label class='f'>주차 용량(대, 모르면 비움)<input id='capin' type='number' min='1' placeholder='과거 최대값 사용'></label>" +
        "<div class='small' style='align-self:end'>비워 두면 기록상 가장 많이 주차돼 있던 대수를 ‘가득 참’으로 봅니다.</div></div>" +
        "<button class='btn or' id='apply'>이 데이터로 다시 계산</button>";
    }
    out += "</div>";
    $("dstate").innerHTML = out;
    var ap = $("apply"); if (ap) ap.onclick = function () { applyReal(); };
    if (loaded.cong) renderHeat(loaded.cong);
  }

  function applyReal(forcedMap) {
    var rows = [];
    if (loaded.hourly) {
      var map = {};
      Array.prototype.forEach.call(document.querySelectorAll("[data-role]"), function (s) { map[s.dataset.role] = s.value; });
      if (forcedMap && forcedMap.date) map = forcedMap;
      if (!map.date || !map.in || !map.out) { toast("날짜·입차·출차 열은 꼭 골라 주세요"); return; }
      loaded.hourly.rows.forEach(function (r) {
        var d = normDate(r[map.date]); if (!d) return;
        var h = normHour(map.hour ? r[map.hour] : "", r[map.date]); if (h == null) return;
        var rain = map.rain ? (/비|rain|눈/.test(r[map.rain]) || num(r[map.rain]) > 0 ? 1 : 0) : 0;
        rows.push({ date: d, hour: h, in: num(r[map.in]), out: num(r[map.out]), venue: map.venue ? r[map.venue] : "", start: map.start ? normHour(r[map.start]) : "", rain: rain });
      });
    }
    if (loaded.perCar) {
      var hd = loaded.perCar.head, ci = guess(hd, /입차.*(일시|시간|시각)/), co = guess(hd, /출차.*(일시|시간|시각)/), agg = {};
      loaded.perCar.rows.forEach(function (r) {
        [[ci, "in"], [co, "out"]].forEach(function (pair) {
          var d = normDate(r[pair[0]]), h = normHour("", r[pair[0]]); if (!d || h == null) return;
          var k = d + "|" + h; agg[k] = agg[k] || { date: d, hour: h, in: 0, out: 0, venue: "", start: "", rain: 0 }; agg[k][pair[1]]++;
        });
      });
      Object.keys(agg).forEach(function (k) { rows.push(agg[k]); });
    }
    if (rows.length < 48) { toast("계산할 수 있는 행이 너무 적습니다"); return; }
    var cap = +($("capin") && $("capin").value) || 0;
    state.rows = rows; state.model = E.makeModel(rows, cap); state.mode = "real";
    state.label = loaded.names.join(", ");
    var dates = state.model.days.map(function (d) { return d.date; });
    toast("실제 데이터 " + dates.length + "일치로 다시 계산했습니다");
    renderAll();
  }

  function renderHeat(tab) {
    var head = tab.head, cS = null;
    head.forEach(function (h) { if (cS) return; if (tab.rows.slice(0, 100).some(function (r) { return /^(원활|혼잡|만차)$/.test(String(r[h]).trim()); })) cS = h; });
    var cD = guess(head, /등록일|일자|날짜|date/i), cT = guess(head, /등록시간|시간|시각|time/i), cZ = guess(head, /구역/) || guess(head, /주차장|장소|zone/i);
    var grid = {}, tot = {};
    tab.rows.forEach(function (r) {
      var d = normDate(r[cD]); var h = normHour(r[cT], r[cD]); if (!d || h == null) return;
      var w = new Date(d + "T12:00:00").getDay(), k = w + "|" + h;
      tot[k] = (tot[k] || 0) + 1; if (String(r[cS]).trim() === "만차") grid[k] = (grid[k] || 0) + 1;
    });
    var hours = []; for (var h = 8; h <= 23; h++) hours.push(h);
    var html = "<p>기록 " + tab.rows.length.toLocaleString() + "건 · 칸 안의 숫자는 그 요일·시간대 기록 가운데 ‘만차’였던 비율(%)입니다." + (cZ ? " 구역 열: " + esc(cZ) : "") + "</p><table class='t heat'><tr><th></th>" +
      hours.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr>";
    [1, 2, 3, 4, 5, 6, 0].forEach(function (w) {
      html += "<tr><th>" + WD[w] + "</th>" + hours.map(function (h) {
        var k = w + "|" + h, t = tot[k] || 0; if (!t) return "<td style='color:#bbb'>·</td>";
        var p = Math.round(100 * (grid[k] || 0) / t), bg = p >= 50 ? "var(--full-bg)" : p >= 20 ? "var(--busy-bg)" : "#fff";
        return "<td style='background:" + bg + "'>" + p + "</td>";
      }).join("") + "</tr>";
    });
    $("heat").innerHTML = html + "</table>";
  }

  function renderBT() {
    var r = E.backtest(state.model);
    if (!r) { $("bt").textContent = "공연일 기록이 10일 미만이라 검증하지 않았습니다."; return; }
    $("bt").innerHTML = "<p style='margin:0'>" + r.cut + " 이전 자료만으로 그 뒤 공연일 <b>" + r.total + "일</b>을 예측했습니다. 만차 시각을 ±1시간 안에 맞히거나 ‘만차 없음’을 맞힌 날: <b>" + r.hit + "일</b>." +
      (r.fullTotal ? " 만차가 있었던 " + r.fullTotal + "일 가운데 " + r.fullHit + "일을 맞혔습니다." : "") + "</p>" +
      (state.mode === "demo" ? "<p class='bad-t' style='margin:6px 0 0'>지금 결과는 가상 데이터로 낸 것이라 성능을 뜻하지 않습니다. 실제 파일을 넣으면 실제 맞힘률이 여기에 나옵니다.</p>" : "");
  }

  /* ---------- 공통 ---------- */
  function go(v) {
    Array.prototype.forEach.call(document.querySelectorAll("nav.tabs button"), function (b) { b.classList.toggle("on", b.dataset.v === v); });
    Array.prototype.forEach.call(document.querySelectorAll("section.view"), function (s) { s.classList.toggle("on", s.id === "v-" + v); });
    window.scrollTo(0, 0);
  }
  function renderAll() { setBanner(); renderCal(); renderCard(); renderBT(); }

  function useDemo() {
    state.mode = "demo"; state.rows = demoRows(); state.model = E.makeModel(state.rows, D.capacity); renderAll();
  }

  function init() {
    var st = $("f-start"); for (var h = 10; h <= 21; h++) st.innerHTML += "<option" + (h === 18 ? " selected" : "") + ">" + h + "</option>";
    state.events = D.upcoming.map(function (u) { return { date: u.date, venue: u.venue, start: u.start, rain: u.rain }; });
    state.sel = Math.max(0, state.events.findIndex(function (e) { return e.date === "2026-12-12"; }));
    state.rows = demoRows(); state.model = E.makeModel(state.rows, D.capacity);
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-v],[data-go],[data-copy]"); if (!t) return;
      if (t.dataset.v) go(t.dataset.v);
      if (t.dataset.go) { e.preventDefault(); go(t.dataset.go); }
      if (t.dataset.copy) copy($(t.dataset.copy).textContent);
    });
    $("f-add").onclick = function () {
      var ev = { date: $("f-date").value, venue: $("f-venue").value, start: $("f-venue").value ? +$("f-start").value : null, rain: +$("f-rain").value };
      if (!ev.date) return;
      state.events.push(ev); state.sel = state.events.length - 1; state.month = ev.date.slice(0, 7); renderAll(); go("card");
    };
    $("f-reset").onclick = function () { state.month = "2026-12"; init2(); };
    var dz = $("drop");
    dz.addEventListener("dragover", function (e) { e.preventDefault(); dz.classList.add("over"); });
    dz.addEventListener("dragleave", function () { dz.classList.remove("over"); });
    dz.addEventListener("drop", function (e) { e.preventDefault(); dz.classList.remove("over"); loaded = { hourly: null, perCar: null, cong: null, names: [] }; handleFiles(e.dataTransfer.files); });
    $("file").onchange = function () { loaded = { hourly: null, perCar: null, cong: null, names: [] }; handleFiles(this.files); };

    var q = new URLSearchParams(location.search).get("card");
    if (q) {
      var p = q.split("|");
      state.events.push({ date: p[0], venue: p[1] || "", start: p[2] === "" || p[2] == null || p[2] === "null" ? null : +p[2], rain: +p[3] || 0 });
      state.sel = state.events.length - 1;
      document.body.classList.add("solo");
      go("card");
      document.querySelector("#v-card .grid2").style.gridTemplateColumns = "1fr";
      document.querySelector("#v-card h2").style.display = "none";
      document.querySelector("#v-card .lead").style.display = "none";
      document.querySelector("#v-card .panel").style.display = "none";
    }
    renderAll();
    renderReal();
    if (RC) {
      var tab = { head: RC.head, rows: RC.rows.map(function (r) { var o = {}; RC.head.forEach(function (k, j) { o[k] = r[j]; }); return o; }) };
      renderHeat(tab);
      $("heat").insertAdjacentHTML("afterbegin", "<p><span class='tag real'>실제 기록</span> 공공데이터포털에서 받은 주차장 혼잡도 정보(15164156) 원본 CSV를 미리 넣어 두었습니다. 새 파일을 넣으면 바뀝니다. 등록시간은 분·초 자리에 월·일이 들어 있어 시(時)만 씁니다.</p>");
    }
  }
  function init2() {
    state.events = D.upcoming.map(function (u) { return { date: u.date, venue: u.venue, start: u.start, rain: u.rain }; });
    state.sel = Math.max(0, state.events.findIndex(function (e) { return e.date === "2026-12-12"; }));
    renderAll();
  }
  init();
  // 자동 점검용(화면 동작과 무관)
  window.OlparkTest = { parse: function (name, text) { var s = text.trim(); var tab = s[0] === "<" ? parseXML(text) : (s[0] === "{" || s[0] === "[") ? parseJSON(text) : parseCSV(text); classify(name, tab); return tab; },
    guessAll: function (head) { var m = {}; Object.keys(ROLE).forEach(function (k) { m[k] = guess(head, ROLE[k].re); }); return m; },
    apply: function (map) { applyReal(map); return state; }, reset: function () { loaded = { hourly: null, perCar: null, cong: null, names: [] }; }, decode: decode };
})();
