import type { Logger } from '@imapps/api-utils';
import { APIError } from '@imapps/api-utils/hono';
import type { ZodError } from 'zod';

import type { VisionCompletionOptions, VisionLlm } from '../../domain/EtsyListingCopyService/types';

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_LLM_MODEL = 'google/gemini-3.5-flash-lite';
const TEMPERATURE = 0.7;
// Reasoning tokens count against this, so it leaves room for a short think plus the JSON reply.
const MAX_TOKENS = 1500;
const TIMEOUT_MS = 45000;
const MAX_ATTEMPTS = 2;

type JsonExtraction = { value: unknown } | { issues: string };

interface ChatResponse {
    usage?: { cost?: number };
    choices?: Array<{ message?: { content?: string | null } }>;
    error?: { message?: string };
}

const extractJsonObject = (output: string): JsonExtraction => {
    const start = output.indexOf('{');
    const end = output.lastIndexOf('}');
    if (start === -1 || end <= start) return { issues: 'no JSON object found in the reply' };
    try {
        return { value: JSON.parse(output.slice(start, end + 1)) as unknown };
    } catch {
        return { issues: 'the JSON object was malformed' };
    }
};

const flattenZodIssues = (error: ZodError): string =>
    error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');

/** OpenRouter chat completions with images inline; validates the JSON reply and retries once with the issues. */
export class OpenRouterVisionClient implements VisionLlm {
    constructor(
        private readonly apiKey: string,
        private readonly logger?: Logger,
        private readonly model: string = DEFAULT_LLM_MODEL,
        private readonly appUrl?: string
    ) {}

    isConfigured(): boolean {
        return this.apiKey.length > 0;
    }

    async completeStructured<T>(opts: VisionCompletionOptions<T>): Promise<T> {
        if (!this.isConfigured()) {
            throw new APIError('AI generation is not configured', 503);
        }

        const started = Date.now();
        let lastIssues = '';
        let costUsd = 0;

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
            const prompt =
                attempt === 1
                    ? opts.prompt
                    : `${opts.prompt}\n\nYour previous reply failed validation: ${lastIssues}. Return only corrected JSON, no prose.`;

            const reply = await this.request(opts.system, prompt, opts.imageUrls);
            costUsd += reply.costUsd;
            const json = extractJsonObject(reply.output);
            if ('issues' in json) {
                lastIssues = json.issues;
                continue;
            }

            const parsed = opts.schema.safeParse(json.value);
            if (parsed.success) {
                this.log(opts.operation, attempt, started, 'ok', opts.imageUrls.length, costUsd);
                return parsed.data;
            }
            lastIssues = flattenZodIssues(parsed.error);
        }

        this.log(opts.operation, MAX_ATTEMPTS, started, 'invalid', opts.imageUrls.length, costUsd);
        throw new APIError(`AI output failed validation after ${MAX_ATTEMPTS} attempts: ${lastIssues}`, 502);
    }

    private async request(
        system: string,
        prompt: string,
        imageUrls: string[]
    ): Promise<{ output: string; costUsd: number }> {
        const body = {
            model: this.model,
            messages: [
                { role: 'system', content: system },
                {
                    role: 'user',
                    content:
                        imageUrls.length === 0
                            ? prompt
                            : [
                                  { type: 'text', text: prompt },
                                  ...imageUrls.map((url) => ({ type: 'image_url', image_url: { url } })),
                              ],
                },
            ],
            temperature: TEMPERATURE,
            max_tokens: MAX_TOKENS,
            // Some current models refuse `enabled: false`; low effort keeps reasoning from eating max_tokens.
            reasoning: { effort: 'low' },
            usage: { include: true },
        };

        let response: Response;
        try {
            response = await fetch(OPENROUTER_CHAT_URL, {
                method: 'POST',
                signal: AbortSignal.timeout(TIMEOUT_MS),
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${this.apiKey}`,
                    'X-Title': 'Jewellery Catalogue',
                    ...(this.appUrl ? { 'HTTP-Referer': this.appUrl } : {}),
                },
                body: JSON.stringify(body),
            });
        } catch (error) {
            throw new APIError(`OpenRouter request failed: ${(error as Error).message}`, 502);
        }

        const data = (await response.json().catch(() => ({}))) as ChatResponse;
        if (!response.ok || data.error) {
            const detail = (data.error?.message ?? response.statusText).slice(0, 200);
            throw new APIError(`OpenRouter error ${response.status}: ${detail}`, 502);
        }

        return { output: data.choices?.[0]?.message?.content ?? '', costUsd: data.usage?.cost ?? 0 };
    }

    private log(
        operation: string,
        attempts: number,
        started: number,
        outcome: 'ok' | 'invalid',
        images: number,
        costUsd: number
    ): void {
        this.logger?.info('llm call', {
            operation,
            model: this.model,
            attempts,
            latencyMs: Date.now() - started,
            outcome,
            images,
            costUsd,
        });
    }
}
