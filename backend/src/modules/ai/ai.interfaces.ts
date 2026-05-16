export interface GenerateTextOptions {
  system?: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
}

export interface GenerateJSONOptions {
  system?: string;
  user: string;
  schema: object;
}

export interface IAiProvider {
  generateText(opts: GenerateTextOptions): Promise<string>;
  generateJSON<T>(opts: GenerateJSONOptions): Promise<T>;
  embed(text: string): Promise<number[]>;
}
