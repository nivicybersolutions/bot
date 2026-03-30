export interface APIModule {
  id: string;
  name: string;
}

export interface APIDefinition {
  name: string;
  envKey: string;
  module: string;
  cost: number;
  status: "active" | "inactive" | "restricted";
  calls: number;
  successRate: number;
  mode?: string;
}

export const apiModules: APIModule[] = [
  { id: "phone-intelligence", name: "Phone Intelligence" },
  { id: "vehicle-intelligence", name: "Vehicle Intelligence" },
  { id: "intel-modules", name: "Intel Modules" },
  { id: "corporate-intelligence", name: "Corporate Intelligence" },
  { id: "email-intelligence", name: "Email Intelligence" },
  { id: "standalone", name: "Standalone" },
  { id: "admin-only", name: "Admin Only" },
];

export const fallbackModes = ["Search", "Lookup", "Verification", "Execution"];

export const moduleEndpoints: Record<string, string[]> = {
  "Phone Intelligence": [
    "Director Phone Number",
    "Mobile to Vehicle Details",
    "Mobile Breach Data Search",
    "Mobile to Bank Details",
    "Mobile to Multiple UPI Accounts",
    "Mobile Identity Advanced",
    "Mobile to LPG Details",
    "Mobile Universal Intelligence"
  ],
  "Vehicle Intelligence": [
    "Vehicle Details",
    "Vehicle Owner History",
    "Vehicle to Mobile Number"
  ],
  "Intel Modules": [
    "PAN Lookup",
    "UPI Investigation",
    "Telegram Investigation",
    "Crypto Investigation"
  ],
  "Corporate Intelligence": [
    "GST Details Advanced",
    "GST from PAN",
    "PAN to DIN"
  ],
  "Email Intelligence": [
    "Email to Social Profiles",
    "Email Breach Lookup",
    "Email Universal Intelligence"
  ]
};

export const initialApis: APIDefinition[] = [
  { name: "Phone API (Primary)", envKey: "PHONE_API_ENDPOINT", module: "Phone Intelligence", cost: 3, status: "active", calls: 12430, successRate: 98.5, mode: "Mobile Universal Intelligence" },
  { name: "Phone API (Backup)", envKey: "PHONE_BACKUP_ENDPOINT", module: "Phone Intelligence", cost: 3, status: "active", calls: 120, successRate: 99.8, mode: "Mobile Universal Intelligence" },
  { name: "Aadhaar API", envKey: "AADHAAR_API_ENDPOINT", module: "Standalone", cost: 10, status: "active", calls: 2340, successRate: 99.1, mode: "Verification" },
  { name: "Vehicle API", envKey: "VEHICLE_API_ENDPOINT", module: "Vehicle Intelligence", cost: 5, status: "active", calls: 5670, successRate: 97.2, mode: "Vehicle Details" },
  { name: "GST API", envKey: "GST_API_ENDPOINT", module: "Corporate Intelligence", cost: 8, status: "active", calls: 1890, successRate: 96.8, mode: "GST Details Advanced" },
  { name: "SMS Bomber API", envKey: "SMS_BOMBER_API_ENDPOINT", module: "Admin Only", cost: 0, status: "restricted", calls: 45, successRate: 100, mode: "Execution" },
  { name: "Telegram API", envKey: "TELEGRAM_INFO_API_ENDPOINT", module: "Intel Modules", cost: 6, status: "inactive", calls: 890, successRate: 94.5, mode: "Telegram Investigation" },
];
