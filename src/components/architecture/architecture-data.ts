export type FlowStep = { label: string; sub?: string; variant?: "default" | "success" | "warn" | "danger" | "accent" | "admin" };

export const ROLES = [
  { id: "L1", name: "Standard Protected", color: "from-cyan-500/20 to-blue-600/10", border: "border-cyan-500/40" },
  { id: "L2", name: "Enhanced Protected", color: "from-blue-500/20 to-indigo-600/10", border: "border-blue-500/40" },
  { id: "L3", name: "High Protected", color: "from-indigo-500/20 to-purple-600/10", border: "border-indigo-500/40" },
  { id: "L3+", name: "Administrative Access", color: "from-purple-500/20 to-violet-600/10", border: "border-purple-500/40" },
];

export const LAYER_STACK = [
  {
    id: "client",
    title: "Client Layer",
    icon: "Monitor",
    items: ["Web App", "Admin Dashboard", "Analyst Dashboard", "Mobile Responsive UI", "Secure User Portal"],
    color: "cyan",
  },
  {
    id: "auth",
    title: "Authentication & Security",
    icon: "Shield",
    items: ["Email/Password", "CAPTCHA", "MFA", "Device Trust", "RBAC", "Audit Logging", "Geo/IP Monitoring", "Rate Limiting"],
    color: "blue",
  },
  {
    id: "backend",
    title: "Backend Services",
    icon: "Server",
    items: ["API Gateway", "Auth Service", "Device Trust Service", "MFA Service", "Credit Service", "Audit Service", "Admin Moderation"],
    color: "indigo",
  },
  {
    id: "data",
    title: "Database & Storage",
    icon: "Database",
    items: ["Supabase PostgreSQL", "Redis Cache", "Device Registry", "Session Store", "Audit Logs", "Search History"],
    color: "purple",
  },
  {
    id: "external",
    title: "External Services",
    icon: "Cloud",
    items: ["Microsoft Authenticator", "CAPTCHA Service", "Email Service", "Analytics", "Monitoring"],
    color: "violet",
  },
  {
    id: "monitoring",
    title: "Monitoring & Analytics",
    icon: "Activity",
    items: ["Login Monitoring", "Device Monitoring", "Security Alerts", "API Monitoring", "Risk Detection"],
    color: "fuchsia",
  },
  {
    id: "security",
    title: "Security Layer",
    icon: "Lock",
    items: ["HTTPS/TLS", "AES-256 Encryption", "JWT Auth", "Zero Trust", "Role Isolation", "Audit Trails"],
    color: "pink",
  },
  {
    id: "infra",
    title: "Infrastructure",
    icon: "Boxes",
    items: ["Kubernetes", "Docker", "CDN", "Load Balancer", "Auto Scaling", "Disaster Recovery"],
    color: "sky",
  },
];

export const AUTH_FLOW_STANDARD: FlowStep[] = [
  { label: "Email" },
  { label: "Password" },
  { label: "CAPTCHA" },
  { label: "Device Verification" },
  { label: "Microsoft Authenticator", sub: "TOTP MFA" },
  { label: "Access Granted", variant: "success" },
];

export const AUTH_FLOW_ADMIN: FlowStep[] = [
  { label: "Email" },
  { label: "Password" },
  { label: "CAPTCHA" },
  { label: "Microsoft Authenticator", sub: "Strict MFA" },
  { label: "Access Granted", variant: "success" },
];

export const REGISTRATION_SELF: FlowStep[] = [
  { label: "Registration Request" },
  { label: "Pending Approval", variant: "warn" },
  { label: "Admin Review" },
  { label: "Admin Approval", variant: "accent" },
  { label: "Account Creation" },
  { label: "First Login" },
  { label: "Device Binding" },
  { label: "MFA Setup" },
  { label: "Active Account", variant: "success" },
];

