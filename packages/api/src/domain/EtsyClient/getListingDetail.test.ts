import { afterEach, describe, expect, it, mock } from 'bun:test';

import { EtsyClient } from './index';

const originalFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = originalFetch;
});

describe('EtsyClient.getListingDetail', () => {
    it('fetches a listing with images and maps title, description, price and image urls', async () => {
        const fetchMock = mock(
            async () =>
                new Response(
                    JSON.stringify({
                        listing_id: 123,
                        title: 'Silver Ring',
                        description: 'A lovely ring.',
                        price: { amount: 2500, divisor: 100 },
                        tags: ['silver ring', 'gift'],
                        images: [
                            { url_fullxfull: 'https://i.etsy.com/1.jpg' },
                            { url_fullxfull: 'https://i.etsy.com/2.jpg' },
                        ],
                    }),
                    { status: 200 }
                )
        );

        globalThis.fetch = fetchMock as unknown as typeof fetch;

        const client = new EtsyClient('key', 'secret');
        const detail = await client.getListingDetail(123);

        expect(detail).toEqual({
            title: 'Silver Ring',
            description: 'A lovely ring.',
            price: 25,
            imageUrls: ['https://i.etsy.com/1.jpg', 'https://i.etsy.com/2.jpg'],
            tags: ['silver ring', 'gift'],
        });
        const calledUrl = fetchMock.mock.calls[0]![0] as string;
        expect(calledUrl).toBe('https://api.etsy.com/v3/application/listings/123?includes=Images');
    });

    it('decodes the HTML entities Etsy puts in the title, description and tags', async () => {
        globalThis.fetch = mock(
            async () =>
                new Response(
                    JSON.stringify({
                        title: 'Moon &amp; Sun Ring Set',
                        description: 'Sun Spiral &gt; Moon, Mari&#39;s favourite &amp; best.',
                        price: { amount: 2500, divisor: 100 },
                        tags: ['moon &amp; sun'],
                    }),
                    { status: 200 }
                )
        ) as unknown as typeof fetch;

        const detail = await new EtsyClient('key', 'secret').getListingDetail(123);

        expect(detail.title).toBe('Moon & Sun Ring Set');
        expect(detail.description).toBe("Sun Spiral > Moon, Mari's favourite & best.");
        expect(detail.tags).toEqual(['moon & sun']);
    });

    it('returns empty imageUrls when the listing has no images', async () => {
        globalThis.fetch = mock(
            async () =>
                new Response(
                    JSON.stringify({
                        listing_id: 5,
                        title: 'T',
                        description: 'D',
                        price: { amount: 999, divisor: 100 },
                    }),
                    { status: 200 }
                )
        ) as unknown as typeof fetch;

        const client = new EtsyClient('key', 'secret');
        const detail = await client.getListingDetail(5);
        expect(detail.imageUrls).toEqual([]);
        expect(detail.price).toBe(9.99);
    });

    it('throws when the Etsy response is not ok', async () => {
        globalThis.fetch = mock(async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
        const client = new EtsyClient('key', 'secret');
        await expect(client.getListingDetail(7)).rejects.toThrow();
    });
});
