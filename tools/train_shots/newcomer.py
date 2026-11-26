"""처음 온 사람 흉내 (360x780 터치) — 표지부터 첫 노선 끝까지. 규칙을 모르고 화면에 보이는 안내만 따른다.
  - 글 줄 수: 화면마다 보이는 글자 줄(줄 상자) 수
  - 첫 행동: 표지가 뜬 뒤 첫 '꾹'(눈 감김)까지 초 (읽는 시간: 글 한 줄 0.6초 + 판단 0.8초)
  - 멈칫: 1.2초 넘게 누르는데 안 잠(안내가 그 까닭을 안 알려 줌). 화면이 '떼' 를 말하면 읽고 뗀다(멈칫 아님)
  사용: 빌드한 화면(SITE, 기본 /site)을 playwright 이미지 안에서 — TAG=after OUT=/shots python3 newcomer.py
  운영 서버 · LLM 은 부르지 않는다(/api 가로채기, 운영자 가짜 세션으로 점검 중 문지기를 지난다). 2026-11-25 처음 씀
"""
import asyncio, functools, http.server, json, os, socketserver, threading, time
from playwright.async_api import async_playwright

OUT = os.environ.get("OUT", "/shots"); SITE = os.environ.get("SITE", "/site"); CODE = os.environ.get("CODE", "20261125"); TAG = os.environ.get("TAG", "before")
os.makedirs(OUT, exist_ok=True)
OPER = "00000000-0000-0000-0000-000000000000"
SESSION = json.dumps({"accessToken": "x", "refreshToken": "y", "expiresAt": 4102444800000, "user": {"id": OPER}})
BASE = {"judge.soundTip.off": "1", "mg.session": SESSION, "hub.owner": OPER}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


threading.Thread(target=lambda: socketserver.ThreadingTCPServer(("127.0.0.1", 8794), functools.partial(Quiet, directory=SITE)).serve_forever(), daemon=True).start()


async def api(route):
    p = "/" + route.request.url.split("://", 1)[1].split("/", 1)[1].split("?")[0]
    if p == "/api/maintenance":
        return await route.fulfill(status=200, json={"scopes": [], "message": "", "until": None})
    if p.startswith("/api/me/games/"):
        return await route.fulfill(status=200, json={"data": {}, "updatedAt": None})
    if p.startswith("/api/media/"):
        return await route.fulfill(status=404, body="")
    return await route.fulfill(status=200, json={"ok": True})


LINES = """() => {
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight }
  const tops = new Set(); const words = []
  const w = document.createTreeWalker(document.querySelector('.tr') || document.body, NodeFilter.SHOW_TEXT)
  let n
  while ((n = w.nextNode())) {
    const t = n.textContent.trim(); if (!t) continue
    const el = n.parentElement; if (!el || el.closest('style,svg') || !shown(el)) continue
    let op = 1, e = el; while (e) { op *= Number(getComputedStyle(e).opacity); e = e.parentElement } if (op < 0.3) continue
    const rg = document.createRange(); rg.selectNodeContents(n)
    for (const r of rg.getClientRects()) if (r.width > 1) tops.add(Math.round(r.top / 8))
    words.push(t)
  }
  return { lines: tops.size, text: words.join(' / ') }
}"""

STATE = """() => {
  const q = (s) => document.querySelector(s)
  const lid = q('.tr-lid.t'); const world = q('.tr-world')
  const m = world ? /rotate\\(([-\\d.]+)deg\\)/.exec(world.style.transform || '') : null
  const txt = (s) => (q(s) ? q(s).textContent.trim() : '')
  return {
    closed: lid ? parseFloat(lid.style.height || '0') > 20 : false,
    tilt: m ? Number(m[1]) : 0,
    exit: !!q('.tr-btn.exit'), seat: !!q('[data-onb="seat"]'), finger: !!q('.onb-finger, .tr-holdcue'),
    coach: txt('[data-onb-coach]'), hint: txt('.tr-hint'), press: txt('.tr-press') + ' ' + txt('.tr-cue'),
    out: txt('.tr-bot .tr-line'), end: !!q('.tr-hero'), nb: !!q('.tr-nb'),
    dest: txt('.tr-dest'), ann: txt('.tr-ann'),
  }
}"""

log = []


