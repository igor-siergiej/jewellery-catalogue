import { afterEach, describe, expect, it } from 'bun:test';

import { z } from 'zod';

import { OpenRouterVisionClient } from './index';

const originalFetch = globalThis.fetch;
const okResponse = (content: string | null) =>
    new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { cost: 0.001 } }), { status: 200 });
const schema = z.object({ title: z.string() });

type Captured = { url: string; headers: Headers; body: Record<string, any> };

const capture = (replies: Array<() => Response>): Captured[] => {
    const calls: Captured[] = [];
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(u), headers: new Headers(init?.headers), body: JSON.parse(init?.body as string) });
        const next = replies.shift();

        if (!next) throw new Error('unexpected fetch');

        return next();
    }) as typeof fetch;

    return calls;
};

const call = (client: OpenRouterVisionClient, imageUrls: string[] = ['data:image/png;base64,AAA']) =>
    client.completeStructured({ operation: 'test', schema, system: 'SYS', prompt: 'PROMPT', imageUrls });

describe('OpenRouterVisionClient', () => {
    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('posts the system prompt, text and images, model and Bearer auth to chat completions', async () => {
        const calls = capture([() => okResponse('{"title":"Hi"}')]);

        const value = await call(
            new OpenRouterVisionClient('secret', undefined, 'google/gemini-3.5-flash-lite', 'https://app.test')
        );

        expect(value).toEqual({ title: 'Hi' });
        expect(calls[0].url).toBe('https://openrouter.ai/api/v1/chat/completions');
        expect(calls[0].headers.get('authorization')).toBe('Bearer secret');
        expect(calls[0].headers.get('http-referer')).toBe('https://app.test');
        expect(calls[0].body.model).toBe('google/gemini-3.5-flash-lite');
        expect(calls[0].body.messages).toEqual([
            { role: 'system', content: 'SYS' },
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'PROMPT' },
                    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } },
                ],
            },
        ]);
    });

    it('sends the prompt as plain text when there are no images', async () => {
        const calls = capture([() => okResponse('{"title":"Hi"}')]);

        await call(new OpenRouterVisionClient('secret'), []);

        expect(calls[0].body.messages[1]).toEqual({ role: 'user', content: 'PROMPT' });
        expect(calls[0].body.model).toBe('google/gemini-3.5-flash-lite');
    });

    it('retries once with the validation issues and then succeeds', async () => {
        const calls = capture([() => okResponse(null), () => okResponse('```json\n{"title":"Ok"}\n```')]);

        expect(await call(new OpenRouterVisionClient('secret'))).toEqual({ title: 'Ok' });
        expect(calls).toHaveLength(2);
        expect(String(calls[1].body.messages[1].content[0].text)).toContain('failed validation');
    });

    it('throws 502 when every attempt fails validation', async () => {
        capture([() => okResponse('{"nope":1}'), () => okResponse('{"nope":1}')]);

        await expect(call(new OpenRouterVisionClient('secret'))).rejects.toMatchObject({ status: 502 });
    });

    it('throws 502 with the provider message on a non-2xx response without retrying', async () => {
        const calls = capture([
            () => new Response(JSON.stringify({ error: { message: 'model gone' } }), { status: 404 }),
        ]);

        await expect(call(new OpenRouterVisionClient('secret'))).rejects.toMatchObject({
            status: 502,
            message: 'OpenRouter error 404: model gone',
        });
        expect(calls).toHaveLength(1);
    });

    it('throws 502 on a fetch timeout without retrying', async () => {
        const calls = capture([
            () => {
                throw new DOMException('The operation timed out.', 'TimeoutError');
            },
        ]);

        await expect(call(new OpenRouterVisionClient('secret'))).rejects.toMatchObject({ status: 502 });
        expect(calls).toHaveLength(1);
    });

    it('reports configuration from the api key', () => {
        expect(new OpenRouterVisionClient('').isConfigured()).toBe(false);
        expect(new OpenRouterVisionClient('k').isConfigured()).toBe(true);
    });
});
