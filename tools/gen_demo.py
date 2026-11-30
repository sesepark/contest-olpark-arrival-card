"""시연용 가상 데이터 생성기.
실제 공공데이터가 아니다. 한국체육산업개발 '연계 데이터(15164822)'의 형태(일자·시간대별 입차·출차 + 공연 + 날씨)를
흉내 낸 가상 값이며, 사이트와 기획서에 '시연값'으로 표시한다.
보정(2026-12-01): 주말 공원 방문 차량 규모(WK_PEAK)·머무는 시간(STAY)을 실제 주차장 혼잡도 정보(15164156) CSV의
'주말·공휴일 만차 날 첫 만차 시각 가운데 값 13시대'에 맞췄다(시연 데이터의 주말 첫 만차 가운데 값도 13시대)."""
import json, random, datetime as dt
random.seed(20261201)
CAP = 2000  # 시연용 가정 용량(실제 면수 아님)
import os
WK_PEAK = float(os.environ.get("WK_PEAK", "2700"))
STAY = [int(x) for x in os.environ.get("STAY", "4,5,6").split(",")]
RAINF = float(os.environ.get("RAINF", "0.95"))
VEN = {"KSPO DOME": 2150, "올림픽홀": 620, "핸드볼경기장": 820}

def schedule(year):
    ev = {}
    d = dt.date(year, 1, 1)
    while d.year == year:
        wk = d.weekday()
        r = random.random()
        if wk >= 5:
            if r < 0.42: ev[d] = ("KSPO DOME", random.choice([17, 18, 18, 19]))
            elif r < 0.70: ev[d] = (random.choice(["올림픽홀", "핸드볼경기장"]), random.choice([15, 17, 18]))
        elif wk == 4:
            if r < 0.30: ev[d] = ("KSPO DOME", random.choice([19, 20]))
            elif r < 0.55: ev[d] = (random.choice(["올림픽홀", "핸드볼경기장"]), random.choice([19, 20]))
        else:
            if r < 0.07: ev[d] = ("KSPO DOME", 20)
            elif r < 0.30: ev[d] = (random.choice(["올림픽홀", "핸드볼경기장"]), random.choice([19, 20]))
        d += dt.timedelta(days=1)
    return ev

def season(m):
    return {1:.55,2:.6,3:.8,4:1.05,5:1.15,6:1.0,7:.85,8:.8,9:1.0,10:1.15,11:.9,12:.7}[m]

def simulate(year):
    ev = schedule(year)
    rows = []
    d = dt.date(year, 1, 1)
    while d.year == year:
        wk = d.weekday() >= 5
        rain = 1 if random.random() < 0.17 else 0
        e = ev.get(d)
        park_peak = (WK_PEAK if wk else 480) * season(d.month) * (RAINF if rain else 1.0) * random.uniform(.85, 1.15)
        occ = 0.0
        stay = []  # (depart_hour, cars)
        for h in range(24):
            # 공원 방문 차량 도착(낮 시간)
            base = 0.0
            if 7 <= h <= 17:
                base = park_peak * {7:.05,8:.09,9:.13,10:.16,11:.15,12:.12,13:.11,14:.09,15:.06,16:.03,17:.01}[h]
            want = base * random.uniform(.85, 1.15)
            ev_in = 0.0
            if e:
                ven, st = e
                size = VEN[ven] * (1.12 if rain else 1.0) * random.uniform(.85, 1.15)
                share = {st-5:.07, st-4:.16, st-3:.27, st-2:.28, st-1:.17, st:.05}.get(h, 0)
                ev_in = size * share
            out = 0.0
            keep = []
            for (dh, c) in stay:
                if dh == h: out += c
                else: keep.append((dh, c))
            stay = keep
            occ -= out
            room = CAP - occ
            pin = min(want, max(room, 0)); room -= pin
            ein = min(ev_in, max(room, 0))
            if pin > 0: stay.append((min(23, h + random.choice(STAY)), pin))
            if ein > 0:  # 공연이 끝나면 2~4시간 뒤에 나누어 나간다
                for k, f in ((2, .25), (3, .55), (4, .20)): stay.append((min(23, e[1] + k), ein * f))
            occ += pin + ein
            rows.append([d.isoformat(), h, round(pin + ein), round(out),
                         e[0] if e else "", e[1] if e else "", rain])
        d += dt.timedelta(days=1)
    return rows

rows = simulate(2025)
# 12월 2026 시연 일정(가상)
random.seed(7)
up = []
for day, ven, st in [(5,"KSPO DOME",18),(6,"KSPO DOME",17),(11,"올림픽홀",20),(12,"KSPO DOME",18),(13,"핸드볼경기장",17),
                     (18,"올림픽홀",19),(19,"KSPO DOME",18),(20,"KSPO DOME",17),(24,"핸드볼경기장",19),(25,"KSPO DOME",17),
                     (26,"올림픽홀",15),(27,"올림픽홀",17),(31,"KSPO DOME",20),(3,"올림픽홀",20),(9,"핸드볼경기장",20)]:
    up.append({"date": f"2026-12-{day:02d}", "venue": ven, "start": st, "title": f"예시 공연", "rain": 1 if day in (19,) else 0})
up.sort(key=lambda x: x["date"])
for i, u in enumerate(up): u["title"] = f"예시 공연 {chr(65+i)}"
out = {
  "kind": "demo",
  "note": "시연용 가상 데이터. 한국체육산업개발 연계 데이터(15164822)의 형태를 흉내 낸 값이며 실제 값이 아니다.",
  "capacity": CAP,
  "columns": ["date","hour","in","out","venue","start","rain"],
  "rows": rows,
  "upcoming": up,
}
open(__import__("os").path.join(__import__("os").path.dirname(__file__), "..", "data", "demo.js") if "tools" in __file__ else "work/publish/olpark-arrival-card/data/demo.js","w").write("/* 시연용 가상 데이터(실제 값 아님) */\nwindow.DEMO=" + json.dumps(out, ensure_ascii=False, separators=(",",":")) + ";\n")
print(len(rows), "rows")
