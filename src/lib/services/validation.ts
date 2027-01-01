import { z } from "zod";

export const bloodGroupSchema = z.enum([
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
]);

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export const registerSchema = z.object({
  role: z.enum(["donor", "patient", "hospital", "blood_bank"]),
  displayName: z.string().trim().min(2, "Enter your full name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(25),
  city: z.string().trim().min(2, "Enter your city or district.").max(80),
  locality: z.string().trim().max(100).optional(),
  consentAccepted: z.literal(true, {
    error: "Please accept the privacy and coordination consent.",
  }),
  // Optional donor fields
  bloodGroup: bloodGroupSchema.optional(),
  age: z.coerce.number().int().min(18).max(65).optional(),
  locationConsent: z.boolean().optional(),
  preferredContact: z.enum(["phone", "email", "sms"]).optional(),
  // Optional institution fields
  legalName: z.string().trim().min(2).max(160).optional(),
  registrationNumber: z.string().trim().min(3).max(80).optional(),
  address: z.string().trim().min(5).max(240).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  hours: z.string().trim().max(100).optional(),
  evidenceFileName: z.string().trim().max(180).optional(),
  evidenceBase64: z.string().max(7_000_000).optional(),
  evidenceMimeType: z.string().max(120).optional(),
});

export const bloodComponentSchema = z.enum([
  "whole_blood",
  "prbc",
  "ffp",
  "rdp",
  "sdp",
  "platelets",
  "cryoprecipitate",
  "other",
  "not_sure",
]);

export const createRequestSchema = z.object({
  requesterName: z.string().trim().min(2, "Enter requester name.").max(100),
  patientName: z.string().trim().min(2, "Enter patient name.").max(100).optional(),
  contactPhone: z.string().trim().min(7, "Enter a valid contact number.").max(25),
  hospitalName: z.string().trim().min(2, "Enter hospital name.").max(160),
  hospitalInstitutionId: z.string().trim().optional(),
  hospitalReferenceId: z.string().trim().max(80).optional(),
  locality: z.string().trim().min(2, "Enter locality.").max(120),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  bloodGroup: bloodGroupSchema.optional(),
  bloodGroupUnknown: z.boolean().optional(),
  bloodComponent: bloodComponentSchema.default("whole_blood"),
  bloodComponentOther: z.string().trim().max(120).optional(),
  unitsRequested: z.coerce.number().int().min(1).max(20),
  neededByDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  neededByTime: z.string().trim().max(20).optional(),
  urgency: z.enum(["routine", "scheduled", "urgent", "emergency", "critical"]),
  notes: z.string().trim().max(600).optional(),
  supportingDocFileName: z.string().trim().max(180).optional(),
  supportingDocBase64: z.string().max(7_000_000).optional(),
  supportingDocMimeType: z.string().max(120).optional(),
  customStage2Minutes: z.coerce.number().int().min(1).max(180).optional(),
  customStage3Minutes: z.coerce.number().int().min(2).max(360).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
  requestDuplicateReview: z.boolean().optional(),
});

export const stockUpdateSchema = z.object({
  bloodGroup: bloodGroupSchema,
  availableUnits: z.number().int().min(0).max(9999).nullable(),
  reservedUnits: z.number().int().min(0).max(9999),
  issuedUnits: z.number().int().min(0).max(9999),
  componentStocks: z
    .record(z.string(), z.number().int().min(0).max(9999).nullable())
    .optional(),
  expectedVersion: z.number().int().min(0),
});

export const createDonationSchema = z.object({
  donationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  donationType: z.enum([
    "whole_blood",
    "platelets",
    "plasma",
    "double_red_cells",
  ]),
  facilityName: z.string().trim().min(2, "Enter facility name.").max(160),
  institutionId: z.string().trim().optional(),
  location: z.string().trim().min(2, "Enter location.").max(160),
  evidenceFileName: z.string().trim().max(180).optional(),
  evidenceBase64: z.string().max(7_000_000).optional(),
  evidenceMimeType: z.string().max(120).optional(),
});

export const contactReportSchema = z.object({
  type: z.enum(["contact", "abuse", "duplicate_appeal", "stock_issue"]).default("contact"),
  reporterName: z.string().trim().min(2).max(100),
  reporterEmail: z.string().trim().email().max(160),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(10).max(2000),
  relatedEntityId: z.string().trim().max(100).optional(),
});
