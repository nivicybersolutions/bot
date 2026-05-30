# CYBER CHITRAGUPTA: Enterprise OSINT Platform & Technical Blueprint

An advanced, high-performance Open Source Intelligence (OSINT) platform engineered specifically for Law Enforcement Agencies (LEA), intelligence analysts, and digital forensics units.

---

## 1. Executive Summary & Mission

**Cyber Chitragupta** serves as a centralized tactical hub for real-time metadata query and intelligence gathering across multiple security vectors (phones, emails, vehicle databases, corporate records, and financial identifiers). 

Designed around a **cyberpunk "Tactical Mainframe" theme**, it provides investigators with:
- **Instant Vector Execution**: Sub-second queries mapping to multiple, redundant API nodes.
- **Dynamic Credit Economy**: Granular balance allocation, atomic deductions, and a built-in secure recharge portal.
- **Enterprise Access Control**: Tiered clearance levels (L1–L3) matching role requirements (analyst, law enforcement officer, administrator).
- **Dual-Channel Deployment**: A highly-polished React Web Console and a lightweight, hardened Telegram SecurLink Bot.

---

## 2. Platform Capabilities & Intelligence Modules

Investigators can launch multiple tactical sub-modules through the command console:
- 📱 **Communication Intelligence (Phone Module)**: Truecaller reverse-lookup, CDR/SDR data extraction, and call history matching.
- 🚗 **Transport Telemetry (Vehicle Module)**: Fastag records, vehicle registration queries (RC logs), and transport history.
- 🏢 **Corporate Records (Corporate Module)**: MCA company registry database queries, director DIN validation, and corporate associations.
- 🛡️ **Cyber Intel (Intel Module)**: Email leak vectors, data breach matching, UPI database resolving, and dark web footprinting.

---

## 3. Dual-Channel Architecture

The platform operates across two high-availability channels powered by a single configuration base:

### A. Web Console (Tactical Mainframe)
- Implements a modern **Midnight Matrix** (#000000) theme utilizing customized **Glassmorphism 2.0** layout cards.
- Integrated with **Three.js LightRays Neural Networks** to display live, interactive status nodes.
- Built using **React 18 + TypeScript + Vite + Tailwind CSS** with fluid **Framer Motion** state transitions.

### B. Telegram SecurLink Bot (`@osint_cyberchitragupta_bot`)
- Serves as a secondary secure interface running in the background of the main backend co-process.
- Communicates directly with database procedures for real-time authentication and query execution.
- Employs **HTML Sanitization and Parse Mode** to format database payloads, preventing crashing bugs on dynamic characters.

---

## 4. Hardened Security & The "Handshake"

Operational security is enforced at every point of the platform lifecycle:

```mermaid
graph TD
    A[Pre-login Identity Check] --> B[bcrypt Credential Validation]
    B --> C[Email OTP Challenge Sent]
    C --> D[MFA Unlock Gate Verification]
    D --> E[Hardware Binding fingerprint Verify]
    E --> F[Dashboard Session Unlocked]
```

1. **Hardened Handshake V8**: Multi-phase authentication sequence (Precheck ➔ Hashed password match ➔ MFA pending lock ➔ OTP code validation).
2. **Hardware Binding**: Restricts access to verified client hardware fingerprint signatures. Binds can be purged or reset exclusively by administrators.
3. **Session Isolation**: Session tokens are held strictly in `sessionStorage` (with zero disk persistence) and terminated after 10 minutes of inactivity.
4. **Proxy Vector Protection**: Upstream API endpoints are shielded behind a consolidated central proxy Vercel route (`api/handler.ts`), spoofing browser headers to prevent bot-detection and environment leakage.

---

## 5. Technology Stack & Infrastructure

- **Frontend Core**: React 18, TypeScript, Tailwind CSS, Vite, Recharts, Framer Motion, Three.js.
- **Backend Service**: Node.js Express microservice, Vercel Serverless Edge Runtime.
- **Bot Engine**: Telegraf 4.x wrapper.
- **Database Engine**: Supabase (Postgres 15) with SQL RPC functions, Realtime WebSocket bindings, and Row-Level Security (RLS) policies.
- **Integrations**: Razorpay checkout integration with SHA256 webhook checksum verification.

---

## 6. Administrative Sovereignty & Auditing

Platform administrators exercise complete control over platform health and operational status:
- **Node Dynamics**: Ability to dynamically add/remove API endpoints, change backup rules, and rotate access keys in real time.
- **Access Control Matrix**: Tiered user level approvals (L1, L2, L3) and account state controls (active, suspended, pending review).
- **Comprehensive Audits**: Cryptographic log records capturing query latency, charging state, client IP address, and PII-masked query previews. Origin badges highlight whether queries were processed via `Web` or `Telegram`.
