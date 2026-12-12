import { type FormDesign, formDesignSchema } from '@jewellery-catalogue/types';

import { diffFields, type FieldDiff } from './diff';

type Shape = Record<string, { safeParse: (value: unknown) => { success: boolean; data?: unknown } }>;

const shape = formDesignSchema.shape as unknown as Shape;

/**
 * Puts a design's values into the form's own representation, one field at a time: unknown keys are
 * stripped, defaults filled in and null read as unset. A field that does not fit the schema is kept as
 * it is, so one odd value never leaves the other fields unparsed and showing up as changed.
 */
const toFormShape = (values: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};

    for (const name of new Set([...Object.keys(shape), ...Object.keys(values)])) {
        const raw = values[name] ?? undefined;
        const field = shape[name];
        const parsed = field?.safeParse(raw);
        out[name] = parsed?.success ? parsed.data : raw;
    }

    return out;
};

/** Which fields of a design form really differ between the saved design and the submitted form. */
export const diffDesignForm = (saved: FormDesign, submitted: FormDesign): FieldDiff =>
    diffFields(toFormShape(saved), toFormShape(submitted));
