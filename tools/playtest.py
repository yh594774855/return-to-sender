"""Boot, input, resize, screenshot, and startup-recovery checks."""

import base64
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

from webtest import ROOT, chromium, serve


SHOTS = ROOT / "shots"


def assert_clean(errors, warnings):
    if errors or warnings:
        details = "\n".join(errors + warnings)
        raise AssertionError(f"Browser emitted console errors or warnings:\n{details}")


def save_game_canvas(page, path):
    encoded = page.evaluate("document.getElementById('game').toDataURL('image/png').split(',')[1]")
    path.write_bytes(base64.b64decode(encoded))


def test_testing_build(browser):
    server, url = serve(ROOT / "dist-test")
    errors = []
    warnings = []
    page = browser.new_page(viewport={"width": 960, "height": 640})
    page.on("console", lambda message: (errors if message.type == "error" else warnings if message.type == "warning" else []).append(message.text))
    page.on("pageerror", lambda error: errors.append(str(error)))

    try:
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("window.__rts && document.getElementById('boot-status').hidden")
        for width, height in ((1280, 720), (960, 640), (1920, 1080), (800, 600)):
            page.set_viewport_size({"width": width, "height": height})
            page.wait_for_timeout(100)
            save_game_canvas(page, SHOTS / f"title-{width}x{height}.png")
        page.set_viewport_size({"width": 960, "height": 640})
        page.wait_for_timeout(100)
        save_game_canvas(page, SHOTS / "title.png")
        page.keyboard.press("h")
        page.wait_for_timeout(120)
        save_game_canvas(page, SHOTS / "how-to.png")
        page.keyboard.press("h")
        page.keyboard.press("Enter")
        page.wait_for_timeout(120)

        tutorial_step = page.evaluate("window.__rts.getState().tutorialStep")
        if tutorial_step != 0:
            raise AssertionError(f"Tutorial should begin at the throw prompt, got step {tutorial_step}")
        save_game_canvas(page, SHOTS / "tutorial-ink.png")
        page.keyboard.press("h")
        page.wait_for_function("window.__rts.getState().tutorialStep === 5")

        state = page.evaluate("window.__rts.getState()")
        start_x = state["player"]["x"]
        page.keyboard.down("d")
        page.wait_for_timeout(250)
        page.keyboard.up("d")
        moved_x = page.evaluate("window.__rts.getState().player.x")
        if moved_x <= start_x + 12:
            raise AssertionError(f"Keyboard movement did not move the courier: {start_x} -> {moved_x}")

        canvas = page.locator("#game")
        bounds = canvas.bounding_box()
        aim_x = bounds["x"] + bounds["width"] * 0.75
        aim_y = bounds["y"] + bounds["height"] * 0.58
        page.mouse.move(aim_x, aim_y)
        page.mouse.down()
        page.wait_for_timeout(100)
        thrown_mode = page.evaluate("window.__rts.getState().glaive.mode")
        if thrown_mode == "held":
            raise AssertionError("Mouse input did not throw the glaive")
        if page.evaluate("window.__rts.getState().throws") != 1:
            raise AssertionError("Run statistics did not count the glaive throw")
        page.mouse.up()
        page.wait_for_timeout(100)
        page.mouse.down()
        page.wait_for_timeout(60)
        page.mouse.up()
        page.wait_for_function("window.__rts.getState().glaive.mode === 'held'", timeout=5000)
        mode = page.evaluate("window.__rts.getState().glaive.mode")
        if mode != "held":
            raise AssertionError(f"Glaive did not return to the courier: {mode}")

        before_dash = page.evaluate("window.__rts.getState().player.x")
        page.keyboard.down("d")
        page.keyboard.press("Space")
        page.wait_for_timeout(100)
        page.keyboard.up("d")
        page.wait_for_timeout(100)
        after_dash = page.evaluate("window.__rts.getState().player.x")
        if after_dash <= before_dash:
            raise AssertionError("Dash input did not move the courier in the held direction")

        page.set_viewport_size({"width": 1280, "height": 800})
        page.wait_for_timeout(100)
        page.evaluate("window.__rts.startRoom(1, 1); window.__rts.killAll()")
        page.wait_for_function("window.__rts.getState().clearTimer > 0.3")
        tutorial_ink_pixels = page.evaluate("""() => {
          const canvas = document.getElementById('game');
          const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
          let count = 0;
          for (let y = Math.floor(height * 0.15); y < Math.floor(height * 0.27); y += 1) {
            for (let x = Math.floor(width * 0.29); x < Math.floor(width * 0.71); x += 1) {
              const index = (y * width + x) * 4;
              if (data[index] > 75 && data[index] > data[index + 1] * 1.25 && data[index] > data[index + 2] * 1.2) count += 1;
            }
          }
          return count;
        }""")
        if tutorial_ink_pixels > 24:
            raise AssertionError(f"Tutorial ink remained visible after the room cleared: {tutorial_ink_pixels} red pixels")
        save_game_canvas(page, SHOTS / "room-clear.png")

        page.keyboard.press("Escape")
        page.wait_for_function("window.__rts.getState().paused")
        page.keyboard.press("Escape")
        page.wait_for_function("!window.__rts.getState().paused")

        for floor in range(1, 6):
            page.evaluate("floor => window.__rts.startRoom(floor, 1)", floor)
            page.wait_for_timeout(100)
            print(f"Capturing floor {floor}.", flush=True)
            save_game_canvas(page, SHOTS / f"floor-{floor}-room.png")
            if floor in (2, 4, 5):
                page.evaluate("floor => window.__rts.startRoom(floor, 4)", floor)
                page.wait_for_timeout(100)
                print(f"Capturing floor {floor} boss.", flush=True)
                save_game_canvas(page, SHOTS / f"floor-{floor}-boss.png")

        page.evaluate("window.__rts.startRoom(5, 4); window.__rts.killAll()")
        page.wait_for_function("window.__rts.getState().phase === 'ending'")
        ending = page.evaluate("window.__rts.getState()")
        if ending["completedAt"] <= 0 or ending["throws"] != 0:
            raise AssertionError(f"Ending screen did not retain the run stats: {ending}")
        if not ending["newBestTime"] or not ending["newBestScore"]:
            raise AssertionError("A first completed run did not record both personal bests")
        stored_bests = page.evaluate("JSON.parse(localStorage.getItem('rts-bests'))")
        if stored_bests["bestTime"] != ending["completedAt"] or stored_bests["bestScore"] != ending["score"]:
            raise AssertionError(f"Completed run bests were not saved: {stored_bests}")
        save_game_canvas(page, SHOTS / "ending.png")
        page.keyboard.press("Enter")
        page.wait_for_function("window.__rts.getState().phase === 'combat'")
        replay = page.evaluate("window.__rts.getState()")
        if replay["floor"] != 1 or replay["room"] != 1 or replay["score"] != 0 or replay["throws"] != 0:
            raise AssertionError(f"Enter did not start a fresh run: {replay}")
        if replay["bests"] != stored_bests:
            raise AssertionError(f"New run discarded the saved bests: {replay['bests']}")
        page.reload()
        page.wait_for_function("window.__rts && document.getElementById('boot-status').hidden")
        if page.evaluate("window.__rts.getState().bests") != stored_bests:
            raise AssertionError("Saved bests did not survive a page reload")
        save_game_canvas(page, SHOTS / "title-bests.png")

        page.set_viewport_size({"width": 1024, "height": 640})
        page.wait_for_timeout(100)
        dimensions = page.evaluate("[document.getElementById('game').width, document.getElementById('game').height, innerWidth, innerHeight, devicePixelRatio]")
        expected_ratio = min(dimensions[4], 2)
        if dimensions[0] != round(dimensions[2] * expected_ratio) or dimensions[1] != round(dimensions[3] * expected_ratio):
            raise AssertionError(f"Canvas did not resize at the capped DPR: {dimensions}")

        high_dpr_page = browser.new_page(viewport={"width": 960, "height": 640}, device_scale_factor=2)
        high_dpr_page.on("console", lambda message: (errors if message.type == "error" else warnings if message.type == "warning" else []).append(message.text))
        high_dpr_page.on("pageerror", lambda error: errors.append(str(error)))
        high_dpr_page.goto(url, wait_until="domcontentloaded")
        high_dpr_page.wait_for_function("window.__rts && document.getElementById('boot-status').hidden")
        high_dpr_dimensions = high_dpr_page.evaluate("[document.getElementById('game').width, document.getElementById('game').height, innerWidth, innerHeight, devicePixelRatio]")
        if high_dpr_dimensions[:2] != [1920, 1280]:
            raise AssertionError(f"Canvas did not cap its DPR at 2: {high_dpr_dimensions}")
        high_dpr_page.close()
        assert_clean(errors, warnings)
        print("Testing build passed boot, controls, pause, resize, and all floor/boss screenshots.")
    finally:
        page.close()
        server.shutdown()


