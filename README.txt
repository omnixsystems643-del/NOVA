NOVA 2.0 — WEB APPLICATION QUICK START

1. LOCAL WEBSITE URL
   http://localhost:3000  (automatically selects next free port if 3000 is busy)

2. ONE-CLICK WINDOWS LAUNCHER
   Double-click START_NOVA.bat
   (Checks Node.js 18+, creates .env from .env.example if missing, starts the server, and opens http://localhost:3000)

3. MANUAL STARTUP (MAC / LINUX / WINDOWS)
   npm start        (or: npm run dev:web)
   npm test         (runs 15 Node.js backend & security tests)
   npm run test:web (runs 17 live Chromium + API E2E tests)

4. DEMO MODE VS. LIVE AI
   - Without an AI_API_KEY in .env, NOVA starts in clearly labeled DEMO MODE (MOCK AI).
   - Every mock response is tagged with a MOCK AI badge and [DEMO MODE — MOCK AI] header.
   - To connect a real AI model, edit .env and set AI_PROVIDER, AI_MODEL, AI_BASE_URL, and AI_API_KEY, then restart the server.
   - Never place API keys in public/, HTML, or START_NOVA.bat.
