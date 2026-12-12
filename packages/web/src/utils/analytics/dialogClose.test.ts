import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { closeHow } from './dialogClose';

const mount = (html: string) => {
    document.body.innerHTML = html;
};

describe('closeHow', () => {
    beforeEach(() => mount(''));

    it('is escape for the Escape key and nothing for other keys', () => {
        expect(closeHow('keydown', document.body, 'Escape')).toBe('escape');
        expect(closeHow('keydown', document.body, 'a')).toBeNull();
    });

    it('is cancel for a Cancel or Close button inside the dialog and confirm for any other button', () => {
        mount(
            '<div role="dialog"><button id="c">Cancel</button><button id="x">Close</button><button id="s"><span id="i">Save changes</span></button></div>'
        );

        expect(closeHow('click', document.getElementById('c'))).toBe('cancel');
        expect(closeHow('click', document.getElementById('x'))).toBe('cancel');
        expect(closeHow('click', document.getElementById('i'))).toBe('confirm');
    });

    it('treats the alert dialog the same way as a dialog', () => {
        mount('<div role="alertdialog"><button id="d">Delete</button></div>');

        expect(closeHow('click', document.getElementById('d'))).toBe('confirm');
    });

    it('is outside for a press on the page behind the dialog', () => {
        mount('<div id="overlay"></div><div role="dialog"></div>');

        expect(closeHow('pointerdown', document.getElementById('overlay'))).toBe('outside');
    });

    it('ignores presses inside the dialog that are not buttons and presses in a popup opened from it', () => {
        mount('<div role="dialog"><p id="p">text</p></div><div role="listbox"><div id="o">Earrings</div></div>');

        expect(closeHow('pointerdown', document.getElementById('p'))).toBeNull();
        expect(closeHow('pointerdown', document.getElementById('o'))).toBeNull();
    });
});
