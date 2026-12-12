import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { cssPath } from './selector';

describe('cssPath', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="root">
                <main>
                    <ul class="grid hover:bg-red-500 gap-4">
                        <li><button class="btn primary extra">One</button></li>
                        <li><button id="second">Two</button></li>
                        <li><button class="btn">Three</button></li>
                    </ul>
                </main>
            </div>`;
    });

    it('walks up to the nearest id, numbering repeated siblings and skipping unusable class names', () => {
        const third = document.querySelectorAll('li')[2].querySelector('button')!;

        expect(cssPath(third)).toBe('#root > main > ul.grid.gap-4 > li:nth-of-type(3) > button.btn');
    });

    it("stops at the element's own id", () => {
        expect(cssPath(document.getElementById('second')!)).toBe('#second');
    });

    it('keeps at most two classes per level', () => {
        expect(cssPath(document.querySelector('button')!)).toBe(
            '#root > main > ul.grid.gap-4 > li:nth-of-type(1) > button.btn.primary'
        );
    });

    it('reaches body when no ancestor has an id', () => {
        document.body.innerHTML = '<section><p>hi</p></section>';

        expect(cssPath(document.querySelector('p')!)).toBe('body > section > p');
    });
});
