export interface ProducibleVariant {
    variantId: string;
    name: string;
    canMake: number | null;
}

export interface ProducibleSummary {
    designId: string;
    // How many more can be made from current stock, limited by the scarcest material. null when
    // the design lists no materials. For designs with variants this is the best single variant.
    canMake: number | null;
    variants: ProducibleVariant[];
}
