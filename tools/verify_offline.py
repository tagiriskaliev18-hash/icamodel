"""Optional smoke test with Playwright for the final file, no server or network."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

parser = ArgumentParser()
parser.add_argument("html", type=Path)
parser.add_argument("--browser", type=str)
parser.add_argument("--proofs", type=Path)
parser.add_argument("--software", action="store_true")
args = parser.parse_args()
assert args.html.is_file()
problems = []
if args.proofs:
    args.proofs.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    flags = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader",
             "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] if args.software else []
    browser = pw.chromium.launch(executable_path=args.browser,
                                 headless=True, args=flags)
    context = browser.new_context(viewport={"width": 910, "height": 566},
                                  reduced_motion="reduce", has_touch=True,
                                  offline=True, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(150000)
    page.on("pageerror", lambda exc: problems.append(str(exc)))
    page.on("request", lambda req: problems.append("Unexpected URL: " + req.url)
            if req.url.startswith(("https:", "http:")) else None)
    page.on("console", lambda msg: problems.append(msg.text[:300]) if msg.type == "error" else None)
    page.goto(args.html.resolve().as_uri() + "?quality=low", wait_until="domcontentloaded")
    page.wait_for_function("window.__ready && __app.stats().assetsReady || !document.querySelector('#fallback').hidden")
    assert not problems, problems
    assert page.evaluate('window.__ready===true')
    page.wait_for_load_state('networkidle')

    def frame(label):
        page.evaluate("()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))")
        state = page.evaluate("__app.stats()")
        assert state["triangles"] > 5000 and state["calls"] > 10, state
        assert not problems, problems
        assert not page.evaluate("""[...document.querySelectorAll("button,select")].some(el=>
             el.offsetWidth>0 && (el.getBoundingClientRect().left<-.1 ||
             el.getBoundingClientRect().right>innerWidth+1))"""), label
        if args.proofs:
            page.screenshot(path=args.proofs/(label + ".png"))
        print("PASS", label, state["view"], state["mode"], state["time"],
              state["season"], state["quality"], flush=True)
        return state

    initial = frame("summer")
    assert initial["view"] == "facade" and initial["season"]=="summer"
    page.locator("#views").select_option("portico")
    assert frame("portico")["view"] == "portico"
    page.locator("#btn-season").click()
    page.locator("[data-time=golden]").click()
    dusk = frame("dusk")
    assert dusk["time"] == "golden" and dusk["season"] == "winter"
    page.locator("[data-time=night]").click()
    assert frame("night")["time"] == "night"
    page.keyboard.press("h")
    assert not page.locator("nav").is_visible()
    page.keyboard.press("h")
    assert page.locator("nav").is_visible()
    page.locator("[data-time=day]").click()
    page.locator("#views").select_option("rotunda")
    assert frame("bay")["view"] == "rotunda"
    page.locator("#btn-quality").click()
    page.wait_for_function("__app.stats().postprocessing || __app.stats().quality==='med'")
    high = frame("quality")
    assert high["postprocessing"] and high["quality"] == 'high', high
    page.locator("#btn-quality").click()
    assert page.evaluate("__app.stats().quality==='med'")
    page.locator("#btn-quality").click()
    assert page.evaluate("__app.stats().quality==='low'")
    for view in ["aerial", "district", "garden", "hall", "lift", "meeting", "exhibit", "lobby"]:
        page.locator("#views").select_option(view)
        s = frame(view)
        assert s["view"] == view and s["indoor"] == (view not in {"aerial","garden","district"}), s
    page.locator("[data-mode=human]").click()
    assert frame("walk")["mode"] == "human"
    page.locator("#views").select_option("facade")
    page.locator("#btn-tour").click()
    assert page.evaluate("__app.stats().tour")
    page.locator("#btn-tour").click()
    assert not page.evaluate("__app.stats().tour")
    page.locator("#views").select_option("facade")
    with TemporaryDirectory() as tmpdir:
        with page.expect_download() as dl:
            page.keyboard.press("p")
        png = Path(tmpdir) / "shot.png"
        dl.value.save_as(png)
        assert png.stat().st_size > 40000 and png.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    page.set_viewport_size({"width": 390, "height": 844})
    mobile = frame("mobile")
    assert mobile["view"] == "facade"
    assert page.locator("#mobile-pad").is_visible()
    page.locator("#btn-model").click()
    assert page.locator("#model-info").is_visible()
    page.keyboard.press("Escape")
    assert not page.locator("#model-info").is_visible()
    assert not problems, problems
    print("PASS offline network isolation, controls, one-click PNG and mobile layout")
    context.close()
    browser.close()
