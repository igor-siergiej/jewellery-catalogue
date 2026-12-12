export type FieldValue = string | number | boolean | undefined;

export interface FieldDiff {
    /** Names of the fields whose value differs, in the order they appear. */
    changedFields: string[];
    /** Old and new value of each changed field; lists and objects are reported as JSON text. */
    changes: Record<string, { from: FieldValue; to: FieldValue }>;
}

const isAbsent = (value: unknown): boolean =>
    value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

// A File is an unsaved upload; JSON would show it as {}.
const toPlain = (value: unknown): unknown => {
    if (value instanceof File) return `${value.name} (${value.size} bytes)`;

    if (Array.isArray(value)) return value.map(toPlain);

    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, toPlain(child)]));
    }

    return value;
};

/** What goes in the event: scalars as they are, anything structured as JSON text. */
const describeValue = (value: unknown): FieldValue => {
    if (isAbsent(value)) return undefined;
    const plain = toPlain(value);

    return typeof plain === 'object' ? JSON.stringify(plain) : (plain as FieldValue);
};

/**
 * Which fields of `after` differ from `before`, and how. null, undefined, '' and [] all mean "not set"
 * and are equal to each other; lists and objects are compared by value. `fields` limits the
 * comparison to the named fields.
 */
export const diffFields = (
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    fields?: readonly string[]
): FieldDiff => {
    const names = fields ?? [...new Set([...Object.keys(after), ...Object.keys(before)])];
    const diff: FieldDiff = { changedFields: [], changes: {} };

    for (const name of names) {
        const from = describeValue(before[name]);
        const to = describeValue(after[name]);

        if (from !== to) {
            diff.changedFields.push(name);
            diff.changes[name] = { from, to };
        }
    }

    return diff;
};
