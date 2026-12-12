/**
 * Placeholder data the heatmap preview shows instead of a real catalogue (see docs/analytics.md).
 * Everything is obviously fake ("Sample pendant 1") so no real design, price or customer is ever
 * served from a frame on another origin. Add a fixture here whenever a page starts loading a new
 * read-only `GET /api/*` endpoint on open.
 */
import {
    type Bead,
    type Chain,
    type Design,
    DesignType,
    type EarHook,
    type EtsyConnectionStatus,
    type Goal,
    type Material,
    MaterialType,
    METAL_TYPE,
    type ProducibleSummary,
    type RequiredMaterial,
    type Sale,
    type SalesReport,
    type ShoppingList,
    type Task,
    type UserSettings,
    type Wire,
    WIRE_TYPE,
} from '@jewellery-catalogue/types';

import type { EtsyListingWithLinkStatus } from '../api/endpoints/etsyListings';
import type { EtsyTaxonomyNode } from '../api/endpoints/etsyTaxonomy';

export const PREVIEW_USER_ID = '68c6f0f5b97c946129015116';
export const PREVIEW_USERNAME = 'preview';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const daysAgo = (days: number): Date => new Date(NOW - days * DAY_MS);
const daysFromNow = (days: number): Date => new Date(NOW + days * DAY_MS);

const materialBase = (n: number, name: string) => ({
    id: `preview-material-${n}`,
    userId: PREVIEW_USER_ID,
    name,
    brand: 'Sample Supplies',
    purchaseUrl: 'https://example.com/sample-supplier',
    materialCode: `SAMPLE-${String(n).padStart(3, '0')}`,
    dateAdded: daysAgo(60 - n).toISOString(),
    lowStockThreshold: 2,
});

const wire = (n: number, name: string, metalType: METAL_TYPE, diameter: number, packs: number): Wire => ({
    ...materialBase(n, name),
    type: MaterialType.WIRE,
    diameter,
    wireType: WIRE_TYPE.FULL,
    metalType,
    lengthPerPack: 5,
    pricePerPack: 6.5,
    totalLength: packs * 5,
    pricePerMeter: 1.3,
});

const bead = (n: number, name: string, colour: string, packs: number): Bead => ({
    ...materialBase(n, name),
    type: MaterialType.BEAD,
    diameter: 6,
    colour,
    quantityPerPack: 20,
    pricePerPack: 3,
    totalQuantity: packs * 20,
    pricePerBead: 0.15,
});

const chain = (n: number, name: string, metalType: METAL_TYPE, packs: number): Chain => ({
    ...materialBase(n, name),
    type: MaterialType.CHAIN,
    metalType,
    wireType: WIRE_TYPE.FILLED,
    diameter: 1.5,
    lengthPerPack: 2,
    pricePerPack: 8,
    totalLength: packs * 2,
    pricePerMeter: 4,
});

const earHook = (n: number, name: string, metalType: METAL_TYPE, packs: number): EarHook => ({
    ...materialBase(n, name),
    type: MaterialType.EAR_HOOK,
    metalType,
    wireType: WIRE_TYPE.PLATED,
    quantityPerPack: 10,
    pricePerPack: 4,
    totalQuantity: packs * 10,
    pricePerPiece: 0.4,
});

