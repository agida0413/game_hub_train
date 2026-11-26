"""「내릴게요」 v3 「꾸벅」 화면 캡처 - 빌드한 화면(SITE, 기본 /site)을 이 컨테이너 안에서 띄우고 가짜 API 로 장면마다 찍고 계측한다.
  실제 LLM - 운영 서버는 부르지 않는다. 운영자 가짜 로그인(mg.session)으로 점검 중 문지기를 지난다.
  python shots.py <크기들 예: 360x780,1440x900,780x360>
  장면(360 폭은 하루 셋 끝까지): 표지 - 노선 표 - 서서 - 서서 졸기 - 자리 안내 - 앉음 - 얕은 잠 - 깊은 잠 - 꾸벅 - 자다 정차 빛 - 내릴게요 안내 - 결과
    - 퇴근길(통과 빛 - 방송 흐림 - 일부러 지나침) - 막차(문 닫히기 직전 아슬아슬) - 하루 결과 카드
  계측: 가로 넘침 - 14px 보다 작은 글자 - 44px 보다 작은 단추
"""
import asyncio
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading

from playwright.async_api import async_playwright

SIZES = [tuple(int(v) for v in s.split("x")) for s in sys.argv[1].split(",")]
OUT = os.environ.get("OUT", "/shots")
SITE = os.environ.get("SITE", "/site")
CODE = os.environ.get("CODE", "20261125")
os.makedirs(OUT, exist_ok=True)
OPER = "00000000-0000-0000-0000-000000000000"
SESSION = json.dumps({"accessToken": "x", "refreshToken": "y", "expiresAt": 4102444800000, "user": {"id": OPER}})
BASE = {"judge.soundTip.off": "1", "mg.session": SESSION, "hub.owner": OPER}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


threading.Thread(target=lambda: socketserver.ThreadingTCPServer(("127.0.0.1", 8793), functools.partial(Quiet, directory=SITE)).serve_forever(), daemon=True).start()


async def api(route):
    p = "/" + route.request.url.split("://", 1)[1].split("/", 1)[1].split("?")[0]
    if p == "/api/maintenance":
        return await route.fulfill(status=200, json={"scopes": [], "message": "", "until": None})
    if p.startswith("/api/me/games/"):
        return await route.fulfill(status=200, json={"data": {}, "updatedAt": None})
    if p.startswith("/api/media/"):
        return await route.fulfill(status=404, body="")
    return await route.fulfill(status=200, json={"ok": True})


AUDIT = """() => {
  const W = innerWidth
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.2 }
  let tiny = [], taps = []
  for (const el of document.querySelectorAll('.tr *')) {
    if (!shown(el) || el.closest('svg')) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (own && parseFloat(getComputedStyle(el).fontSize) < 14) tiny.push((el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 10))
    if (el.matches('button') && !el.disabled) { const r = el.getBoundingClientRect(); if (r.width < 44 || r.height < 44) taps.push(el.className + ':' + Math.round(r.width) + 'x' + Math.round(r.height)) }
  }
  const sc = document.querySelector('.tr-scene')
  const r = sc && sc.getBoundingClientRect()
  return { overflowX: document.documentElement.scrollWidth - W, tiny: tiny.slice(0, 6), taps: taps.slice(0, 6), scene: r ? [Math.round(r.width), Math.round(r.height)] : null }
}"""

STATE = """() => {
  const q = (s) => document.querySelector(s)
  const lid = q('.tr-lid.t')
  const world = q('.tr-world')
  const m = world ? /rotate\\(([-\\d.]+)deg\\)/.exec(world.style.transform || '') : null
  const dw = q('.tr-dwell i')
  const dm = dw ? /scaleX\\(([\\d.]+)\\)/.exec(dw.style.transform || '') : null
  return {
    closed: lid ? parseFloat(lid.style.height || '0') > 20 : false,
    tilt: m ? Number(m[1]) : 0,
    glow: q('.tr-glow.l') ? Number(q('.tr-glow.l').style.opacity || 0) : 0,
    streak: !!q('.tr-streak'),
    exit: !!q('.tr-btn.exit'),
    seat: !!q('[data-onb="seat"]'),
    seated: !q('.tr-faces') && !!q('.tr-world'),
    ann: q('.tr-ann') ? q('.tr-ann').textContent : '',
    dest: q('.tr-dest') ? q('.tr-dest').textContent : '',
    nb: !!q('.tr-nb'),
    dream: !!q('.tr-dream'),
    hint: q('.tr-hint') ? q('.tr-hint').textContent : '',
    coach: q('[data-onb-coach]') ? q('[data-onb-coach]').textContent : '',
    out: q('.tr-bot .tr-line') ? q('.tr-bot .tr-line').textContent : '',
    end: !!q('.tr-hero'),
    final: !!q('.tr-card-res'),
    dwell: dm ? Number(dm[1]) : 1,
  }
}"""


