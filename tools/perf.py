"""Report animation-frame timing in a projectile-heavy encounter."""

import statistics

from playwright.sync_api import sync_playwright

from webtest import ROOT, chromium, serve


def percentile(values, fraction):
    ordered = sorted(values)
    index = min(len(ordered) - 1, round((len(ordered) - 1) * fraction))
    return ordered[index]


def main():
    server, url = serve(ROOT / "dist-test")
    try:
        with sync_playwright() as playwright:
            browser = chromium(playwright)
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.goto(url, wait_until="domcontentloaded")
            page.wait_for_function("window.__rts && document.getElementById('boot-status').hidden")
            page.evaluate("window.__rts.startRoom(5, 3); window.__rts.godMode()")
            page.wait_for_timeout(1800)
            samples = page.evaluate("""() => new Promise(resolve => {
              const samples = [];
              let previous = performance.now();
              const started = previous;
              function sample(now) {
                samples.push(now - previous);
                previous = now;
                if (now - started < 6000) requestAnimationFrame(sample);
                else resolve(samples);
              }
              requestAnimationFrame(sample);
            })""")
            if len(samples) < 120:
                raise AssertionError(f"Only collected {len(samples)} frame-time samples")
            print(
                "Busy-room frame time over 6 seconds "
                f"({len(samples)} frames): mean {statistics.mean(samples):.2f} ms, "
                f"median {statistics.median(samples):.2f} ms, "
                f"p95 {percentile(samples, 0.95):.2f} ms, "
                f"max {max(samples):.2f} ms."
            )
            browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