export const previewMaterials: Material[] = [
    wire(1, 'Sample silver wire 0.8mm', METAL_TYPE.SILVER, 0.8, 6),
    wire(2, 'Sample silver wire 1.0mm', METAL_TYPE.SILVER, 1, 4),
    wire(3, 'Sample copper wire 0.8mm', METAL_TYPE.COPPER, 0.8, 8),
    // The one low-stock material: below its two-pack threshold.
    wire(4, 'Sample gold wire 0.6mm', METAL_TYPE.GOLD, 0.6, 1),
    bead(5, 'Sample amethyst bead', 'Purple', 5),
    bead(6, 'Sample moonstone bead', 'White', 4),
    bead(7, 'Sample garnet bead', 'Red', 6),
    bead(8, 'Sample turquoise bead', 'Blue', 3),
    bead(9, 'Sample pearl bead', 'Cream', 7),
    chain(10, 'Sample silver chain', METAL_TYPE.SILVER, 5),
    chain(11, 'Sample gold chain', METAL_TYPE.GOLD, 3),
    chain(12, 'Sample copper chain', METAL_TYPE.COPPER, 4),
    earHook(13, 'Sample silver ear hook', METAL_TYPE.SILVER, 6),
    earHook(14, 'Sample gold ear hook', METAL_TYPE.GOLD, 4),
    earHook(15, 'Sample copper ear hook', METAL_TYPE.COPPER, 5),
];

const required = (material: Material, amount: number): RequiredMaterial =>
    material.type === MaterialType.WIRE || material.type === MaterialType.CHAIN
        ? { ...material, requiredLength: amount }
        : { ...material, requiredQuantity: amount };

const materialById = (n: number): Material => previewMaterials[n - 1];

interface DesignSeed {
    name: string;
    designType: DesignType;
    price: number;
    stock: number;
    etsy: 'active' | 'inactive' | 'draft' | 'none' | 'catalogue-only';
    materials: Array<[materialNumber: number, amount: number]>;
    lowStockThreshold?: number;
    favourite?: boolean;
    variants?: boolean;
}

const seeds: DesignSeed[] = [
    {
        name: 'Sample pendant 1',
        designType: DesignType.NECKLACE,
        price: 32,
        stock: 4,
        etsy: 'active',
        materials: [
            [1, 0.4],
            [5, 3],
            [10, 0.45],
        ],
        lowStockThreshold: 2,
        favourite: true,
    },
    {
        name: 'Sample pendant 2',
        designType: DesignType.NECKLACE,
        price: 38,
        stock: 1,
        etsy: 'active',
        materials: [
            [2, 0.5],
            [6, 2],
            [11, 0.45],
        ],
        lowStockThreshold: 2,
    },
    {
        name: 'Sample earrings 1',
        designType: DesignType.EARRINGS,
        price: 18,
        stock: 8,
        etsy: 'active',
        materials: [
            [3, 0.2],
            [7, 4],
            [13, 2],
        ],
        variants: true,
    },
    {
        name: 'Sample earrings 2',
        designType: DesignType.EARRINGS,
        price: 22,
        stock: 0,
        etsy: 'inactive',
        materials: [
            [1, 0.3],
            [9, 2],
            [14, 2],
        ],
        lowStockThreshold: 1,
    },
    {
        name: 'Sample earrings 3',
        designType: DesignType.EARRINGS,
        price: 15,
        stock: 6,
        etsy: 'none',
        materials: [
            [3, 0.25],
            [8, 2],
            [15, 2],
        ],
    },
    {
        name: 'Sample ring 1',
        designType: DesignType.RING,
        price: 24,
        stock: 3,
        etsy: 'draft',
        materials: [
            [2, 0.35],
            [5, 1],
        ],
    },
    {
        name: 'Sample ring 2',
        designType: DesignType.RING,
        price: 28,
        stock: 5,
        etsy: 'none',
        materials: [
            [1, 0.4],
            [6, 1],
        ],
        favourite: true,
    },
    {
        name: 'Sample bracelet 1',
        designType: DesignType.BRACELET,
        price: 26,
        stock: 2,
        etsy: 'active',
        materials: [
            [12, 0.2],
            [9, 6],
        ],
        lowStockThreshold: 3,
    },
    {
        name: 'Sample bracelet 2',
        designType: DesignType.BRACELET,
        price: 30,
        stock: 7,
        etsy: 'none',
        materials: [
            [10, 0.2],
            [7, 5],
        ],
    },
    {
        name: 'Sample ear cuff 1',
        designType: DesignType.EARCUFF,
        price: 16,
        stock: 9,
        etsy: 'active',
        materials: [
            [3, 0.3],
            [4, 0.1],
        ],
    },
    {
        name: 'Sample ear cuff 2',
        designType: DesignType.EARCUFF,
        price: 19,
        stock: 0,
        etsy: 'catalogue-only',
        materials: [[2, 0.3]],
    },
    {
        name: 'Sample pendant 3',
        designType: DesignType.NECKLACE,
        price: 45,
        stock: 2,
        etsy: 'none',
        materials: [
            [11, 0.5],
            [8, 3],
            [4, 0.2],
        ],
    },
];

