# 📜 Cyber Chitragupta: Master Internal Product Documentation

> **STATUS:** PRODUCTION-READY • SECURITY CLEARANCE: LEVEL 3 ADMIN REQUIRED
> **VERSION:** 4.1.0 (Hardened Handshake Build)
> **CLASSIFICATION:** PROPRIETARY • INTERNAL USE ONLY

---

## 🛰️ 1. Project Vision & Identity
**Cyber Chitragupta** is a premium, high-fidelity intelligence and OSINT (Open Source Intelligence) platform. Named after the mythological "Divine Accountant" of the digital age, it serves as an immutable ledger for cybersecurity investigations, tracking intelligence interactions, hardware nodes, and credit-based queries with absolute precision.

### 🏙️ Core Objectives
- **Accountability**: Every query is logged into an unbreakable audit trail.
- **Security**: Hardware-bound identity verification prevents unauthorized multi-device access.
- **Immersive UX**: A "CyberOS" aesthetic that reflects the gravity of digital forensic work.
- **Fair Use**: A granular credit system ensures sustainable API consumption.

---

## 👥 2. Project Team Matrix
| Role | Responsibility | Point of Contact |
| :--- | :--- | :--- |
| **Project Manager** | Strategic oversight & milestones | [Name, Email] |
| **Backend Engineer** | Supabase, Proxy Logic, API Integration | [Name, Email] |
| **Frontend Engineer** | React UI, Framer Motion, State Matrix | [Name, Email] |
| **DevOps / Infra** | Vercel, Supabase RLS, Environment Security | [Name, Email] |
| **QA Lead** | Penetration Testing & Handshake Validation | [Name, Email] |
| **Document Owner** | Dossier Maintenance | [Name, Email] |

---

## 🧱 3. Technical Architecture Matrix

### 🧪 The Modern Stack
- **Framework**: Next.js 14 / Vite (Surgical Performance) + React 18.
- **Desktop Runtime**: Electron (Used for native Hardware ID binding and IPC security).
- **Backend / Database**: Supabase (PostgreSQL + Realtime Handshake).
- **Styling**: Tailwind CSS + Vanilla CSS (High-Radius Glassmorphism).
- **Animations**: Framer Motion + GSAP (Tactical UI Transitions).
- **State Mgmt**: `AuthContext` (Managed Profile & Permission Hydration).

### 🤝 The "Secure Handshake" Protocol (V4)
The authentication flow is partitioned into four distinct phases:
1.  **Phase 1 (Credentials)**: Primary validation via Email/Password.
2.  **Phase 2 (Hardware)**: Electron-level `get-hardware-id` check via IPC MAC address binding.
3.  **Phase 3 (Challenge)**: 6-digit SMS/Email OTP issued via Supabase Auth (bridged through proxy).
4.  **Phase 4 (Authority)**: Permission-based routing (L1 to L3) based on the `access_control` matrix.

---

## 🛡️ 4. Security Architecture & Governance

### 💻 Hardware Identity Binding
Unlike browser-based fingerprinting which can be spoofed, Cyber Chitragupta utilizes **Electron IPC** to retrieve the actual system MAC address.
- **Validation**: Enforced during every login handshake.
- **Restrictions**: Each account is bound to a single "Auth Node" (MAC address).
- **Unbinding**: Requests for device switching must be approved by an L3 Administrator.

### ⏳ Session Governance
- **Inactivity Guard**: Automatic session termination after **5 minutes** of zero interaction.
- **Visual Warning**: A HUD warning appears at the **4:30 minute** mark.
- **Atomic Logout**: Deletes Auth session, clears proxy sessions, and resets local `AuthContext` state simultaneously.

---

## 📡 5. Intelligence Ecosystem (16 Active Modules)

The platform organizes intelligence into tiered domains. Every search consumes **prepaid credits** and is logged with a **Case ID** (L2/L3 only).

| Module Category | Level | Credit Cost | Description |
| :--- | :---: | :---: | :--- |
| **Phone Universal** | L1 | 50 | 360-degree mobile intelligence profiling. |
| **Mobile Identity** | L1 | 15 | Advanced verification and cross-referencing. |
| **Vehicle Detail** | L2 | 7 | Owner history, insurance, and permits. |
| **Vehicle to Mobile**| L2 | 18 | Association mapping between nodes. |
| **GST Advanced** | L3 | 15 | Promoters, directors, and corporate filing data. |
| **Aadhaar Lookup** | L3 | 5 | (Restricted) Identity document verification. |
| **Breach Search** | L1 | 3 | Historical leak analysis (Email/Phone). |
| **IP Geolocation** | L2 | 3 | Precision coordinate and ISP mapping. |

---

## ⚙️ 6. Administrative Governance

### 📊 Managed HUD Polling
To navigate WebSocket restrictions (CSP/Corporate Firewalls), the Admin Dashboard utilizes **Managed Polling**:
- **Frequency**: 15,000ms (15 seconds) synchronized interval.
- **Redundancy**: Prevents memory leaks through strict `useEffect` cleanup.
- **Source of Truth**: Permissions are read directly from the `access_control` table in Supabase.

### 🧼 Immutable Audit Ledger
Every destructive or sensitive action is recorded in the `audit_logs` table:
- **Identities**: Captures User ID, Admin ID, and MAC Address.
- **Payloads**: Logs the query parameters and credit deduction amount.
- **Permanence**: Records cannot be edited or deleted through the platform UI.

---

## 🎨 7. UI/UX Design System (CyberOS V2)
- **High Curvature**: Standard containers use `rounded-[3rem]`, buttons use `rounded-full`.
- **Glassmorphism**: `backdrop-blur-3xl` combined with `1px white/5` borders.
- **Tactical Colors**: `#050505` (Deep Black) backgrounds with Neon Cobalt accents.
- **Telemetry**: Real-time HUD indicators for Credit Balance, System Clock, and Auth Status.

---

## 🚀 8. Setup & Deployment Dossier

### 🔑 Environment Variables (.env.local)
```env
VITE_SUPABASE_URL=             # Supabase Project URL
VITE_SUPABASE_ANON_KEY=        # Standard Anonymous Key
SUPABASE_SERVICE_ROLE_KEY=     # Admin Bypass Key (Proxy Only)
SMTP_USER=                     # Hostinger SMTP Username
SMTP_PASS=                     # Hostinger SMTP Password
```

### 🛰️ Proxy Routing
The project uses an integrated **Vite/Express Proxy** to handle sensitive operations:
- `/api/auth/register`: Securely quarantines new signups into `pending_registrations`.
- `/api/auth/pre-login-check`: Validates Hardware ID before allowing password entry.
- `/api/admin/unbinding`: Routes device-switch requests to the Admin Panel.

---

> **END OF DOCUMENT**
> *Syncing Intelligence Matrix... COMPLETE.*