def say(t0, msg):
    line = f"{time.monotonic() - t0:6.1f}s  {msg}"
    log.append(line)
    print(line, flush=True)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
        await ctx.route("**/api/**", api)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: print("  [pageerror]", str(e)[:200], flush=True))
        await page.add_init_script("(() => { if (sessionStorage.getItem('shot.init')) return; sessionStorage.setItem('shot.init', '1'); const s = %s; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) })()" % json.dumps(BASE))
        cdp = await ctx.new_cdp_session(page)
        await page.goto(f"http://127.0.0.1:8794/#/train/{CODE}")
        await page.locator(".tr-btn").first.wait_for(timeout=8000)
        await page.wait_for_timeout(900)
        t0 = time.monotonic()
        n = [0]

        async def shot(tag):
            n[0] += 1
            L = await page.evaluate(LINES)
            await page.screenshot(path=os.path.join(OUT, f"{TAG}_{n[0]:02d}_{tag}.png"))
            say(t0, f"[찍음 {tag}] 글 {L['lines']}줄: {L['text'][:120]}")
            return L

        async def tap(sel):
            try:
                bb = await page.locator(sel).first.bounding_box(timeout=600)
            except Exception:
                return False
            x, y = bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
            await page.wait_for_timeout(70)
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

        down = [False]

        async def hold(on):
            if on == down[0]:
                return
            if on:
                try:
                    bb = await page.locator(".tr-scene").bounding_box(timeout=400)
                except Exception:
                    return
                if not bb:
                    return
                await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": bb["x"] + bb["width"] * 0.5, "y": bb["y"] + bb["height"] * 0.55}]})
            else:
                await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            down[0] = on

        L = await shot("cover")
        await page.wait_for_timeout(int(800 + 600 * L["lines"]))
        await tap(".tr-main .tr-btn")
        say(t0, "표지 단추 누름")
        await page.wait_for_timeout(500)
        if await page.locator(".tr-ticket").count():
            L = await shot("intro")
            await page.wait_for_timeout(int(800 + 600 * min(L["lines"], 6)))
            await tap(".tr-main .tr-btn")
            say(t0, "노선 표 단추 누름")
        await page.wait_for_timeout(400)
        first = None
        know_tilt = False
        stuck_since = None
        stuck = []
        seen_shot = set()
        bumps = 0
        prev_nb = False
        t_hold = None
        told_hold = False
        ride_start = time.monotonic()
        while time.monotonic() - ride_start < 80:
            s = await page.evaluate(STATE)
            now = time.monotonic() - t0
            if s["end"]:
                await hold(False)
                break
            for key, ok in (("first_ride", True), ("seat", s["seat"]), ("tilt", s["closed"] and s["tilt"] > 6), ("bump", s["nb"]), ("exit", s["exit"]), ("out", bool(s["out"]))):
                if ok and key not in seen_shot:
                    seen_shot.add(key)
                    await shot(key)
            if s["nb"] and not prev_nb:
                bumps += 1
                say(t0, "꾸벅!")
            prev_nb = s["nb"]
            if ("기울" in s["hint"] or "기울" in s["press"] or "떼" in s["press"]) and not know_tilt:
                know_tilt = True
                say(t0, f"짚기 읽음: {s['hint'] or s['press']}")
            if "꾹" in (s["coach"] + s["press"]):
                told_hold = True
            if s["exit"] and (s["coach"] or (s["dest"] and s["dest"][:2] in s["ann"])):
                await hold(False)
                await page.wait_for_timeout(600)
                await tap(".tr-btn.exit")
                say(t0, "내릴게요 누름")
                stuck_since = None   # 손을 뗐다 — 멈칫 재기를 새로 (11/25: 비우지 않아 자리 누른 뒤 첫 꾹이 바로 '멈칫'으로 잘못 세졌다)
                continue
            if s["seat"]:
                await hold(False)
                await page.wait_for_timeout(700)
                await tap('[data-onb="seat"]')
                say(t0, "자리 누름")
                await page.wait_for_timeout(400)
                stuck_since = None
                continue
            want = told_hold
            if know_tilt and s["closed"] and s["tilt"] > 6.5:
                want = False
            pressed = False
            if want and not down[0] and (t_hold is None or now - t_hold > 0.5):
                await hold(True)
                t_hold = now
                pressed = True   # 이번 회차의 s 는 누르기 전 모습 — 멈칫으로 세지 않는다
                say(t0, "꾹")
            elif not want and down[0]:
                await hold(False)
                t_hold = now
                say(t0, "뗌")
            if s["closed"] and first is None:
                first = now
                say(t0, f"== 첫 행동(눈 감김) {first:.1f}초 ==")
            if down[0] and "떼" in s["press"]:
                await hold(False)
                t_hold = now
                say(t0, f"안내 보고 뗌: {s['press'].strip()}")
                await page.wait_for_timeout(80)
                continue
            blocked = down[0] and not pressed and not s["closed"] and not s["exit"] and not s["seat"]
            if blocked:
                if stuck_since is None:
                    stuck_since = now
                elif now - stuck_since > 1.2:
                    vis = (s["press"].strip() or s["hint"] or s["coach"] or "(안내 없음)")
                    stuck.append([round(stuck_since, 1), round(now, 1), vis])
                    say(t0, f"멈칫: 누르는데 안 잠 · 보이는 안내 '{vis}'")
                    if "stuck" not in seen_shot:
                        seen_shot.add("stuck")
                        await shot("stuck")
                    await hold(False)
                    t_hold = now
                    stuck_since = None
            else:
                stuck_since = None
            await page.wait_for_timeout(80)
        await page.wait_for_timeout(700)
        await shot("result")
        say(t0, f"요약: 첫 행동 {None if first is None else round(first, 1)}초 · 꾸벅 {bumps} · 멈칫 {len(stuck)} {stuck}")
        with open(os.path.join(OUT, f"{TAG}_log.txt"), "w", encoding="utf-8") as fp:
            fp.write("\n".join(log))
        await b.close()

asyncio.run(main())