const designId = (index: number): string => `preview-design-${index + 1}`;

const materialCost = (materials: RequiredMaterial[]): number =>
    Math.round(
        materials.reduce((sum, m) => {
            switch (m.type) {
                case MaterialType.WIRE:
                    return sum + m.requiredLength * m.pricePerMeter;
                case MaterialType.CHAIN:
                    return sum + m.requiredLength * (m.pricePerMeter ?? 0);
                case MaterialType.BEAD:
                    return sum + m.requiredQuantity * m.pricePerBead;
                default:
                    return sum + m.requiredQuantity * (m.pricePerPiece ?? 0);
            }
        }, 0) * 100
    ) / 100;

const buildDesign = (seed: DesignSeed, index: number): Design => {
    const materials = seed.materials.map(([n, amount]) => required(materialById(n), amount));
    const totalMaterialCosts = materialCost(materials);
    const listingId = 9000000 + index;
    const etsyState = seed.etsy === 'none' || seed.etsy === 'catalogue-only' ? null : seed.etsy;

    return {
        id: designId(index),
        userId: PREVIEW_USER_ID,
        name: seed.name,
        timeRequired: '00:45',
        materials,
        imageIds: [`preview-image-${index + 1}`],
        diagramImageIds: [],
        makingNotes: '<p>Sample making notes.</p>',
        price: seed.price,
        description: `<p>${seed.name}: a placeholder description for the heatmap preview.</p>`,
        totalMaterialCosts,
        dateAdded: daysAgo(90 - index * 5),
        totalQuantity: seed.stock,
        lowStockThreshold: seed.lowStockThreshold,
        designType: seed.designType,
        favourite: seed.favourite,
        catalogueOnly: seed.etsy === 'catalogue-only' ? true : undefined,
        etsy: etsyState
            ? {
                  listingId,
                  state: etsyState,
                  lastPushedAt: etsyState === 'draft' ? null : NOW - index * DAY_MS,
                  listingPrice: seed.price,
              }
            : undefined,
        variants: seed.variants
            ? [
                  {
                      id: `${designId(index)}-variant-1`,
                      optionIds: [],
                      name: 'Silver',
                      totalQuantity: Math.ceil(seed.stock / 2),
                      totalMaterialCosts,
                      price: seed.price,
                  },
                  {
                      id: `${designId(index)}-variant-2`,
                      optionIds: [],
                      name: 'Gold',
                      totalQuantity: Math.floor(seed.stock / 2),
                      totalMaterialCosts,
                      price: seed.price + 4,
                  },
              ]
            : undefined,
    };
};

export const previewDesigns: Design[] = seeds.map(buildDesign);

/** The design for any id: a fixture under its own id when it exists, otherwise the first fixture re-keyed. */
export const previewDesign = (id: string): Design =>
    previewDesigns.find((d) => d.id === id) ?? { ...previewDesigns[0], id };

/** The material for any id, resolved the same way as a design. */
export const previewMaterial = (id: string): Material =>
    previewMaterials.find((m) => m.id === id) ?? { ...previewMaterials[0], id };