async def audit(page, tag, size):
    a = await page.evaluate(AUDIT)
    flag = "" if (a["overflowX"] <= 0 and not a["tiny"] and not a["taps"]) else "  <-- 확인"
    print(f"[{size[0]}x{size[1]}] {tag}: 넘침 {a['overflowX']} 작은글자 {a['tiny']} 작은단추 {a['taps']} 장면 {a['scene']}{flag}", flush=True)


async def shot(page, tag, size):
    await page.screenshot(path=os.path.join(OUT, f"{tag}_{size[0]}.png"))
    await audit(page, tag, size)


class Finger:
    """장면 위를 꾹 누르기 - 휴대폰은 터치, 넓은 화면은 마우스"""

    def __init__(self, page, cdp, mobile):
        self.page, self.cdp, self.mobile, self.down_now = page, cdp, mobile, False

    async def xy(self):
        b = await self.page.locator(".tr-scene").bounding_box(timeout=1500)
        return b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.35

    async def down(self):
        if self.down_now:
            return
        try:
            x, y = await self.xy()
        except Exception:
            return   # 노선이 막 끝나 장면이 사라졌다 (결과 화면으로 넘어가는 순간)
        if self.mobile:
            await self.cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        else:
            await self.page.mouse.move(x, y)
            await self.page.mouse.down()
        self.down_now = True

    async def up(self):
        if not self.down_now:
            return
        if self.mobile:
            await self.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        else:
            await self.page.mouse.up()
        self.down_now = False


async def click(page, sel, timeout=1200):
    try:
        await page.locator(sel).first.click(timeout=timeout)
    except Exception:
        pass   # 자리 틈 · 문이 그새 닫혔다 (사람도 놓친다)


async def ride(page, f, size, prefix, plan):
    """한 노선을 졸며 탄다. plan: { exit: 'coach' | 'miss' | 'close' | 'ok', shots: set(찍을 장면) }"""
    taken = set()
    t = 0
    released_at = -1
    pressed_at = -1
    while t < 90000:
        s = await page.evaluate(STATE)
        if s["end"]:
            await f.up()
            return
        dest_name = re.sub(r"[0-9]", "", s["dest"]).strip()
        doors_at_dest = bool(dest_name) and dest_name in s["ann"] and "다음 역은" not in s["ann"] and "통과" not in s["ann"]
        # 내릴 역 문이 열렸는데 자고 있으면 깬다 (찍기용 사람 흉내: 방송 띠 글자로 안다)
        if doors_at_dest and plan["exit"] in ("ok", "close") and f.down_now:
            await f.up()
            released_at = t
        # 꾸벅 · 덜컹으로 깼는데 손가락이 눌려 있으면 뗀다 (다시 눌러야 잔다)
        if f.down_now and not s["closed"] and t - pressed_at > 400:
            await f.up()
            released_at = t
        # 자리: 눈 뜨고 누른다
        if s["seat"]:
            await f.up()
            await page.wait_for_timeout(250)
            await click(page, '[data-onb="seat"]')
            await page.wait_for_timeout(150)
            continue
        # 내릴 역 판단: 방송 띠(문 열림)의 역 이름 = 깃발 칩의 역 이름
        at_dest = s["exit"] and doors_at_dest
        if s["exit"] and plan["exit"] == "coach" and s["coach"]:
            await f.up()
            await page.wait_for_timeout(400)
            if "exit_coach" in plan["shots"] and "exit_coach" not in taken:
                taken.add("exit_coach")
                await shot(page, f"{prefix}_exit_coach", size)
            await click(page, ".tr-btn.exit")
            continue
        if at_dest and plan["exit"] in ("ok", "close"):
            await f.up()
            if plan["exit"] == "close" and s["dwell"] > 0.62:
                await page.wait_for_timeout(60)
                t += 60
                continue
            if "exit_now" in plan["shots"] and "exit_now" not in taken:
                taken.add("exit_now")
                await shot(page, f"{prefix}_exit_now", size)
            await click(page, ".tr-btn.exit")
            continue
        if s["out"]:
            await f.up()
            if "out" in plan["shots"] and "out" not in taken:
                taken.add("out")
                await shot(page, f"{prefix}_out", size)
            await page.locator(".tr-hero").first.wait_for(timeout=5000)
            return
        # 장면 찍기 (자는 중에 문 빛 · 스치는 빛 · 흐린 방송 · 깊은 잠 · 꾸벅)
        for key, ok in (("door_asleep", s["closed"] and s["glow"] > 0.3), ("pass_asleep", s["closed"] and s["streak"]),
                        ("ann_blur", s["closed"] and "다음 역은" in s["ann"]), ("deep", s["closed"] and s["dream"]), ("bump", s["nb"])):
            if ok and key in plan["shots"] and key not in taken:
                taken.add(key)
                await shot(page, f"{prefix}_{key}", size)
        # 졸기: 고개가 많이 기울면 떼고 0.3초 뒤 다시 (꾸벅 장면을 찍을 노선은 한 번 버틴다)
        want_bump = "bump" in plan["shots"] and "bump" not in taken
        if f.down_now and s["tilt"] >= (99 if want_bump else 9.5):
            await f.up()
            released_at = t
        elif not f.down_now and t - released_at >= 300 and not s["exit"] and not (doors_at_dest and plan["exit"] in ("ok", "close")):
            await f.down()
            pressed_at = t
        await page.wait_for_timeout(60)
        t += 60
    await f.up()


