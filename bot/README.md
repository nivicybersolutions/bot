# Cyber Chitragupta Secure Telegram Uplink Client

This directory houses the completely isolated, enterprise-grade Telegram bot client for the **CYBER CHITRAGUPTA** OSINT intelligence platform.

Designed as a secondary secure interface, it connects to the central Supabase database and replicates full operational systems (RBAC, Credit Deductions, Audit Logging, Node Handshakes, Self-Healing) on Telegram.

---

## Architecture & Security Highlights

1. **Zero-Impact Isolation**: Located entirely within the `/bot` folder, it does not modify or refactor any existing web client or backend code.
2. **One-Time Secure Pairing Flow**:
   - Web application generates a secure one-time pairing token and redirects the user via Telegram deep link (`https://t.me/BotUsername?start=secure_pair_<token>`).
   - The token expires within 120 seconds, is marked as used immediately upon consumption, and binds the user's Telegram ID to their profile.
   - Prevents duplicate bindings, session hijacking, or token re-use.
3. **Dynamic RBAC keyboards**: Menu systems (modules and submodules) are loaded dynamically from `modules` and `sub_modules` database tables, filtering vectors based on the agent's current security clearance level (L1, L2, L3, Admin).
4. **Credit Deductions & Audit Log**: Matches the main platform's credit policies—deducting credits only on successful OSINT hits, updating the search ledger, and logging IP ("telegram") and MAC ("Telegram ID") for security forensics.
5. **Failover & Self-Healing REST Proxy**: Handshakes with upstream API nodes, automatically retries on network failures, shifts to backup endpoints if primary nodes are down, and auto-heals regional format issues (e.g. stripping regional headers if proxy fails).

---

## Directory Structure

```
/bot
├── src/
│   ├── config/             # Config loader with environment validation
│   ├── database/           # Supabase DB admin client connection
│   ├── types/              # TypeScript typings and context interfaces
│   ├── middlewares/        # Rate limiting, Auth validation, and RBAC level checkers
│   ├── execution-engine/   # Central REST execution proxy and billing orchestrator
│   ├── formatters/         # UI response text and OSINT report Markdown builders
│   ├── menus/              # Dynamic Telegraf inline keyboard markup generators
│   ├── handlers/           # Commands, action callbacks, and text message handlers
│   └── index.ts            # Main application orchestrator & Express pairing API
├── tsconfig.json           # TypeScript configuration
├── package.json            # Dependencies and launch scripts
└── .env                    # System environment secrets
```

---

## Getting Started

### 1. Requirements
* Node.js (v18+)
* NPM or Yarn

### 2. Environment Setup
Create a `.env` file in the root of the `/bot` folder (you can copy `.env.example` as a template):

```env
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
PORT=3002
```

### 3. Installation
Navigate to the `/bot` folder and install dependencies:
```bash
npm install
```

### 4. Build and Compilation
To compile the TypeScript source files to the output `dist` folder:
```bash
npm run build
```

### 5. Running the Bot
For local development with auto-reload (using `tsx`):
```bash
npm run dev
```

To run the compiled JavaScript build in production:
```bash
npm run start
```

---

## Express pairing API Gateway

The Express microservice runs on port `3002` (configurable via `PORT` in `.env`) and exposes the following endpoint for the web front-end to request pairing links:

### Generate Pairing Token
* **Endpoint**: `POST /api/telegram/pairing-token`
* **Content-Type**: `application/json`
* **Request Body**:
  ```json
  {
    "userId": "uuid-of-the-profile",
    "sessionId": "active-session-id",
    "deviceId": "active-device-id"
  }
  ```
* **Success Response (200 OK)**:
  ```json
  {
    "success": true,
    "token": "a1b2c3d4...",
    "pairingLink": "https://t.me/CyberChitraguptaBot?start=secure_pair_a1b2c3d4...",
    "expiresAt": "2026-05-21T21:00:00.000Z"
  }
  ```

---

## Telegram Client Interface Guide
- `/start` - Launch/Re-activate the command console keyboard.
- `/profile` - Output the agent's rank, designation, and credit stats.
- `/wallet` - View credit balance ledger.
- `/history` - View paginated search logs (up to 10 entries).
- `/help` - View the command guide and security compliance notice.
