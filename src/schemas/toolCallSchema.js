import { z } from 'zod';

export const APPROVED_TOOL_NAMES = [
  'search_businesses',
  'search_web',
  'get_business_details',
  'analyze_website',
  'verify_business_data',
  'identify_opportunities',
  'calculate_lead_score',
  'search_conversation_memory',
  'save_conversation_memory',
  'generate_research_report',
];

export const ToolCallRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  conversationId: z.string().uuid().optional().nullable(),
  toolName: z.enum(APPROVED_TOOL_NAMES),
  arguments: z.record(z.string(), z.unknown()).default({}),
});

export const ToolArgumentsSchemas = {
  search_businesses: z.object({
    industry: z.string().trim().min(1).max(120),
    city: z.string().trim().max(120).optional(),
    country: z.string().trim().max(120).optional(),
    limit: z.number().int().min(1).max(100).default(20),
    websiteStatus: z.enum(['all', 'missing', 'outdated', 'verified']).default('all'),
  }),
  search_web: z.object({
    query: z.string().trim().min(2).max(400),
    limit: z.number().int().min(1).max(20).default(5),
  }),
  get_business_details: z.object({
    businessName: z.string().trim().min(1).max(200),
    city: z.string().trim().max(120).optional(),
    website: z.string().trim().url().optional(),
  }),
  analyze_website: z.object({
    url: z.string().trim().url(),
  }),
  verify_business_data: z.object({
    businessName: z.string().trim().min(1).max(200),
    website: z.string().trim().url().optional(),
    sourceUrls: z.array(z.string().url()).default([]),
  }),
  identify_opportunities: z.object({
    businessName: z.string().trim().min(1).max(200),
    auditFindings: z.record(z.string(), z.unknown()).default({}),
  }),
  calculate_lead_score: z.object({
    businessName: z.string().trim().min(1).max(200),
    businessFit: z.number().min(0).max(20).default(0),
    digitalPresenceGaps: z.number().min(0).max(20).default(0),
    websiteQuality: z.number().min(0).max(15).default(0),
    buyingIntent: z.number().min(0).max(20).default(0),
    serviceRelevance: z.number().min(0).max(15).default(0),
    contactAccessibility: z.number().min(0).max(10).default(0),
    evidence: z.array(z.string()).default([]),
  }),
  search_conversation_memory: z.object({
    query: z.string().trim().min(1).max(500),
    limit: z.number().int().min(1).max(20).default(5),
  }),
  save_conversation_memory: z.object({
    memoryType: z
      .enum(['short_term', 'long_term', 'semantic', 'preference', 'research_constraint'])
      .default('long_term'),
    content: z.string().trim().min(3).max(4000),
    confidence: z.number().min(0).max(1).default(0.85),
  }),
  generate_research_report: z.object({
    title: z.string().trim().min(3).max(200),
    objective: z.string().trim().min(3).max(500),
    findings: z.array(z.record(z.string(), z.unknown())).default([]),
    sources: z.array(z.string().url()).default([]),
  }),
};

export function validateToolCall(toolName, rawArgs) {
  if (!APPROVED_TOOL_NAMES.includes(toolName)) {
    return { ok: false, error: `Tool "${toolName}" is not in the approved BILDIT tool registry.` };
  }
  const schema = ToolArgumentsSchemas[toolName];
  const parsed = schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.') || 'arg'}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: parsed.data };
}
