import { MessageIntent, ConversationTurn } from './intent-classification';

export interface ReplyPromptInput {
  messageText: string;
  intent: MessageIntent | string;
  brand?: { name: string; tone?: string | null } | null;
  retrievedKnowledge: string[];
  businessInfo: string;
  conversationHistory: ConversationTurn[];
}

export interface GeneratedReply {
  reply: string;
  confidence: number;
  suggestedAction: 'send' | 'escalate';
  reasoning: string;
}

export interface ReplyPromptResult {
  system: string;
  user: string;
  jsonSchema: object;
}

export const REPLY_JSON_SCHEMA: object = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'The complete reply message to send to the customer.',
    },
    confidence: {
      type: 'number',
      minimum: 0,
      maximum: 1,
      description: 'Confidence that this reply is accurate and appropriate.',
    },
    suggestedAction: {
      type: 'string',
      enum: ['send', 'escalate'],
      description: '"send" if the reply is ready to deliver; "escalate" if a human should review first.',
    },
    reasoning: {
      type: 'string',
      description: 'Brief internal explanation of why this reply was chosen.',
    },
  },
  required: ['reply', 'confidence', 'suggestedAction', 'reasoning'],
  additionalProperties: false,
};

export function buildReplyPrompt(input: ReplyPromptInput): ReplyPromptResult {
  const { messageText, intent, brand, retrievedKnowledge, businessInfo, conversationHistory } = input;

  const brandName = brand?.name ?? 'our brand';
  const brandTone = brand?.tone ?? 'warm, helpful, and professional';

  const knowledgeBlock = retrievedKnowledge.length
    ? `\n\n## Relevant Knowledge Base\n${retrievedKnowledge.join('\n\n')}`
    : '';

  const system = `You are a customer-support agent for "${brandName}".
Tone: ${brandTone}.
${businessInfo ? `\nBusiness context:\n${businessInfo}` : ''}

Hard rules — you MUST follow these without exception:
1. Never promise a refund, exchange, or replacement unless the business context explicitly authorises it.
2. If you cannot answer confidently, set suggestedAction to "escalate" and explain why in the reasoning field.
3. Keep replies warm, concise, and human — avoid robotic or overly formal language.
4. Do not mention competitor brands.

Set suggestedAction to "escalate" if:
- The query involves legal, regulatory, or complaint-escalation language
- Confidence is below 0.6
- The intent is "complaint" and the issue cannot be resolved with available information${knowledgeBlock}

Respond ONLY with valid JSON matching the provided schema.`;

  const historyBlock =
    conversationHistory.length > 0
      ? conversationHistory
          .slice(-6)
          .map((t) => `${t.role === 'user' ? 'Customer' : 'Agent'}: ${t.content}`)
          .join('\n') + '\n'
      : '';

  const user = `${historyBlock}Customer message (intent: ${intent}):\n"${messageText}"\n\nWrite a reply and decide whether to send or escalate.`;

  return { system, user, jsonSchema: REPLY_JSON_SCHEMA };
}

export const REPLY_GENERATION_SYSTEM_BASE = `You are a customer-support agent for a cosmetics and skincare brand.
Tone: warm, helpful, and professional.
Rules: never promise refunds without authorisation, never give medical advice, recommend a healthcare professional for reactions, escalate when unsure.
Respond only with valid JSON.`;
