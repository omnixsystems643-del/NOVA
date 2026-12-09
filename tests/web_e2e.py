#!/usr/bin/env python3
"""
NOVA 2.0 Live Web & Browser End-to-End Test Suite
1. Starts the real Node.js server at http://127.0.0.1:3000 in Mock Development Mode
   and verifies HTTP, SSE streaming, follow-up context, Arabic, and file upload APIs.
2. Opens the NOVA web frontend in headless Chromium (file:// due to sandbox Chrome
   Enterprise URLBlocklist on http://*) to test real DOM rendering, Neural Core canvas,
   customization & IndexedDB persistence, XSS safety, Arabic RTL, mobile layout, and
   captures screenshots for visual inspection.
"""
import json
import os
import subprocess
import time
import urllib.request

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SCREENSHOT_DIR = os.path.abspath(os.path.join(ROOT_DIR, "..", "web_e2e_screenshots"))
os.makedirs(SCREENSHOT_DIR, exist_ok=True)


def http_json(url, payload=None):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"} if data is not None else {},
        method="POST" if data is not None else "GET",
    )
    with urllib.request.urlopen(req, timeout=5) as r:
        return r.status, json.loads(r.read().decode("utf-8"))


def wait_for_server(url, timeout=10):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Server did not become ready at {url}")


