/** Small helpers shared by the call sites that build event payloads. */

/** The message of anything thrown, for the `errorMessage` of a `*_failed` event. */
export const errorMessageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** `a, b, c`: the names of things in a list, skipping ones without a name. */
export const namesOf = (items: ReadonlyArray<{ name?: string | null }> | null | undefined): string =>
    (items ?? [])
        .map((item) => item.name)
        .filter(Boolean)
        .join(', ');

/** The id and name every design event carries. */
export const designRef = (design: { id: string; name: string }): { designId: string; designName: string } => ({
    designId: design.id,
    designName: design.name,
});
