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
  // NEW TECHNICAL PROTOCOL FIELDS
  method?: string;
  hostname?: string;
  port?: number | string;
  path?: string;
  headers?: string; // JSON String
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
  { 
    name: "RapidAPI (Primary)", 
    envKey: "RAPIDAPI_IP_LOCATION", 
    module: "Standalone", 
    cost: 5, 
    status: "active", 
    calls: 12430, 
    successRate: 98.5, 
    mode: "Lookup",
    method: "GET",
    hostname: "ip-to-location4.p.rapidapi.com",
    path: "/iplocation",
    headers: JSON.stringify({
      "x-rapidapi-key": "e604a532...1966237",
      "x-rapidapi-host": "ip-to-location4.p.rapidapi.com"
    }, null, 2)
  },
  { name: "Phone API (Backup)", envKey: "PHONE_BACKUP_ENDPOINT", module: "Phone Intelligence", cost: 3, status: "active", calls: 120, successRate: 99.8, mode: "Mobile Universal Intelligence" },
  { name: "Aadhaar API", envKey: "AADHAAR_API_ENDPOINT", module: "Standalone", cost: 10, status: "active", calls: 2340, successRate: 99.1, mode: "Verification" },
  { name: "Vehicle API", envKey: "VEHICLE_API_ENDPOINT", module: "Vehicle Intelligence", cost: 5, status: "active", calls: 5670, successRate: 97.2, mode: "Vehicle Details" },
  { name: "GST API", envKey: "GST_API_ENDPOINT", module: "Corporate Intelligence", cost: 8, status: "active", calls: 1890, successRate: 96.8, mode: "GST Details Advanced" },
];
