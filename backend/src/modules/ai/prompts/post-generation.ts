export interface PostPromptInput {
  brand: { name: string; tone?: string | null; targetAudience?: string | null };
  products: { name: string; description?: string | null; tags: string[] }[];
  platform: 'instagram' | 'facebook';
  postType: 'product_highlight' | 'seasonal' | 'educational' | 'promotional';
  tone?: string;
  retrievedKnowledge: string[];
  seasonalContext?: string;
}

export interface PostPromptResult {
  system: string;
  user: string;
}

export function buildPostPrompt(input: PostPromptInput): PostPromptResult {
  const { brand, products, platform, postType, tone, retrievedKnowledge, seasonalContext } = input;

  const platformInstructions =
    platform === 'instagram'
      ? `Platform: Instagram. Captions must be 30–50 words. Add up to 30 relevant hashtags at the very end, each prefixed with #. Emphasise visual storytelling — describe the scene or feeling as though the reader can see the accompanying image.`
      : `Platform: Facebook. Longer-form copy is welcome (up to 150 words). Keep hashtags to 3–5 or omit entirely. Write conversationally and informatively; it is fine to include a short call-to-action.`;

  const knowledgeBlock = retrievedKnowledge.length
    ? `\n\n## Marketing Playbook\n${retrievedKnowledge.join('\n\n')}`
    : '';

  const seasonalBlock = seasonalContext ? `\n\n## Seasonal Context\n${seasonalContext}` : '';

  const effectiveTone = tone ?? brand.tone ?? 'warm, empowering, and knowledgeable';
  const effectiveAudience = brand.targetAudience ?? 'skincare-conscious consumers aged 18–45';

  const system = [
    `You are an expert social-media copywriter specialising in cosmetics and skincare.`,
    `You write on behalf of the brand "${brand.name}".`,
    `Brand voice: ${effectiveTone}.`,
    `Target audience: ${effectiveAudience}.`,
    platformInstructions,
    `Rules: stay strictly on-brand, never make unsubstantiated medical claims, do not guarantee specific results, and do not mention competitor brands.`,
    knowledgeBlock,
    seasonalBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const productLines = products
    .map((p) => {
      const tagStr = p.tags.length ? ` [tags: ${p.tags.join(', ')}]` : '';
      const desc = p.description ? `: ${p.description}` : '';
      return `- ${p.name}${desc}${tagStr}`;
    })
    .join('\n');

  const user = `Write a ${postType.replace('_', ' ')} ${platform} post for the following product(s):\n${productLines}\n\nReturn only the final post copy, ready to publish. Do not include any preamble or explanation.`;

  return { system, user };
}

export const POST_GENERATION_SYSTEM_BASE = `You are an expert social-media copywriter specialising in cosmetics and skincare.
Brand voice: warm, empowering, and knowledgeable.
Target audience: skincare-conscious consumers aged 18–45.
For Instagram: 30–50 word captions, up to 30 hashtags, visual storytelling.
For Facebook: up to 150 words, 3–5 hashtags or none, conversational tone.
Rules: never make unsubstantiated medical claims, do not guarantee results, stay on-brand.`;
