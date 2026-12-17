// A hyphen separates clauses only when set apart by a space, so "Sterling-silver ring" stays whole.
const CLAUSE_END = /[,:–—]|\s-|-\s/;

/** The short design name for an Etsy listing title: its first clause, before the first comma, dash or colon. */
export const proposeShortName = (title: string): string => {
    const trimmed = title.trim();
    const clause = trimmed.split(CLAUSE_END)[0]!.trim();

    return clause.length > 0 ? clause : trimmed;
};

/**
 * The short name to suggest for a design still named after its Etsy listing title, or undefined when the name
 * is already its own or the title has no shorter clause.
 */
export const suggestShortName = (designName: string, listingTitle: string): string | undefined => {
    const sameAsTitle = designName.trim().toLowerCase() === listingTitle.trim().toLowerCase();
    const proposal = proposeShortName(listingTitle);

    return sameAsTitle && proposal.length > 0 && proposal.toLowerCase() !== designName.trim().toLowerCase()
        ? proposal
        : undefined;
};
