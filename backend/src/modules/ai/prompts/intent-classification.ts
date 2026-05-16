export type MessageIntent =
  | 'product_inquiry'
  | 'order_status'
  | 'complaint'
  | 'compliment'
  | 'general_question'
  | 'purchase_intent'
  | 'other';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface IntentPromptInput {
  messageText: string;
  conversationHistory: ConversationTurn[];
}

export interface IntentClassification {
  intent: MessageIntent;
  confidence: number;
  requiresEscalation: boolean;
  escalationReason?: string;
}

export interface IntentPromptResult {
  system: string;
  user: string;
  jsonSchema: object;
}

export const INTENT_JSON_SCHEMA: object = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: [
        'product_inquiry',
        'order_status',
        'complaint',
        'compliment',
        'general_question',
        'purchase_intent',
        'other',
      ],
      description: 'The primary intent of the customer message.',
    },
    confidence: {
      type: 'number',
      minimum: 0,
      maximum: 1,
      description: 'Confidence score between 0 and 1.',
    },
    requiresEscalation: {
      type: 'boolean',
      description: 'True if a human agent should review this message.',
    },
    escalationReason: {
      type: 'string',
      description: 'Required when requiresEscalation is true. Brief explanation.',
    },
  },
  required: ['intent', 'confidence', 'requiresEscalation'],
  additionalProperties: false,
};

export function buildIntentPrompt(input: IntentPromptInput): IntentPromptResult {
  const { messageText, conversationHistory } = input;

  const system = `You are an intent-classification engine for a business's customer-support inbox.

Your job is to read an incoming customer message and classify its primary intent into exactly one of these categories:
- product_inquiry    — questions about a product or service (details, availability, usage, pricing)
- order_status       — questions about an existing order, shipping, tracking, or delivery
- complaint          — expressions of dissatisfaction, reports of problems, or bad experiences
- compliment         — praise, positive feedback, or testimonials
- general_question   — questions that do not fit the above (e.g. business hours, location, policies)
- purchase_intent    — clear signals that the customer wants to buy (e.g. "how do I order", "price of X")
- other              — anything that does not fit any category above

Escalation rules — set requiresEscalation: true if any of the following apply:
- The customer reports a health concern, injury, or safety issue
- The message contains threats, profanity, or abusive language
- The message references legal action or regulatory complaints
- Confidence is below 0.5 and the message is sensitive (complaint / order_status)

Respond ONLY with valid JSON matching the provided schema. Do not add commentary.`;

  const historyBlock =
    conversationHistory.length > 0
      ? conversationHistory
          .slice(-6) // last 3 turns for context
          .map((t) => `${t.role === 'user' ? 'Customer' : 'Agent'}: ${t.content}`)
          .join('\n')
      : null;

  const user = historyBlock
    ? `Conversation so far:\n${historyBlock}\n\nNew message to classify:\n"${messageText}"`
    : `Classify this customer message:\n"${messageText}"`;

  return { system, user, jsonSchema: INTENT_JSON_SCHEMA };
}

export const INTENT_CLASSIFICATION_SYSTEM_BASE = `You are an intent-classification engine for a cosmetics and skincare brand's customer-support inbox.
Classify incoming messages into: product_inquiry, order_status, complaint, compliment, general_question, purchase_intent, or other.
Flag for escalation if: medical reactions reported, threats/profanity present, legal action mentioned, or low confidence on sensitive messages.
Respond only with valid JSON.`;
