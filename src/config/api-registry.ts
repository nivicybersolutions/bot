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
  // EXECUTION ENGINE FIELDS
  method?: "GET" | "POST" | "PUT" | "DELETE";
  url?: string; // Full URL or template
  headers?: string; // JSON String
  bodyTemplate?: string; // JSON String template
  /**
   * JSON string representing the output mapping.
   * Format: { "frontendFieldName": "api.response.dot.notation.path" }
   * Example: { "userName": "data.user.profile.name" }
   */
  responseMapping?: string; 
  authType?: "apiKey" | "bearer" | "none" | "custom";
  timeout?: number;
  redact?: boolean; // If true, sensitive input should be redacted from logs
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
    "Mobile to Multiple UPI",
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
  ],
  "Standalone": [
    "IP Intelligence",
    "Aadhaar Verification",
    "WHOIS Lookup",
    "Social Media Search"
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
    url: "https://ip-to-location4.p.rapidapi.com/iplocation?ip={{input}}",
    headers: JSON.stringify({
      "x-rapidapi-key": "{{API_KEY}}",
      "x-rapidapi-host": "ip-to-location4.p.rapidapi.com"
    }, null, 2),
    authType: "apiKey",
    responseMapping: JSON.stringify({
      "ip": "ip",
      "city": "location.city",
      "country": "location.country_name"
    }, null, 2)
  },
  { 
    name: "Phone Intel Node", 
    envKey: "PHONE_INTEL_KEY", 
    module: "Phone Intelligence", 
    cost: 3, 
    status: "active", 
    calls: 120, 
    successRate: 99.8, 
    mode: "Director Phone Number",
    method: "GET",
    url: "https://zephrexdigital.site/api?key={{API_KEY}}&type=PHONE&term={{input}}",
    headers: JSON.stringify({
      "Content-Type": "application/json"
    }),
    bodyTemplate: "",
    authType: "none"
  },

  { 
    name: "Aadhaar System", 
    envKey: "AADHAAR_KEY", 
    module: "Standalone", 
    cost: 10, 
    status: "active", 
    calls: 2340, 
    successRate: 99.1, 
    mode: "Verification", 
    method: "POST", 
    url: "https://verify.gov.in/aadhaar",
    bodyTemplate: JSON.stringify({ "uid": "{{input}}" }),
    authType: "none",
    redact: true
  },
  { 
    name: "Vehicle Registry", 
    envKey: "VEHICLE_KEY", 
    module: "Vehicle Intelligence", 
    cost: 5, 
    status: "active", 
    calls: 5670, 
    successRate: 97.2, 
    mode: "Vehicle Details", 
    method: "GET", 
    url: "https://vahan.nic.in/api/v1/search?reg={{input}}",
    authType: "none"
  },
  { 
    name: "GST Validator", 
    envKey: "GST_KEY", 
    module: "Corporate Intelligence", 
    cost: 8, 
    status: "active", 
    calls: 1890, 
    successRate: 96.8, 
    mode: "GST Details Advanced", 
    method: "POST", 
    url: "https://gst.gov.in/api/validate", 
    bodyTemplate: JSON.stringify({ "gstin": "{{input}}" }),
    authType: "none"
  }
];

export const moduleCosts: Record<string, number> = {
  // PHONE INTELLIGENCE
  "Director Phone Number": 3,
  "Mobile to Vehicle Details": 5,
  "Mobile Breach Data Search": 4,
  "Mobile to Bank Details": 6,
  "Mobile to Multiple UPI": 5,
  "Mobile Identity Advanced": 8,
  "Mobile to LPG Details": 3,
  "Mobile Universal Intelligence": 10,
  // VEHICLE INTELLIGENCE
  "Vehicle Details": 5,
  "Vehicle Owner History": 7,
  "Vehicle to Mobile Number": 10,
  // EMAIL INTELLIGENCE
  "Email to Social Profiles": 5,
  "Email Breach Lookup": 4,
  "Email Universal Intelligence": 10,
  // CORPORATE INTELLIGENCE
  "GST Details Advanced": 8,
  "GST from PAN": 5,
  "PAN to DIN": 5,
  // STANDALONE
  "IP Intelligence": 5,
  "Aadhaar Verification": 10,
  "WHOIS Lookup": 3,
  "Social Media Search": 5
};