export const previewProducible: ProducibleSummary[] = previewDesigns.map((design, index) => ({
    designId: design.id,
    canMake: design.materials.length === 0 ? null : (index % 5) + 1,
    variants: (design.variants ?? []).map((variant) => ({
        variantId: variant.id,
        name: variant.name,
        canMake: (index % 5) + 1,
    })),
}));

export const previewTasks: Task[] = [
    {
        id: 'preview-task-1',
        userId: PREVIEW_USER_ID,
        title: 'Sample task: photograph new pendants',
        subject: 'marketing',
        importance: 'high',
        recurrence: 'none',
        status: 'todo',
        dueDate: daysFromNow(3),
        favourite: true,
        description: 'Sample description.',
        checklist: [
            { id: 'preview-check-1', text: 'Set up the light box', done: true },
            { id: 'preview-check-2', text: 'Take the photos', done: false },
        ],
        createdAt: daysAgo(7),
        updatedAt: daysAgo(2),
    },
    {
        id: 'preview-task-2',
        userId: PREVIEW_USER_ID,
        title: 'Sample task: reorder silver wire',
        subject: 'product',
        importance: 'medium',
        recurrence: 'none',
        status: 'in_progress',
        createdAt: daysAgo(5),
        updatedAt: daysAgo(1),
    },
    {
        id: 'preview-task-3',
        userId: PREVIEW_USER_ID,
        title: 'Sample task: weekly bookkeeping',
        subject: 'finance',
        importance: 'low',
        recurrence: 'weekly',
        status: 'todo',
        dueDate: daysFromNow(5),
        createdAt: daysAgo(30),
        updatedAt: daysAgo(6),
    },
    {
        id: 'preview-task-4',
        userId: PREVIEW_USER_ID,
        title: 'Sample task: update shop banner',
        subject: 'marketing',
        importance: 'low',
        recurrence: 'none',
        status: 'done',
        completedAt: daysAgo(2),
        createdAt: daysAgo(14),
        updatedAt: daysAgo(2),
    },
];

export const previewGoals: Goal[] = [
    {
        id: 'preview-goal-1',
        userId: PREVIEW_USER_ID,
        title: 'Sample goal: 20 active listings',
        targetValue: 20,
        currentValue: 12,
        unit: 'listings',
        source: 'manual',
        targetDate: daysFromNow(60),
        favourite: true,
        createdAt: daysAgo(40),
        updatedAt: daysAgo(3),
    },
    {
        id: 'preview-goal-2',
        userId: PREVIEW_USER_ID,
        title: 'Sample goal: 50 sales',
        targetValue: 50,
        currentValue: 18,
        unit: 'sales',
        source: 'manual',
        createdAt: daysAgo(40),
        updatedAt: daysAgo(3),
    },
];

export const previewUserSettings: UserSettings = {
    userId: PREVIEW_USER_ID,
    hourlyWage: 15,
    profitMargin: 30,
    markupMultiplier: 2,
    hourlyRate: 15,
    etsyDescriptionTemplate: 'Sample description template.',
    etsyTaxonomyMap: {},
    etsyShippingProfileId: 1001,
};

export const previewEtsyConnection: EtsyConnectionStatus = { connected: true, shopName: 'Sample Shop' };

export const previewEtsyShippingProfiles = [
    { shippingProfileId: 1001, title: 'Sample standard shipping' },
    { shippingProfileId: 1002, title: 'Sample tracked shipping' },
];

export const previewEtsyTaxonomy: EtsyTaxonomyNode[] = [
    {
        id: 1,
        name: 'Jewellery',
        children: [
            { id: 11, name: 'Necklaces', children: [] },
            { id: 12, name: 'Earrings', children: [] },
            { id: 13, name: 'Rings', children: [] },
            { id: 14, name: 'Bracelets', children: [] },
        ],
    },
];

const linkedListing = (design: Design): EtsyListingWithLinkStatus => ({
    listingId: design.etsy!.listingId,
    title: design.name,
    price: design.price,
    url: `https://www.etsy.com/listing/${design.etsy!.listingId}`,
    state: 'active',
    imageUrl: null,
    linkedDesignId: design.id,
});

