# 📜 Cyber Chitragupta: Master Intelligence Dossier

> **STATUS:** PRODUCTION-READY • SECURITY CLEARANCE: LEVEL 3 ADMIN REQUIRED
> **VERSION:** 3.0.0 (Surgical Redesign Build)
> **MAINBOARD:** VITE + REACT + SUPABASE

---

## 🛰️ 1. Project Vision & Aesthetic
**Cyber Chitragupta** is a high-fidelity digital ledger system designed for a futuristic cybersecurity ecosystem. It acts as the "Divine Accountant" of the digital realm, tracking intelligence interactions, hardware nodes, and credit-based OSINT queries with absolute precision.

### 🏙️ UI/UX Design Language (CyberOS)
- **Glassmorphism HUD**: Semi-transparent panels with backdrop-blur-3xl and high-contrast glass borders.
- **Neon-Glow Telemetry**: Use of primary `Indiglò (#B0E4CC)` and `Circuit Purple (#6c63ff)` for data indicators.
- **Space-Time Parallax**: A zero-interaction, 3D layered loading sequence that verifies integrity before entry.
- **Surgical Typography**: Focused use of heavy monospaced fonts and tracking-heavy headers.

---

## ⚡ 2. Technical Architecture Matrix

### 🧱 Core Stack
- **Frontend**: React 18 + Vite (Surgical Performance)
- **Backend/DB**: Supabase (PostgreSQL with Realtime Handshake)
- **Styling**: Tailwind CSS + Framer Motion (3D Hardware Acceleration)
- **Icons**: Lucide React (Surgical Icons)

### 🗝️ Triple-Tier Authentication Protocol
Access is restricted through three distinct security handshakes:
1. **Tier 1 (Identity)**: Standard Email + Secure Passcode verification via Supabase Auth.
2. **Tier 2 (Hardware)**: **MAC Address Vector**. The system handshake verifies the client's MAC address against the `devices` registry. Unbound nodes are rejected.
3. **Tier 3 (Presence)**: **Mobile OTP**. A finalized 2-step verification via SMS/Phone ensures the agent is live.

---

## 🔭 3. Core Intelligence Features

### 🏢 User Management (Identity Portal)
- **Multi-Level Clearance**: Users are assigned Level 1 (Student), Level 2 (Law Enforcement), or Level 3 (Digital Forensic).
- **Manual Handshake**: All new registrations default to `PENDING` status, requiring a Master Admin to "Establish Link" in the dashboard.
- **Identity Registry**: Detailed profiles including Name, Phone, Department, and MAC Vectors.

### 🏗️ API Command Console (Surgical Mode)
- **Handshake Registry**: Advanced technical payload builder for GET/POST/PUT requests. Supports Hostnames, Paths, and JSON headers (e.g., RapidAPI).
- **Node Redundancy**: Designate keys as **Primary** or **Backup** (Failover Role).
- **Module Factory**: Admins can dynamically initialize new OSINT categories (Modules) and bind endpoints to them instantly.

### 📊 System Utilization Matrix (Spectrum Analyzer)
- **Frequency Bar Mode**: High-fidelity terminal-style bar chart tracking system throughput and node success rates.
- **Live Telemetry**: Real-time cards for API Latency, Node Uptime, and Error Rates with integrated pulse animations.

---

## 🛡️ 4. V3 Security Hardening Dossier

### 🛰️ Force-Field (CSP)
A strict **Content Security Policy** is enforced to restrict network calls exclusively to:
- `self` (Local assets)
- `supabase.co` (Database & Auth)
- `rapidapi.com` (Intelligence Gateways)
- `google.com` (Fonts & API Handshakes)

### 🧼 Surgical Sanitation
Every input in the **Admin Registry** and **Module Factory** is scrubbed via the `SanitizeNodeInput` unit. This neutralizes:
- **XSS**: Prevents script execution in UI headers.
- **SQLi**: All database calls are parameterized through the Supabase PostgREST matrix.
- **Injection**: Hostnames and Paths are scrubbed of shell/command characters.

### 🤝 The Confirmation Handshake
Destructive actions (Node Severing, Deleting API Nodes) require an explicit **Surgical Confirmation Modal**, preventing accidental system corruption.

---

## 📡 5. Deployment & Configuration

### 🧪 Environment Binding (`.env`)
Required parameters for the system handshake:
```env
VITE_SUPABASE_URL=https://wpqpweadqgywwtbdsvfl.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key_here
```

### 🛰️ Master DB Initialization (sql.txt)
Run the `sql.txt` script in your Supabase SQL Editor to establish:
- `profiles` & `admins` tables.
- `devices` (Hardware Registry) unique binding logic.
- `check_master_access()` SQL function for MAC bypass tests.

---

## 🎯 6. Developer Guidelines
1. **Neat & Clean Design**: Never use standard "Web 2.0" colors. Use the **Chitragupta HSL Matrix** (Indigo/Green/Zinc).
2. **Zero Placeholders**: Use `generate_image` for missing assets. Use real-time logic for all data.
3. **Least Privilege**: Ensure `is_admin` checks wrap all management panels in `LeftPanel.tsx`.

---

> **END OF DOSSIER**
> *Syncing Intelligence Matrix... COMPLETE.*
