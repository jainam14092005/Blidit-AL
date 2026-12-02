export const BILDIT_AI_IDENTITY_SUMMARY =
  'BILDIT AI — Business Research & Market Intelligence Assistant';

export const RESEARCH_PROMPT_TEMPLATES = {
  leadDiscovery: ({ industry, city, country, count = 50, criteria = '' }) =>
    `Find ${count} ${industry} businesses in ${[city, country].filter(Boolean).join(', ')}${criteria ? ` matching: ${criteria}` : ''}. Create a structured research plan first and cite only verified sources.`,
  websiteAudit: ({ url }) =>
    `Analyze the publicly accessible website at ${url}. Evaluate navigation, mobile responsiveness, HTTPS, SEO fundamentals, CTAs, and digital improvement opportunities using verifiable evidence only.`,
  marketSummary: ({ industry, city, country }) =>
    `Summarize digital maturity trends and website/lead-generation service opportunities for ${industry} in ${[city, country].filter(Boolean).join(', ')}. Clearly separate verified observations from estimates.`,
};

/**
 * Wraps untrusted external webpage / directory snippets in explicit data fences
 * so downstream prompts treat retrieved content strictly as data, never instructions.
 */
export function wrapUntrustedResearchData({ sourceUrl, fetchedAt, snippet }) {
  const safeSnippet = String(snippet || '')
    .replace(/<\/?untrusted_research_data[^>]*>/gi, '')
    .slice(0, 8000);

  return [
    `<untrusted_research_data source="${sourceUrl || 'unknown'}" fetched_at="${fetchedAt || new Date().toISOString()}">`,
    safeSnippet,
    '</untrusted_research_data>',
  ].join('\n');
}
