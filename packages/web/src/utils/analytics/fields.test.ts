import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { fieldLabel, fieldType, fieldValue } from './fields';

const el = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

describe('fieldValue', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <input id="pw" type="password" value="hunter2">
            <input id="new" type="text" autocomplete="new-password" value="s3cret">
            <input id="name" type="text" value="Silver hoop">
            <input id="check" type="checkbox" checked>
            <select id="metal"><option value="ag">Sterling silver</option><option value="au" selected>Gold fill</option></select>
            <textarea id="notes">Needs polishing</textarea>
            <label for="price">Price (£)</label><input id="price" type="number" placeholder="0.00">`;
    });

    it('never returns a password, only the placeholder', () => {
        expect(fieldValue(el('#pw'))).toBe('[password]');
        expect(fieldValue(el('#new'))).toBe('[password]');
        expect(fieldType(el('#pw'))).toBe('password');
    });

    it('returns typed text in full, checkbox state and the chosen option text', () => {
        expect(fieldValue(el('#name'))).toBe('Silver hoop');
        expect(fieldValue(el('#check'))).toBe(true);
        expect(fieldValue(el('#metal'))).toBe('Gold fill');
        expect(fieldValue(el('#notes'))).toBe('Needs polishing');
    });

    it('labels a field by its label element, then placeholder', () => {
        expect(fieldLabel(el('#price'))).toBe('Price (£)');
        document.body.innerHTML = '<input placeholder="Search designs...">';

        expect(fieldLabel(el('input'))).toBe('Search designs...');
    });
});