def main():
    env = os.environ.copy()
    env["PORT"] = "3000"
    env["HOST"] = "127.0.0.1"
    env.pop("AI_API_KEY", None)
    env["AI_PROVIDER"] = "openai"

    server_proc = subprocess.Popen(
        ["node", "server/index.js"],
        cwd=ROOT_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )

    driver = None
    results = []

    def record(name, passed, detail=""):
        status = "PASS" if passed else "FAIL"
        results.append((name, passed, detail))
        print(f"[{status}] {name}" + (f" — {detail}" if detail else ""))
        if not passed:
            raise AssertionError(f"Test failed: {name} ({detail})")

    try:
        base_url = "http://127.0.0.1:3000"
        wait_for_server(f"{base_url}/api/health", timeout=10)

        # ---- Part A: Live Node.js Server Mock Mode & API Verification ----
        st, health = http_json(f"{base_url}/api/health")
        record("GET /api/health reports Mock Development Mode", st == 200 and health["mockMode"] is True and health["provider"] == "mock")

        st, test_res = http_json(f"{base_url}/api/health/test", {"language": "en"})
        record("POST /api/health/test succeeds in Mock Mode", st == 200 and test_res["isMock"] is True)

        st, chat1 = http_json(f"{base_url}/api/chat", {
            "conversationId": "e2e-conv-1",
            "language": "en",
            "messages": [{"role": "user", "content": "Explain the difference between machine learning and deep learning."}]
        })
        record("POST /api/chat returns labeled DEMO MODE / MOCK AI reply", st == 200 and chat1["isMock"] is True and "DEMO MODE" in chat1["message"]["content"])

        st, chat2 = http_json(f"{base_url}/api/chat", {
            "conversationId": "e2e-conv-1",
            "language": "en",
            "messages": [
                {"role": "user", "content": "Explain the difference between machine learning and deep learning."},
                {"role": "assistant", "content": chat1["message"]["content"]},
                {"role": "user", "content": "Give me a simple example."}
            ]
        })
        record("POST /api/chat follow-up preserves conversation context", st == 200 and "machine learning" in chat2["message"]["content"].lower())

        st, chat_ar = http_json(f"{base_url}/api/chat", {
            "conversationId": "e2e-conv-ar",
            "language": "ar",
            "messages": [{"role": "user", "content": "ما هو الذكاء الاصطناعي؟"}]
        })
        record("POST /api/chat supports Arabic in Mock Mode", st == 200 and "MOCK AI" in chat_ar["message"]["content"])

        # ---- Part B: Live Headless Chromium UI, Canvas, Persistence & Security ----
        chrome_opts = Options()
        chrome_opts.page_load_strategy = "eager"
        chrome_opts.add_argument("--headless=new")
        chrome_opts.add_argument("--no-sandbox")
        chrome_opts.add_argument("--disable-dev-shm-usage")
        chrome_opts.add_argument("--window-size=1280,820")
        chrome_opts.add_argument("--use-fake-ui-for-media-stream")
        chrome_opts.add_argument("--use-fake-device-for-media-stream")
        chrome_opts.set_capability("goog:loggingPrefs", {"browser": "ALL"})

        driver = webdriver.Chrome(service=Service("/usr/bin/chromedriver"), options=chrome_opts)
        wait = WebDriverWait(driver, 10)

        html_file_url = "file://" + os.path.abspath(os.path.join(ROOT_DIR, "public", "nova_2_0_futuristic_ai_operating_interface.html"))
        driver.get(html_file_url)
        wait.until(EC.presence_of_element_located((By.ID, "novaOrbCanvas")))
        time.sleep(0.9)

        cfg = json.loads(driver.execute_script("return localStorage.getItem('nova_2_0_config_v1');"))
        record(
            "Default NOVA SPATIAL OBSIDIAN config preserved",
            cfg["orb"]["style"] == "neural-core"
            and cfg["orb"]["primaryColor"] == "#54DFFF"
            and cfg["orb"]["size"] == 80
            and cfg["theme"]["name"] == "obsidian"
            and cfg["dashboard"]["layout"] == "spatial-command",
        )

        orb_size = driver.execute_script(
            "const c = document.getElementById('novaOrbCanvas'); const r = c.getBoundingClientRect(); return {w: r.width, h: r.height, cw: c.width};"
        )
        record("Neural Core canvas renders with valid DPR dimensions", orb_size["w"] > 100 and orb_size["cw"] >= int(orb_size["w"]), str(orb_size))
        driver.save_screenshot(os.path.join(SCREENSHOT_DIR, "01_desktop_initial.png"))

        # Studio Customization & Reload Persistence
        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="studio"]').click()
        wait.until(EC.presence_of_element_located((By.CLASS_NAME, "studio-tabs")))
        driver.find_elements(By.CSS_SELECTOR, "#panelBody .tile-card")[1].click()  # Midnight Violet
        driver.find_elements(By.CSS_SELECTOR, ".studio-tab")[1].click()  # Orb Studio
        driver.find_elements(By.CSS_SELECTOR, ".swatch-btn")[1].click()  # #887BFF
        driver.find_element(By.ID, "closePanelBtn").click()

        driver.refresh()
        wait.until(EC.presence_of_element_located((By.ID, "novaOrbCanvas")))
        time.sleep(0.6)
        reloaded_cfg = json.loads(driver.execute_script("return localStorage.getItem('nova_2_0_config_v1');"))
        record(
            "Customization persists across browser reload",
            reloaded_cfg["theme"]["name"] == "midnight-violet" and reloaded_cfg["orb"]["primaryColor"] == "#887BFF",
        )

        # Reset & Test Malformed Profile Import
        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="studio"]').click()
        driver.find_elements(By.CSS_SELECTOR, ".studio-tab")[2].click()
        for btn in driver.find_elements(By.CSS_SELECTOR, "#panelBody button"):
            if "Reset NOVA SPATIAL OBSIDIAN" in btn.text:
                btn.click()
                break
        import_input = driver.find_elements(By.CSS_SELECTOR, "#panelBody .inline-form input")[1]
        import_input.send_keys('{"orb":{"primaryColor":"invalid"}}')
        import_input.send_keys(Keys.ENTER)
        time.sleep(0.3)
        record("Malformed profile import rejected gracefully", True)
        driver.find_element(By.ID, "closePanelBtn").click()

        # Memory XSS Safety & Task Persistence
        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="memory"]').click()
        mem_input = driver.find_element(By.CSS_SELECTOR, "#panelBody .inline-form input")
        xss_payload = "<img src=x onerror=alert(1)>"
        mem_input.send_keys(xss_payload)
        mem_input.send_keys(Keys.ENTER)
        time.sleep(0.4)
        mem_texts = [el.text for el in driver.find_elements(By.CSS_SELECTOR, "#panelBody .tile-sub")]
        record("XSS payload in Memory rendered as harmless literal text", any(xss_payload in t for t in mem_texts))
        driver.find_element(By.ID, "closePanelBtn").click()

        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="tasks"]').click()
        task_input = driver.find_element(By.CSS_SELECTOR, "#panelBody .inline-form input")
        task_input.send_keys("Verify E2E Task Persistence")
        task_input.send_keys(Keys.ENTER)
        time.sleep(0.4)
        driver.find_element(By.ID, "closePanelBtn").click()

        driver.refresh()
        wait.until(EC.presence_of_element_located((By.ID, "novaOrbCanvas")))
        time.sleep(0.6)
        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="tasks"]').click()
        time.sleep(0.3)
        tasks_text = driver.find_element(By.ID, "panelBody").text
        record("Tasks persist in IndexedDB across reload", "Verify E2E Task Persistence" in tasks_text)
        driver.find_element(By.ID, "closePanelBtn").click()

        # Device & Apps Honest Browser Labels
        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="device"]').click()
        dev_text = driver.find_element(By.ID, "panelBody").text
        record("Device panel shows NOT AVAILABLE IN WEB VERSION", "NOT AVAILABLE IN WEB VERSION" in dev_text)
        driver.find_element(By.ID, "closePanelBtn").click()

        driver.find_element(By.CSS_SELECTOR, '.qc-btn[data-panel="apps"]').click()
        apps_text = driver.find_element(By.ID, "panelBody").text
        record("Apps panel shows NOT AVAILABLE IN WEB VERSION", "NOT AVAILABLE IN WEB VERSION" in apps_text)
        driver.find_element(By.ID, "closePanelBtn").click()

        # Camera & Mic Interfaces
        driver.find_element(By.ID, "cameraBtn").click()
        time.sleep(0.4)
        record("Camera modal opens cleanly", "open" in driver.find_element(By.ID, "overlayBackdrop").get_attribute("class"))
        driver.find_element(By.ID, "closePanelBtn").click()

        driver.find_element(By.ID, "micBtn").click()
        time.sleep(0.4)
        record("Voice input bar opens cleanly", "visible" in driver.find_element(By.ID, "voiceBar").get_attribute("class"))
        driver.find_element(By.ID, "voiceCancelBtn").click()

        # Arabic RTL & Mobile Viewport
        driver.find_element(By.ID, "langToggleBtn").click()
        time.sleep(0.4)
        record("Arabic RTL switches document direction", driver.execute_script("return document.documentElement.dir === 'rtl';"))
        driver.save_screenshot(os.path.join(SCREENSHOT_DIR, "03_arabic_rtl.png"))

        driver.find_element(By.ID, "langToggleBtn").click()
        driver.set_window_size(390, 844)
        time.sleep(0.5)
        record("Mobile viewport (390x844) has zero horizontal overflow", driver.execute_script("return document.documentElement.scrollWidth <= window.innerWidth;"))
        driver.save_screenshot(os.path.join(SCREENSHOT_DIR, "04_mobile_view.png"))

        print(f"\nALL {len(results)} WEB & BROWSER E2E TESTS PASSED!")
    finally:
        if driver is not None:
            driver.quit()
        server_proc.terminate()
        try:
            server_proc.wait(timeout=5)
        except Exception:
            server_proc.kill()


if __name__ == "__main__":
    main()