async def run(browser, size):
    w, h = size
    mobile = w <= 480 or h <= 480
    ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile, locale="ko-KR")
    await ctx.route("**/api/**", api)
    page = await ctx.new_page()
    page.on("pageerror", lambda e: print("  [pageerror]", str(e)[:200], flush=True))
    page.on("console", lambda m: print("  [console]", m.text[:200], flush=True) if m.type == "error" else None)
    await page.add_init_script("(() => { if (sessionStorage.getItem('shot.init')) return; sessionStorage.setItem('shot.init', '1'); const s = %s; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) })()" % json.dumps(BASE))
    cdp = await ctx.new_cdp_session(page)
    f = Finger(page, cdp, mobile)
    await page.goto(f"http://127.0.0.1:8793/#/train/{CODE}")
    await page.wait_for_timeout(1800)
    full = w == 360
    land = h <= 480
    await shot(page, "01_cover", size)
    await page.get_by_role("button", name="타기").click()
    await page.wait_for_timeout(700)
    await shot(page, "02_intro", size)
    await page.get_by_role("button", name="출발").click()
    await page.wait_for_timeout(1000)
    await shot(page, "03_stand", size)
    if land:
        await f.down()
        await page.wait_for_timeout(1500)
        await shot(page, "04_doze_stand", size)
        await f.up()
        await ctx.close()
        return
    await f.down()
    await page.wait_for_timeout(1500)
    await shot(page, "04_doze_stand", size)
    await f.up()
    await page.locator('[data-onb="seat"]').wait_for(timeout=12000)
    await page.wait_for_timeout(350)
    await shot(page, "05_seat_coach", size)
    await click(page, '[data-onb="seat"]')
    await page.wait_for_timeout(800)
    await shot(page, "06_seated", size)
    await f.down()
    await page.wait_for_timeout(1000)
    await shot(page, "07_doze_light", size)
    await page.wait_for_timeout(2300)
    await shot(page, "08_doze_deep", size)
    await ride(page, f, size, "09_L1", {"exit": "coach", "shots": {"bump", "door_asleep", "exit_coach", "out"}})
    await page.wait_for_timeout(500)
    await shot(page, "10_L1_end", size)
    if not full:
        await ctx.close()
        return
    await page.get_by_role("button", name=re.compile("다음 노선")).click()
    await page.wait_for_timeout(700)
    await shot(page, "11_intro2", size)
    await page.get_by_role("button", name="출발").click()
    await page.wait_for_timeout(300)
    await ride(page, f, size, "12_L2", {"exit": "miss", "shots": {"pass_asleep", "ann_blur", "out"}})
    await page.wait_for_timeout(500)
    await shot(page, "13_L2_end_miss", size)
    await page.get_by_role("button", name=re.compile("다음 노선")).click()
    await page.wait_for_timeout(700)
    await shot(page, "14_intro3", size)
    await page.get_by_role("button", name="출발").click()
    await page.wait_for_timeout(300)
    await ride(page, f, size, "15_L3", {"exit": "close", "shots": {"door_asleep", "exit_now", "out"}})
    await page.wait_for_timeout(500)
    await shot(page, "16_L3_end", size)
    await page.get_by_role("button", name=re.compile("결과")).click()
    await page.wait_for_timeout(800)
    await shot(page, "17_final", size)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        for size in SIZES:
            await run(browser, size)
        await browser.close()


asyncio.run(main())
