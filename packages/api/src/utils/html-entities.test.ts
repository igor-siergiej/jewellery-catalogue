import { describe, expect, it } from 'bun:test';

import { decodeHtmlEntities, undoDoubleEscapedEntities } from './html-entities';

describe('decodeHtmlEntities', () => {
    it("turns &gt;, &#39; and &amp; into >, ' and &", () => {
        expect(decodeHtmlEntities('Moon &amp; Sun Ring Set')).toBe('Moon & Sun Ring Set');
        expect(decodeHtmlEntities('Wire &gt; 20cm')).toBe('Wire > 20cm');
        expect(decodeHtmlEntities('Mari&#39;s ring')).toBe("Mari's ring");
    });

    it('decodes the other common named and numeric entities', () => {
        expect(decodeHtmlEntities('&lt;b&gt; &quot;hi&quot; &apos;x&apos; &#x27; &#60;')).toBe("<b> \"hi\" 'x' ' <");
    });

    it('decodes one layer only, so a literal entity name survives', () => {
        expect(decodeHtmlEntities('&amp;gt;')).toBe('&gt;');
    });

    it('leaves unknown or malformed entities and plain text alone', () => {
        expect(decodeHtmlEntities('R&D &unknown; &#; AT&T plain')).toBe('R&D &unknown; &#; AT&T plain');
    });
});

describe('undoDoubleEscapedEntities', () => {
    it('turns the escaped entities in stored description HTML back into the entity itself', () => {
        expect(undoDoubleEscapedEntities('<p>Wire &amp;gt; 20cm, Mari&amp;#39;s &amp;amp; co</p>')).toBe(
            '<p>Wire &gt; 20cm, Mari&#39;s &amp; co</p>'
        );
    });

    it('leaves correctly escaped HTML alone', () => {
        expect(undoDoubleEscapedEntities('<p>Tom &amp; Jerry &lt;3</p>')).toBe('<p>Tom &amp; Jerry &lt;3</p>');
    });
});
