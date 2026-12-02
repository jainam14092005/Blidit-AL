// Configurable 0-100 lead scoring weights & qualification tiers (Section 14)

export const DEFAULT_SCORING_WEIGHTS = {
  digital_gap: 30,
  business_fit: 20,
  growth_signal: 20,
  contactability: 15,
  data_confidence: 15,
};

export const DEFAULT_SERVICE_DEAL_VALUES = {
  website_redesign: 45000,
  seo_optimization: 25000,
  local_marketing: 30000,
  custom_software: 120000,
};

export const LEAD_PIPELINE_STAGES = [
  'new',
  'qualified',
  'contacted',
  'proposal',
  'won',
  'lost',
  'archived',
];

export function getQualificationTier(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return 'cold';
  }
  const n = Number(score);
  if (n >= 80) return 'hot';
  if (n >= 60) return 'warm';
  if (n >= 40) return 'cold';
  return 'poor_fit';
}
