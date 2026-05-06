// ─── MODULES_DATA ───────────────────────────────────────────────────────────
// Single source of truth for the static module baseline.
// Kept in a separate non-component file so Vite Fast Refresh works correctly
// on LevelAccessControl.tsx (HMR breaks when a component file exports
// non-component values like this array).

export interface SubModule {
  id: string;
  name: string;
}

export interface Module {
  id: string;
  iconName: string;
  title: string;
  desc: string;
  subModules: SubModule[];
}

export const MODULES_DATA: Module[] = [
  {
    id: "phone",
    iconName: "Phone",
    title: "Phone Intelligence",
    desc: "Access to CDRs, Tower Dumps, and Subscriber Intel",
    subModules: [
      { id: "phone_director-phone", name: "Director Phone Number" },
      { id: "phone_vehicle-details", name: "Mobile to Vehicle Details" },
      { id: "phone_breach-data", name: "Mobile Breach Data Search" },
      { id: "phone_bank-details", name: "Mobile to Bank Details" },
      { id: "phone_upi-accounts", name: "Mobile to Multiple UPI Accounts" },
      { id: "phone_identity-advanced", name: "Mobile Identity Advanced" },
      { id: "phone_lpg-details", name: "Mobile to LPG Details" },
      { id: "phone_universal-intel", name: "Mobile Universal Intelligence" },
    ],
  },
  {
    id: "email",
    iconName: "Mail",
    title: "Email Intelligence",
    desc: "Access to Email Tracing and IP lookups",
    subModules: [
      { id: "email_social-profiles", name: "Email to Social Profiles" },
      { id: "email_breach-lookup", name: "Email Breach Lookup" },
      { id: "email_universal-intel", name: "Email Universal Intelligence" },
    ],
  },
  {
    id: "vehicle",
    iconName: "Car",
    title: "Vehicle Intelligence",
    desc: "Access to Vehicle Ownership and History",
    subModules: [
      { id: "vehicle_vehicle-details", name: "Vehicle Details" },
      { id: "vehicle_owner-history", name: "Vehicle Owner History" },
      { id: "vehicle_vehicle-to-mobile", name: "Vehicle to Mobile Number" },
    ],
  },
  {
    id: "corporate",
    iconName: "Building2",
    title: "Corporate Intelligence",
    desc: "Access to Company and GST Records",
    subModules: [
      { id: "corporate_gst-advanced", name: "GST Details Advanced" },
      { id: "corporate_gst-from-pan", name: "GST from PAN" },
      { id: "corporate_pan-to-din", name: "PAN to DIN" },
    ],
  },
  {
    id: "modules",
    iconName: "Cpu",
    title: "Intel Modules",
    desc: "Access to specialized investigative tools",
    subModules: [
      { id: "modules_pan-lookup", name: "PAN Lookup" },
      { id: "modules_upi-investigation", name: "UPI Investigation" },
      { id: "modules_telegram", name: "Telegram Investigation" },
      { id: "modules_crypto", name: "Crypto Investigation" },
    ],
  },
  {
    id: "standalone",
    iconName: "Box",
    title: "Standalone Modules",
    desc: "Bypass typical dependencies and run ad-hoc scripts",
    subModules: [
      { id: "standalone_aadhaar", name: "Aadhaar Card Lookup" },
      { id: "standalone_family-member", name: "Family Member Details" },
      { id: "standalone_ifsc", name: "IFSC Code Details" },
      { id: "standalone_ip-geolocation", name: "IP Address Geolocation" },
      { id: "standalone_imei", name: "IMEI Number Info" },
      { id: "standalone_owner-mobile", name: "Check Owner Mobile Number" },
      { id: "standalone_mobile-owner", name: "Mobile Number Owner Info" },
      { id: "standalone_gst-details", name: "GST Number Details" },
      { id: "standalone_pincode", name: "Pincode Lookup" },
      { id: "standalone_cnic", name: "CNIC Lookup" },
    ],
  },
];