export const previewEtsyListings: EtsyListingWithLinkStatus[] = [
    ...previewDesigns.filter((d) => d.etsy?.state === 'active').map(linkedListing),
    {
        listingId: 9100001,
        title: 'Sample unlinked listing',
        price: 21,
        url: 'https://www.etsy.com/listing/9100001',
        state: 'active',
        imageUrl: null,
        linkedDesignId: null,
    },
];

export const previewUnmatchedSales: Sale[] = [
    {
        userId: PREVIEW_USER_ID,
        designId: null,
        variantId: null,
        listingId: 9100001,
        receiptId: 8000001,
        transactionId: 7000001,
        title: 'Sample unlinked listing',
        quantity: 1,
        price: 21,
        soldAt: NOW - 2 * DAY_MS,
        status: 'unmatched',
    },
];

const reportRow = (design: Design, unitsSold: number) => {
    const revenue = unitsSold * design.price;
    const materialCost = unitsSold * design.totalMaterialCosts;
    const labourCost = unitsSold * 11;
    const profit = revenue - materialCost - labourCost;

    return {
        designId: design.id,
        name: design.name,
        unitsSold,
        revenue,
        materialCost,
        labourCost,
        profit,
        marginPercent: Math.round((profit / revenue) * 1000) / 10,
    };
};

const reportRows = [
    reportRow(previewDesigns[0], 6),
    reportRow(previewDesigns[2], 5),
    reportRow(previewDesigns[1], 3),
    reportRow(previewDesigns[7], 2),
].sort((a, b) => b.revenue - a.revenue);

const sum = (key: 'unitsSold' | 'revenue' | 'materialCost' | 'labourCost' | 'profit'): number =>
    reportRows.reduce((total, row) => total + row[key], 0);

export const previewSalesReport: SalesReport = {
    hasAnySales: true,
    from: null,
    to: null,
    totals: {
        unitsSold: sum('unitsSold'),
        revenue: sum('revenue'),
        materialCost: sum('materialCost'),
        labourCost: sum('labourCost'),
        profit: sum('profit'),
        marginPercent: Math.round((sum('profit') / sum('revenue')) * 1000) / 10,
    },
    unmatched: { unitsSold: 1, revenue: 21 },
    designs: reportRows,
};

export const previewShoppingList: ShoppingList = {
    lines: [
        {
            materialId: previewMaterials[3].id,
            name: previewMaterials[3].name,
            brand: 'Sample Supplies',
            purchaseUrl: 'https://example.com/sample-supplier',
            unit: 'm',
            required: 1,
            inStock: 5,
            shortfall: 0,
            packSize: 5,
            packsToBuy: 0,
            pricePerPack: 6.5,
            estimatedCost: 0,
        },
        {
            materialId: previewMaterials[4].id,
            name: previewMaterials[4].name,
            brand: 'Sample Supplies',
            purchaseUrl: 'https://example.com/sample-supplier',
            unit: 'pcs',
            required: 120,
            inStock: 100,
            shortfall: 20,
            packSize: 20,
            packsToBuy: 1,
            pricePerPack: 3,
            estimatedCost: 3,
        },
    ],
    totalCost: 3,
};

/** Served for every image: a neutral square with a gem outline. */
export const PREVIEW_IMAGE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">' +
    '<rect width="400" height="400" fill="#e7e5e4"/>' +
    '<path d="M140 150 L170 110 H230 L260 150 L200 290 Z M140 150 H260 M170 110 L200 150 L230 110" ' +
    'fill="none" stroke="#a8a29e" stroke-width="10" stroke-linejoin="round"/>' +
    '</svg>';

export const PREVIEW_IMAGE_DATA_URL = `data:image/svg+xml,${encodeURIComponent(PREVIEW_IMAGE_SVG)}`;
