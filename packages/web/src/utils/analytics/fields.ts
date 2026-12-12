export const PASSWORD_PLACEHOLDER = '[password]';

export type FieldElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLElement;

/** Form controls plus contenteditable regions (the rich text editor). */
export const isField = (el: unknown): el is FieldElement => {
    if (!(el instanceof HTMLElement)) return false;

    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
        ? true
        : el.isContentEditable;
};

const isPassword = (el: FieldElement): boolean =>
    el instanceof HTMLInputElement && (el.type === 'password' || /password/.test(el.autocomplete));

/** The field's input type: `password`, `checkbox`, `select`, `textarea`, `richtext`, … */
export const fieldType = (el: FieldElement): string => {
    if (el instanceof HTMLInputElement) return el.type;

    if (el instanceof HTMLTextAreaElement) return 'textarea';

    if (el instanceof HTMLSelectElement) return el.multiple ? 'select-multiple' : 'select';

    return 'richtext';
};

/**
 * What the user entered: the full text, `true`/`false` for checkboxes and radios, the chosen option's
 * text for a select. A password is only ever `[password]`; it is also the sign-in credential.
 */
export const fieldValue = (el: FieldElement): string | boolean => {
    if (isPassword(el)) return PASSWORD_PLACEHOLDER;

    if (el instanceof HTMLInputElement) {
        if (el.type === 'checkbox' || el.type === 'radio') return el.checked;

        if (el.type === 'file') return [...(el.files ?? [])].map((file) => file.name).join(', ');

        return el.value;
    }

    if (el instanceof HTMLSelectElement) return [...el.selectedOptions].map((option) => option.text.trim()).join(', ');

    if (el instanceof HTMLTextAreaElement) return el.value;

    return el.textContent ?? '';
};

/** A human label for the field: aria-label, its `<label>`, placeholder, then name. */
export const fieldLabel = (el: FieldElement): string => {
    const labelled = el.getAttribute('aria-label');

    if (labelled) return labelled;
    const labels = 'labels' in el ? el.labels : null;
    const label = labels?.[0]?.textContent?.trim();

    return label || el.getAttribute('placeholder') || el.getAttribute('name') || '';
};