export const REGISTRATION_ADMIN: FlowStep[] = [
  { label: "Admin Creates User" },
  { label: "Temporary Password" },
  { label: "First Login" },
  { label: "Password Reset" },
  { label: "Device Binding" },
  { label: "MFA Setup" },
  { label: "Active Account", variant: "success" },
];

export const DEVICE_FIRST_LOGIN: FlowStep[] = [
  { label: "Email" },
  { label: "Password" },
  { label: "CAPTCHA" },
  { label: "Microsoft Authenticator" },
  { label: "Bind Device", variant: "accent" },
  { label: "Access Granted", variant: "success" },
];

export const DEVICE_RETURNING: FlowStep[] = [
  { label: "Email" },
  { label: "Password" },
  { label: "CAPTCHA" },
  { label: "Device Verified", variant: "success" },
  { label: "Microsoft Authenticator" },
  { label: "Access Granted", variant: "success" },
];

export const DEVICE_NEW: FlowStep[] = [
  { label: "Email" },
  { label: "Password" },
  { label: "CAPTCHA" },
  { label: "Microsoft Authenticator" },
  { label: "New Device Detected", variant: "warn" },
  { label: "Access Restricted", variant: "danger" },
  { label: "Rebind Request → Admin", variant: "accent" },
];

export const MFA_SETUP: FlowStep[] = [
  { label: "Generate TOTP Secret", sub: "Backend" },
  { label: "Generate QR Code" },
  { label: "Store Encrypted Secret", sub: "AES-256" },
  { label: "Scan QR in Authenticator", sub: "User" },
  { label: "Enter 6-Digit Code" },
  { label: "mfa_enabled = true", variant: "success" },
];

export const REBIND_ADMIN: FlowStep[] = [
  { label: "Review Previous Device" },
  { label: "New Fingerprint Analysis" },
  { label: "IP / Browser / Timestamp" },
  { label: "Risk Score Calculation" },
  { label: "Approve or Reject", variant: "accent" },
  { label: "Device Trusted", variant: "success" },
];

export const BACKEND_SERVICES = [
  "API Gateway",
  "Auth Service",
  "User Service",
  "Device Trust Service",
  "MFA Verification Service",
  "Notification Service",
  "Search Service",
  "Credit Service",
  "Audit Logging Service",
  "Admin Moderation Service",
  "Analytics Service",
];

export const DB_TABLES = [
  { name: "profiles", fields: ["mfa_enabled", "totp_secret (encrypted)", "recovery_codes"] },
  { name: "devices", fields: ["fingerprint_hash", "device_token", "browser", "os", "ip_address", "trusted", "last_seen"] },
  { name: "sessions", fields: ["device_id", "expires_at", "revoked"] },
  { name: "mfa_reset_requests", fields: ["reason", "reviewed_by", "reviewed_at"] },
  { name: "unbinding_requests", fields: ["old_device_id", "new_device_fingerprint", "request_ip", "risk_score"] },
];

export const RATE_LIMITS = [
  { endpoint: "Login", limit: "5 / minute" },
  { endpoint: "MFA Verification", limit: "5 / minute" },
  { endpoint: "Password Reset", limit: "3 / hour" },
  { endpoint: "Device Rebind", limit: "2 / day" },
];

export const AUDIT_EVENTS = [
  "Login Success",
  "Login Failure",
  "Device Mismatch",
  "MFA Reset",
  "Role Changes",
  "Admin Actions",
  "Device Rebind Approvals",
  "Session Revocations",
];

export const NAV_SECTIONS = [
  { id: "hero", label: "Overview" },
  { id: "layers", label: "System Layers" },
  { id: "auth", label: "Authentication" },
  { id: "registration", label: "Registration" },
  { id: "device", label: "Device Trust" },
  { id: "mfa", label: "MFA" },
  { id: "rebind", label: "Device Rebind" },
  { id: "backend", label: "API Orchestration" },
  { id: "database", label: "Database" },
  { id: "security", label: "Security" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "monitoring", label: "Monitoring" },
  { id: "future", label: "Roadmap" },
];
