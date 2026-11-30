/* 올팍 도착카드 계산 엔진
 * 입력: 일자·시간대별 입차/출차 대수(+공연장, 공연 시작 시각, 비) — 한국체육산업개발 '연계 데이터(15164822)' 형태
 * 출력: 공연일의 시간대별 예상 주차 대수, 혼잡·만차 예상 시각, 권장 도착 시각, 출차 몰림 시각
 * 규칙은 단순한 '비슷한 과거 날 묶어 보기'다. 설명할 수 있어야 기관이 믿고 쓴다. */
(function (root) {
  "use strict";
  var BUSY = 0.8, FULL = 0.95;

  function venueClass(v) {
    if (!v) return "none";
    var s = String(v).toUpperCase();
    if (s.indexOf("DOME") >= 0 || s.indexOf("돔") >= 0 || s.indexOf("체조") >= 0) return "big";
    return "mid";
  }
  // 공휴일은 주말과 같이 본다(2025~2026, 대체공휴일 포함)
  var HOLI = ["2025-01-01","2025-01-28","2025-01-29","2025-01-30","2025-03-03","2025-05-05","2025-05-06","2025-06-06",
    "2025-08-15","2025-10-03","2025-10-06","2025-10-07","2025-10-08","2025-10-09","2025-12-25",
    "2026-01-01","2026-02-16","2026-02-17","2026-02-18","2026-03-02","2026-05-05","2026-05-25","2026-06-03","2026-08-17",
    "2026-09-24","2026-09-25","2026-09-26","2026-10-05","2026-10-09","2026-12-25"];
  function isWeekend(dateStr) {
    if (HOLI.indexOf(dateStr) >= 0) return true;
    var d = new Date(dateStr + "T12:00:00");
    var w = d.getDay();
    return w === 0 || w === 6;
  }

  // rows: [{date, hour, in, out, venue, start, rain}]
  function buildDays(rows) {
    var days = {};
    rows.forEach(function (r) {
      var d = days[r.date];
      if (!d) {
        d = days[r.date] = { date: r.date, inc: new Array(24).fill(0), out: new Array(24).fill(0),
          venue: "", start: null, rain: 0, weekend: isWeekend(r.date) };
      }
      var h = r.hour | 0;
      if (h < 0 || h > 23) return;
      d.inc[h] += +r.in || 0;
      d.out[h] += +r.out || 0;
      if (r.venue && !d.venue) d.venue = String(r.venue);
      if (r.start !== "" && r.start != null && d.start == null && !isNaN(+r.start)) d.start = +r.start;
      if (+r.rain > 0) d.rain = 1;
    });
    Object.keys(days).forEach(function (k) {
      var d = days[k], occ = [], c = 0, mn = 0;
      for (var h = 0; h < 24; h++) { c += d.inc[h] - d.out[h]; occ.push(c); if (c < mn) mn = c; }
      // 밤새 남아 있는 차량(장기 주차)은 기록이 없으므로 하루 최저점을 0으로 맞춘다
      d.occ = occ.map(function (x) { return x - mn; });
      d.cls = venueClass(d.venue);
      d.peak = Math.max.apply(null, d.occ);
    });
    return days;
  }

  function percentile(arr, p) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return a[lo] + (a[hi] - a[lo]) * (i - lo);
  }

  function makeModel(rows, capacity) {
    var days = buildDays(rows);
    var list = Object.keys(days).sort().map(function (k) { return days[k]; });
    var cap = +capacity;
    if (!cap) {
      // 용량을 모르면 과거 최대 주차 대수를 '가득 참'으로 본다(만차일에는 더 들어갈 수 없으므로)
      cap = Math.max.apply(null, list.map(function (d) { return d.peak; })) || 1;
    }
    return { days: list, capacity: cap };
  }

  function similarDays(model, q, beforeDate) {
    var cls = venueClass(q.venue), wk = isWeekend(q.date);
    var pool = model.days.filter(function (d) {
      if (beforeDate && d.date >= beforeDate) return false;
      return d.cls === cls && d.weekend === wk;
    });
    var used = "같은 공연장 규모·같은 요일 종류";
    if (cls !== "none" && q.start != null) {
      var near = pool.filter(function (d) { return d.start != null && Math.abs(d.start - q.start) <= 1; });
      if (near.length >= 4) { pool = near; used += "·비슷한 시작 시각(±1시간)"; }
    }
    if (q.rain != null) {
      var sameRain = pool.filter(function (d) { return d.rain === (q.rain ? 1 : 0); });
      if (sameRain.length >= 3) { pool = sameRain; used += q.rain ? "·비 온 날" : "·비 안 온 날"; }
    }
    if (pool.length < 3) {
      pool = model.days.filter(function (d) { return d.cls === cls && (!beforeDate || d.date < beforeDate); });
      used = "같은 공연장 규모(표본이 적어 요일 구분 없이)";
    }
    return { days: pool, rule: used };
  }

  function levelOf(ratio) { return ratio >= FULL ? "full" : ratio >= BUSY ? "busy" : "ok"; }

  function predict(model, q, beforeDate) {
    var sim = similarDays(model, q, beforeDate);
    var curve = [], mean = [], outc = [];
    // 공연일은 '공연 시작 몇 시간 전'으로 맞춰 겹친다(17시 공연과 18시 공연을 같은 줄에 세운다)
    var align = venueClass(q.venue) !== "none" && q.start != null;
    function at(d, arr, h) {
      var k = h;
      if (align && d.start != null) k = h - q.start + d.start;
      k = Math.max(0, Math.min(23, k));
      return arr[k];
    }
    for (var h = 0; h < 24; h++) {
      var v = sim.days.map(function (d) { return at(d, d.occ, h); });
      curve.push(percentile(v, 0.75)); // 넉넉하게: 비슷한 날 4번 중 3번은 이보다 덜 붐볐다
      mean.push(v.reduce(function (a, b) { return a + b; }, 0) / (v.length || 1));
      outc.push(sim.days.reduce(function (a, d) { return a + at(d, d.out, h); }, 0) / (sim.days.length || 1));
    }
    var cap = model.capacity, levels = curve.map(function (c) { return levelOf(c / cap); });
    var busyHour = null, fullHour = null;
    for (h = 6; h < 24; h++) {
      if (busyHour == null && levels[h] !== "ok") busyHour = h;
      if (fullHour == null && levels[h] === "full") fullHour = h;
    }
    var exitHour = null, best = -1;
    var from = q.start != null ? q.start : 12;
    for (h = from; h < 24; h++) if (outc[h] > best) { best = outc[h]; exitHour = h; }
    // 권장 도착: 만차가 예상되는 시간대가 시작되기 전. 만차가 없으면 혼잡 시작 전, 그것도 없으면 제한 없음
    var arriveBy = fullHour != null ? fullHour : busyHour;
    var risk = "low";
    if (fullHour != null) risk = (q.start != null && q.start - fullHour >= 2) ? "high" : "mid";
    else if (busyHour != null) risk = "mid";
    return { curve: curve, mean: mean, out: outc, levels: levels, busyHour: busyHour, fullHour: fullHour,
      arriveBy: arriveBy, exitHour: exitHour, n: sim.days.length, rule: sim.rule, risk: risk, capacity: cap };
  }

  // 시간 순서로 나눠 검증: 앞 기간으로 뒤 기간 공연일의 만차 시각을 맞혀 본다
  function backtest(model) {
    var ev = model.days.filter(function (d) { return d.cls !== "none"; });
    if (ev.length < 10) return null;
    var cut = ev[Math.floor(ev.length * 0.6)].date;
    var test = ev.filter(function (d) { return d.date >= cut; });
    var hit = 0, total = 0, fullHit = 0, fullTotal = 0;
    test.forEach(function (d) {
      var p = predict(model, { date: d.date, venue: d.venue, start: d.start, rain: d.rain }, cut);
      var actual = null;
      for (var h = 6; h < 24; h++) if (d.occ[h] / model.capacity >= FULL) { actual = h; break; }
      total++;
      var ok = (p.fullHour == null && actual == null) ||
        (p.fullHour != null && actual != null && Math.abs(p.fullHour - actual) <= 1);
      if (ok) hit++;
      if (actual != null) { fullTotal++; if (p.fullHour != null && Math.abs(p.fullHour - actual) <= 1) fullHit++; }
    });
    return { cut: cut, total: total, hit: hit, fullTotal: fullTotal, fullHit: fullHit };
  }

  var api = { buildDays: buildDays, makeModel: makeModel, predict: predict, backtest: backtest,
    venueClass: venueClass, isWeekend: isWeekend, BUSY: BUSY, FULL: FULL };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Engine = api;
})(this);
