"""Run the full simulation bot and test-hook route fallback."""

import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from webtest import ROOT, chromium, serve


EXPECTED_ENCOUNTERS = {
    f"{floor}:{room}"
    for floor in range(1, 6)
    for room in range(1, 4)
} | {"2:4", "4:4", "5:4"}


def state(page):
    return page.evaluate("window.__rts.getState()")


def main():
    subprocess.run(["node", str(ROOT / "tools" / "completion.mjs")], check=True)
    test_hook_fallback()


def test_hook_fallback():
    server, url = serve(ROOT / "dist-test")
    errors = []
    warnings = []
    try:
        with sync_playwright() as playwright:
            browser = chromium(playwright)
            page = browser.new_page(viewport={"width": 800, "height": 500})
            page.set_default_timeout(15000)
            page.on("console", lambda message: (errors if message.type == "error" else warnings if message.type == "warning" else []).append(message.text))
            page.on("pageerror", lambda error: errors.append(str(error)))
            try:
                page.goto(url, wait_until="domcontentloaded")
                page.wait_for_function("window.__rts && document.getElementById('boot-status').hidden")
                page.evaluate("window.__rts.godMode()")
                page.keyboard.press("Enter")
                visited = set()
                deadline = 300

                for _ in range(deadline):
                    current = state(page)
                    visited.add(f"{current['floor']}:{current['room']}")
                    if current["dead"]:
                        raise AssertionError(f"Fallback route died at floor {current['floor']}, room {current['room']}")
                    if current["phase"] == "ending":
                        missing = EXPECTED_ENCOUNTERS - visited
                        if missing:
                            raise AssertionError(f"Fallback route skipped encounters: {sorted(missing)}")
                        if errors or warnings:
                            raise AssertionError(f"Browser emitted console errors/warnings: {errors + warnings}")
                        print(f"Testing-hook fallback reached ending after visiting {len(visited)} encounters.")
                        return

                    if current["phase"] == "upgrade":
                        page.keyboard.press("Digit1")
                        page.wait_for_function("window.__rts.getState().phase === 'combat'")
                        continue

                    if current["enemies"]:
                        page.evaluate("window.__rts.killAll()")
                        page.wait_for_function(
                            "([floor, room]) => window.__rts.getState().phase !== 'combat' "
                            "|| `${window.__rts.getState().floor}:${window.__rts.getState().room}` !== `${floor}:${room}`",
                            arg=[current["floor"], current["room"]],
                        )
                    else:
                        page.wait_for_timeout(100)

                raise TimeoutError(f"Fallback route exceeded five minutes at state {state(page)}")
            finally:
                page.close()
                browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