def test_production_build(browser):
    server, url = serve(ROOT / "dist")
    errors = []
    warnings = []
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.on("console", lambda message: (errors if message.type == "error" else warnings if message.type == "warning" else []).append(message.text))
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("document.getElementById('boot-status').hidden")
        if page.evaluate("'__rts' in window"):
            raise AssertionError("Production build exposed testing hooks")
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        assert_clean(errors, warnings)
        print("Production build passed boot and testing-hook isolation.")
    finally:
        page.close()
        server.shutdown()


def test_recovery_paths(browser):
    server, url = serve(ROOT / "dist-test")
    try:
        no_canvas = browser.new_page()
        no_canvas.add_init_script("""
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...args) {
              if (this.id === 'game' && type === '2d') return null;
              return original.call(this, type, ...args);
            };
        """)
        no_canvas.goto(url, wait_until="domcontentloaded")
        no_canvas.wait_for_function("!document.getElementById('fatal').hidden")
        if not no_canvas.locator("#fatal-reload").is_visible():
            raise AssertionError("Canvas startup failure did not show the Reload button")
        no_canvas.close()

        scripts = [path for path in (ROOT / "dist-test" / "assets").glob("*.js") if "The game took too long to load" in path.read_text(errors="ignore")]
        if not scripts:
            raise AssertionError("Could not identify the safe boot bundle for import-failure testing")
        script = scripts[0].read_text(errors="ignore")
        match = re.search(r'import\(`([^`]+\.js)`\)', script)
        if not match:
            raise AssertionError("Could not identify the game's dynamic import in the safe boot bundle")
        game_chunk = match.group(1)
        failed_import = browser.new_page()
        failed_import.route("**/" + game_chunk.rsplit("/", 1)[-1], lambda route: route.abort())
        failed_import.goto(url, wait_until="domcontentloaded")
        failed_import.wait_for_function("!document.getElementById('fatal').hidden")
        if not failed_import.locator("#fatal-reload").is_visible():
            raise AssertionError("Failed game-module import did not show the Reload button")
        failed_import.close()
        print("Canvas and game-module startup failures showed the recovery panel.")
    finally:
        server.shutdown()


def main():
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = chromium(playwright)
        try:
            test_testing_build(browser)
            test_production_build(browser)
            test_recovery_paths(browser)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
