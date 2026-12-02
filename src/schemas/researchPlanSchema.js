import { z } from 'zod';

export const ResearchLocationSchema = z.object({
  city: z.string().trim().min(1).max(120).optional(),
  state: z.string().trim().max(120).optional(),
  country: z.string().trim().min(1).max(120).optional(),
});

export const ResearchPlanSchema = z.object({
  intent: z.enum([
    'business_lead_generation',
    'website_audit',
    'market_intelligence',
    'competitor_analysis',
    'general_research',
  ]),
  objective: z.string().trim().min(3).max(500).optional(),
  industry: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1))]),
  location: ResearchLocationSchema.default({}),
  target_quantity: z.number().int().min(1).max(500).default(25),
  services: z.array(z.string().trim().min(1)).default([]),
  filters: z
    .union([
      z.array(z.string().trim()),
      z.object({
        website_status: z.array(z.string()).optional(),
        company_size: z.array(z.string()).optional(),
        digital_presence: z.string().optional(),
      }),
    ])
    .default([]),
  research_steps: z.array(z.string().trim().min(1)).min(1).max(12),
  requires_confirmation: z.boolean().default(true),
  clarifying_questions: z.array(z.string().trim()).default([]),
});

export function validateResearchPlan(rawPlan) {
  return ResearchPlanSchema.safeParse(rawPlan);
}
