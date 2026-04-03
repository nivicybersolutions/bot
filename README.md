
# Cyber Chitragupta (formerly CyberShastra)

[![Security Policy](https://img.shields.io/badge/Security-Policy-brightgreen.svg)](.github/SECURITY.md)
[![Code of Conduct](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](.github/CODE_OF_CONDUCT.md)
[![GitHub issues](https://img.shields.io/github/issues/Mani19492/chitrgupta-dashboard-design)](https://github.com/Mani19492/chitrgupta-dashboard-design/issues)
[![GitHub PRs](https://img.shields.io/github/issues-pr/Mani19492/chitrgupta-dashboard-design)](https://github.com/Mani19492/chitrgupta-dashboard-design/pulls)

A highly secure, dark-themed cyber intelligence and OSINT (Open Source Intelligence) investigation platform designed for Students, Law Enforcement, and Digital Forensic experts.

## 🛡️ Core Security Architecture

This platform enforces strict security protocols to handle sensitive OSINT queries:
- **MAC Address Binding**: Every account is permanently bound to a single registered device upon first login. Any unfamiliar device attempts are blocked until an Admin manually approves them.
- **Dual Authentication**: Login requires Email + Password credentials, instantly followed by a 6-digit SMS OTP verification (expires in 5 minutes).
- **Persistent Anti-Tamper Locks**: Critical profile configurations like Email, Phone, Role, and Level are permanently locked for the user after initial registration.
- **Zero-Trust Expiration**: A strict 5-minute inactivity timeout automatically flushes the session across all levels.
- **RESTRICTED View Operations**: Level 1 users cannot take screenshots (disabled via CSS selection and DevTools blockers) and are stripped of data export capabilities entirely.

## 👥 Access Control Levels

Access to intelligence modules is strictly governed by a tiered hierarchy:

- **Level 1 (Student/Basic)**: Access to essential Phone Intelligence (8 sub-modules) and Email Intelligence (3 sub-modules). No export capabilities. No Case ID assignments.
- **Level 2 (Advanced / Law Enforcement)**: Unlocks Vehicle Intelligence, Intel Modules (PAN, UPI, Telegram, Crypto), and intermediate Standalone modules (IP, IMEI, Family Info). Enables data export and optional Case ID tracking.
- **Level 3 (Full Access)**: Unlocks Corporate Intelligence (Advanced GST queries, DIN lookup) and exclusive Standalone tools (Aadhaar, Owner lookups). Full API key visibility and reporting suites.
- **Admin**: Complete system overview. Controls User registration approvals/rejections, MAC binding overrides, API Management, Access Control configurations, Credit Ledgers, and detailed Audit Logs.

## 🔍 Intelligence Modules

The platform interacts with over 16+ external API endpoints seamlessly:
- **Phone Intelligence**: Identity mapping, bank/UPI tracing, breach data, universal intel.
- **Email Intelligence**: Breach lookup, social profile mapping.
- **Vehicle Intelligence**: Owner history, Challan tracking, mobile binding.
- **Corporate Intelligence**: GST advanced details, PAN tracking, DIN queries.
- **Standalone OSINT**: Aadhaar verification, IP geolocation, IFSC tracing, CNIC/Pincode lookups.

## 💻 Tech Stack & UI

- **Frontend**: React + Vite, styled with Tailwind CSS in a deep `#0e0e0e` / `#141414` palette with custom `rgba` chart fills.
- **Aesthetic**: Custom "Glassmorphism" implementation utilizing extensive backdrop-filtering, layered drop-shadow elevations (`0 35px 60px`), and frosted glass panels.
- **Interactive Environment**: Powered by Three.js `FloatingLines` algorithms for a responsive, parallax-driven sweeping canvas background.
- **Animations**: Framer Motion for liquid-smooth routing, panel collapsing, and micro-hover states.
- **Icons**: Lucide React.
- **Backend Infrastructure (Upcoming)**: Migrating to Supabase (PostgreSQL, Edge Functions, Row Level Security, Twilio SMS integration).

## 🚀 Getting Started

**Prerequisites:**
- Node.js (v18+)
- npm or pnpm

```bash
# Clone the repository
git clone <repository_url>

# Install frontend dependencies
npm install

# Start the development server
npm run dev
```

Visit `http://localhost:5173` to explore the dashboard.

## 🤝 Community & Support

We welcome contributions and value your feedback! Here’s how you can get involved:

- **[Security Policy](.github/SECURITY.md)**: How to report security vulnerabilities.
- **[Code of Conduct](.github/CODE_OF_CONDUCT.md)**: Our standards for a welcoming community.
- **[Contributing Guidelines](.github/CONTRIBUTING.md)**: How to contribute to this project.
- **[Support](.github/SUPPORT.md)**: Where to find help and ask questions.

## 📝 License

Proprietary Software - Strictly Confidential. All rights reserved.
Refer to [LICENSE](LICENSE) (if available) or the [Contributing Guidelines](.github/CONTRIBUTING.md) for more details on participation.
