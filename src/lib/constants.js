export const BRAND_TAGLINE = 'Discover Opportunities. Qualify Leads. Grow Businesses.';

export const AVAILABLE_MODELS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    badge: 'Fast',
    description: 'Google Gemini low-latency reasoning & daily intelligence tasks',
  },
  {
    id: 'gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    badge: 'Flagship',
    description: 'Google Gemini deep analysis, planning & complex synthesis',
  },
  {
    id: 'gpt-4o-mini',
    label: 'GPT-4o Mini',
    badge: 'Fast',
    description: 'Low-latency reasoning & daily intelligence tasks',
  },
  {
    id: 'gpt-4o',
    label: 'GPT-4o',
    badge: 'Balanced',
    description: 'High-accuracy synthesis, market analysis & research',
  },
  {
    id: 'gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    badge: 'Precision',
    description: 'Crisp instruction following & structured JSON output',
  },
  {
    id: 'gpt-4.1',
    label: 'GPT-4.1',
    badge: 'Flagship',
    description: 'Deep technical planning & multi-step workflows',
  },
  {
    id: 'o4-mini',
    label: 'o4-mini',
    badge: 'Reasoning',
    description: 'Step-by-step analytical problem solving',
  },
];

export const PROMPT_STARTERS = [
  {
    title: 'Plan a local lead research sprint',
    subtitle: 'Structure discovery criteria, filters & verification steps',
    prompt:
      'Design a structured B2B research plan to identify restaurants and cafes in Bengaluru that lack a modern, mobile-friendly website. Include verification signals, exclusion checks, and scoring criteria.',
  },
  {
    title: 'Build a 100-point lead scoring rubric',
    subtitle: 'Weight fit, website quality, intent & data confidence',
    prompt:
      'Create an actionable 100-point lead scoring rubric split across Business Fit (20), Website Quality (20), Digital Presence (15), Opportunity Potential (20), Buying Intent (15), and Data Confidence (10).',
  },
  {
    title: 'Website audit checklist for SMBs',
    subtitle: 'Spot conversion, mobile, HTTPS & SEO gaps',
    prompt:
      'Give me a practical website audit checklist for evaluating local healthcare clinics and professional services websites, highlighting high-ROI digital improvement opportunities.',
  },
  {
    title: 'Draft a compliant outreach sequence',
    subtitle: 'Personalized, evidence-backed B2B pitch template',
    prompt:
      'Draft a concise, non-pushy B2B outreach email and LinkedIn follow-up template grounded in verified website audit findings, respecting consent and privacy best practices.',
  },
];

export const INDUSTRY_OPTIONS = [
  'Software & SaaS',
  'Construction & Architecture',
  'Financial Services',
  'Healthcare & Biotech',
  'E-Commerce & Retail',
  'Consulting & Agency',
  'Manufacturing & Logistics',
  'Education & Research',
  'Other',
];

export const COMPANY_SIZE_OPTIONS = [
  '1-10 employees',
  '11-50 employees',
  '51-200 employees',
  '201-1000 employees',
  '1000+ employees',
];

export const COUNTRY_OPTIONS = [
  'United States',
  'India',
  'United Kingdom',
  'Canada',
  'Germany',
  'Australia',
  'Singapore',
  'United Arab Emirates',
  'Other',
];
