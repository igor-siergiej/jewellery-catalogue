const NAMED_ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
};

const ENTITY = /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi;

// Etsy's API returns listing and receipt text HTML-escaped ("Moon &amp; Sun", "Mari&#39;s"), but the
// catalogue stores and shows plain text. One pass, so "&amp;gt;" becomes "&gt;" rather than ">".
export const decodeHtmlEntities = (text: string): string =>
    text.replace(ENTITY, (entity, decimal?: string, hex?: string, name?: string) => {
        if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;

        const codePoint = decimal !== undefined ? Number.parseInt(decimal, 10) : Number.parseInt(hex!, 16);

        return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    });

const ESCAPED_ENTITY = /&amp;(?=(?:#\d+|#x[0-9a-f]+|[a-z]+);)/gi;

// Descriptions imported before decoding were escaped a second time when turned into HTML, so Etsy's
// "&gt;" is stored as "&amp;gt;" and shows as the literal text "&gt;". Dropping that extra "&amp;"
// leaves HTML that renders ">". Only meant for stored description HTML.
export const undoDoubleEscapedEntities = (html: string): string => html.replace(ESCAPED_ENTITY, '&');
