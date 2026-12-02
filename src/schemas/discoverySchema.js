import { z } from 'zod';

export const BUSINESS_PROVIDER_IDS = ['google_places', 'licensed_api', 'csv_import'];

export const WEBSITE_STATUS_FILTERS = ['all', 'missing', 'outdated', 'has_website'];

export const discoverySearchFilterSchema = z
  .object({
    query: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(1, 'City is required').max(120),
    country: z.string().trim().min(1, 'Country is required').max(120).default('India'),
    industry: z.string().trim().max(120).optional().default(''),
    radiusKm: z.coerce.number().min(1).max(100).default(15),
    minRating: z.coerce.number().min(0).max(5).optional(),
    maxResults: z.coerce.number().int().min(1).max(60).default(20),
    websiteFilter: z.enum(WEBSITE_STATUS_FILTERS).default('all'),
    providerId: z.enum(['google_places', 'licensed_api']).default('google_places'),
    pageToken: z.string().optional(),
  })
  .refine(
    (val) => Boolean(val.query?.trim() || val.industry?.trim()),
    { message: 'Provide either a search keyword or an industry.', path: ['query'] },
  );

export const scoringWeightsSchema = z
  .object({
    digital_gap: z.coerce.number().min(0).max(100),
    business_fit: z.coerce.number().min(0).max(100),
    growth_signal: z.coerce.number().min(0).max(100),
    contactability: z.coerce.number().min(0).max(100),
    data_confidence: z.coerce.number().min(0).max(100),
  })
  .refine(
    (w) =>
      w.digital_gap + w.business_fit + w.growth_signal + w.contactability + w.data_confidence ===
      100,
    { message: 'Scoring factor weights must sum to 100.' },
  );

export const csvBusinessRowSchema = z.object({
  name: z.string().trim().min(1, 'Business name is required').max(240),
  category: z.string().trim().max(120).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(120).optional().default(''),
  country: z.string().trim().max(120).optional().default(''),
  website: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => v || null),
  email: z
    .string()
    .trim()
    .email('Invalid email')
    .optional()
    .or(z.literal(''))
    .transform((v) => v || null),
});
