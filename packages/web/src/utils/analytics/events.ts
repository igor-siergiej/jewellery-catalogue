/**
 * Every event the app sends, and the payload each one carries. `track()` only accepts a name from
 * `EVENTS` with the payload declared for it in `EventPayloads`, so a call that drifts from this file
 * does not compile. docs/analytics.md lists where each one fires.
 *
 * This is an internal tool with one user, so payloads carry names and full values, not only ids.
 */

import type { MaterialDetails, MaterialRef } from '../materialAnalytics';

/** A design, as most design events name it. */
interface DesignRef {
    designId: string;
    designName: string;
}

/** Added to every `*_failed` event. */
interface Failure {
    errorMessage: string;
}

/** Changed-field summary produced by `diffFields`: `changedFields` is comma separated. */
interface ChangedFields {
    changedFields: string;
    changedCount: number;
    changes?: Record<string, { from?: string | number | boolean; to?: string | number | boolean }>;
}

/** The fields a design is described by in the created / updated events. */
interface DesignFields {
    designName: string;
    designType?: string;
    price?: number;
    timeRequired?: string;
    totalMaterialCosts?: number;
    materialNames: string;
    materialCount: number;
    imageCount: number;
    variantCount: number;
    catalogueOnly?: boolean;
    lowStockThreshold?: number;
    descriptionLength: number;
    makingNotesLength: number;
}

type AutoCaptured = Record<string, unknown>;

export interface EventPayloads {
    // --- Automatic capture (autoCapture.ts) ---
    click: AutoCaptured;
    rage_click: AutoCaptured;
    dead_click: AutoCaptured;
    contextmenu: AutoCaptured;
    input_changed: AutoCaptured;
    field_focused: AutoCaptured;
    field_blurred: AutoCaptured;
    form_submitted: AutoCaptured;
    time_on_page: AutoCaptured;
    scroll_depth: AutoCaptured;
    tab_hidden: undefined;
    tab_visible: { hidden_ms?: number };
    page_unload: { persisted: boolean; session_ms: number };
    route_changed: AutoCaptured;
    resource_error: { tag: string; url: string };
    js_error: AutoCaptured;
    unhandled_rejection: Record<string, string>;
    console_error: { message: string; args: number };
    api_request: AutoCaptured;
    web_vital: AutoCaptured;
    copy: AutoCaptured;
    cut: AutoCaptured;
    paste: AutoCaptured;
    keyboard_shortcut: AutoCaptured;
    beforeprint: undefined;
    online: undefined;
    offline: undefined;
    pwa_installed: undefined;
    window_resized: AutoCaptured;
    sw_update_available: undefined;

    // --- Designs ---
    design_viewed: DesignRef & {
        source: string;
        designType?: string;
        price?: number;
        materialNames: string;
        etsyListingId?: number;
    };
    design_create_submitted: { designName: string };
    design_created: DesignFields & ChangedFields & { durationMs: number; draftId?: string };
    design_create_failed: { designName: string } & Failure;
    design_updated: DesignRef & ChangedFields & { durationMs: number };
    design_update_failed: DesignRef & Failure;
    design_deleted: DesignRef & { designType?: string; totalQuantity?: number };
    design_delete_failed: DesignRef & Failure;
    favourite_added: DesignRef;
    favourite_removed: DesignRef;

    // --- Search, images, registration ---
    search_performed: { scope: string; results: number; searchQuery: string };
    image_upload_started: { count: number; fileName: string; fileSize: number; mimeType: string };
    image_upload_completed: {
        count: number;
        fileName: string;
        fileSize: number;
        mimeType: string;
        durationMs: number;
    };
    image_upload_failed: {
        count: number;
        fileName: string;
        fileSize: number;
        mimeType: string;
        durationMs: number;
    } & Failure;
    register_completed: { username: string };
    register_failed: { username: string } & Failure;

    // --- Etsy ---
    etsy_push_started: DesignRef & { listingTitle: string; price?: number; tagCount: number; resume: boolean };
    etsy_push_completed: DesignRef & {
        listingTitle: string;
        price?: number;
        etsyListingId?: number;
        durationMs: number;
    };
    etsy_push_failed: DesignRef & { listingTitle: string; price?: number; durationMs: number } & Failure;
    etsy_quantity_synced: DesignRef & { quantity?: number; etsyListingId?: number; durationMs: number };
    etsy_quantity_sync_failed: DesignRef & { durationMs: number } & Failure;
    etsy_listing_imported: {
        action: 'created' | 'linked';
        etsyListingId: number;
        listingTitle?: string;
        designId?: string;
        designName?: string;
        variantWarnings?: string;
        durationMs: number;
    };
    etsy_listing_import_failed: {
        action: 'created' | 'linked';
        etsyListingId: number;
        listingTitle?: string;
        designId?: string;
        designName?: string;
        durationMs: number;
    } & Failure;
    etsy_listing_generation_started: DesignRef & { materialNames: string; imageCount: number };
    etsy_listing_generation_completed: DesignRef & {
        durationMs: number;
        listingTitle: string;
        titleLength: number;
        description: string;
        descriptionLength: number;
        tagCount: number;
        tags: string;
    };
    etsy_listing_generation_failed: DesignRef & { durationMs: number } & Failure;
    /** The user's decision on generated copy: used as written, or edited first. */
    etsy_listing_generation_resolved: DesignRef & { outcome: 'accepted' | 'edited'; editedFields?: string };

    // Listings page: AI rewrite of the copy on listings already on Etsy.
    listing_copy_proposed: {
        etsyListingId: number;
        listingTitle: string;
        proposedTitle: string;
        proposedTags: string;
        durationMs: number;
    };
    listing_copy_proposal_failed: { etsyListingId: number; listingTitle: string; durationMs: number } & Failure;
    listing_copy_accepted: { etsyListingId: number; listingTitle: string; proposedTitle: string; durationMs: number };
    listing_copy_accept_failed: { etsyListingId: number; listingTitle: string; durationMs: number } & Failure;
    listing_copy_skipped: { etsyListingId: number; listingTitle: string };

    // --- Generic: what the user saw ---
    toast_shown: { type: string; title: string; text: string };
    empty_state_shown: { title: string; body: string };
    validation_error: { field: string; message: string };
    dialog_opened: { dialog: string };
    dialog_closed: { dialog: string; how: 'confirm' | 'cancel' | 'escape' | 'outside' | 'close'; openMs: number };

    // --- Account ---
    login_completed: { username: string };
    login_failed: { username: string } & Failure;
    logout: undefined;

    // --- Materials, stock and prices ---
    material_created: Omit<MaterialDetails, 'materialId'> & { packs: number; durationMs: number };
    material_create_failed: { materialName: string; materialType: string } & Failure;
    material_updated: MaterialRef &
        ChangedFields & {
            materialType: string;
            priceChanged: boolean;
            affectedDesignsCount: number;
            durationMs: number;
        };
    material_update_failed: MaterialRef & { materialType: string } & Failure;
    material_deleted: MaterialDetails;
    material_delete_failed: MaterialRef & { materialType: string } & Failure;
    /** A material's stock count changed through the edit form (packs added or a corrected total). */
    material_stock_changed: MaterialRef & {
        materialType: string;
        from?: number;
        to?: number;
        addedPacks?: number;
    };
    material_price_changed: MaterialRef & {
        materialType: string;
        from?: number;
        to?: number;
        affectedDesignsCount: number;
    };
    material_prices_recalculated: MaterialRef & { updated: number; total: number; durationMs: number };
    material_prices_recalculate_failed: MaterialRef & { durationMs: number } & Failure;
    material_prices_recalculate_skipped: MaterialRef & { affectedDesignsCount: number };
    material_buy_clicked: MaterialRef & { purchaseUrl: string };
    /** The materials list appeared (once per visit). */
    materials_list_shown: {
        count: number;
        wireCount: number;
        beadCount: number;
        chainCount: number;
        earHookCount: number;
        lowStockCount: number;
        lowStockNames: string;
    };
    materials_page_changed: { from: number; to: number; pageSize: number; totalPages: number };
    materials_page_size_changed: { from: number; to: number };
    /** The "Running low" panel on the stock page appeared, or its contents changed. */
    low_stock_materials_shown: { count: number; names: string };
    /** The stock page's design ledger appeared: what is out, low and makeable. */
    stock_overview_shown: {
        designCount: number;
        outOfStockCount: number;
        outOfStockNames: string;
        lowStockCount: number;
        lowStockNames: string;
        producibleCount: number;
        producibleNames: string;
        notOnEtsyCount: number;
    };
    /** Stock produced from materials in the inventory dialog. */
    design_produced: DesignRef & {
        variantId?: string;
        variantName?: string;
        quantity: number;
        from: number;
        to: number;
        materialsUsed: string;
        durationMs: number;
    };
    design_produce_failed: DesignRef & { variantId?: string; variantName?: string; quantity?: number } & Failure;
    design_produce_blocked: DesignRef & {
        variantId?: string;
        variantName?: string;
        quantity?: number;
        reason: 'no_variant' | 'not_enough_materials';
        canMake?: number;
    };
    /** Stock count corrected directly (materials are not used). */
    design_stock_set: DesignRef & {
        variantId?: string;
        variantName?: string;
        from: number;
        to: number;
        durationMs: number;
    };
    design_stock_set_failed: DesignRef & { variantId?: string; variantName?: string; to: number } & Failure;
    inventory_variant_selected: DesignRef & {
        variantId: string;
        variantName: string;
        inStock: number;
        price: number;
    };
    /** The price breakdown showed a margin: price against materials and labour cost. */
    margin_shown: {
        designName: string;
        price: number;
        materialCost: number;
        labourCost: number;
        totalCost: number;
        profitAmount: number;
        marginPercent: number;
        configuredMarginPercent: number;
        hourlyWage: number;
        timeRequired: string;
    };
    design_price_edited: {
        designName: string;
        from?: number;
        to?: number;
        materialCost: number;
        labourCost: number;
        marginPercent?: number;
    };
    suggested_price_used: { designName: string; suggested: number; from?: number };
    price_advice_requested: { designId: string };
    price_advice_completed: {
        designId: string;
        low: number;
        high: number;
        recommended: number;
        formulaPrice: number;
        materialCost: number;
        durationMs: number;
    };
    price_advice_failed: { designId: string; durationMs: number } & Failure;
    design_material_added: { materialId: string; materialName: string; required: number };
    design_material_changed: { materialId: string; materialName: string; from: number; to: number };
    design_material_removed: { materialId: string; materialName: string; required: number };
    variation_group_added: { groupCount: number };
    variation_group_removed: { groupName: string; optionCount: number; groupCount: number };
    variation_option_added: { groupName: string; materialName: string; optionCount: number };
    variation_option_removed: { groupName: string; materialName: string; optionCount: number };
    shopping_list_built: {
        count: number;
        designNames: string;
        items: string;
        totalQuantity: number;
        materialCount: number;
        materialNames: string;
        toBuyCount: number;
        toBuyNames: string;
        totalCost: number;
        durationMs: number;
    };
    shopping_list_build_failed: { count: number; designNames: string; items: string; durationMs: number } & Failure;
    shopping_list_item_added: DesignRef & { rowCount: number };
    shopping_list_item_removed: DesignRef & { variantName?: string; quantity: number; rowCount: number };
    shopping_list_item_changed: DesignRef & {
        field: 'design' | 'variant' | 'quantity';
        from: string | number;
        to: string | number;
    };
    shopping_list_copied: { lineCount: number; toBuyCount: number; totalCost: number };
    shopping_list_csv_downloaded: { lineCount: number; toBuyCount: number; totalCost: number };
    shopping_list_material_link_clicked: MaterialRef & { purchaseUrl: string; packsToBuy: number };
    // --- Board, settings, Etsy connection, sales ---
    /** Generic: a filter on any list or board changed. `from` / `to` are the old and new values as text. */
    list_filter_changed: { scope: string; filter: string; from: string; to: string; results?: number };
    list_sort_changed: { scope: string; sort: string; direction?: string };
    board_card_moved: {
        cardType: 'task';
        cardId: string;
        title: string;
        from: string;
        to: string;
        completed: boolean;
        durationMs: number;
    };
    board_task_completed: { cardId: string; title: string; subject: string; importance: string };
    board_card_created: {
        cardType: 'task' | 'goal';
        title: string;
        subject?: string;
        importance?: string;
        recurrence?: string;
        dueDate?: string;
        checklistCount?: number;
        descriptionLength?: number;
        targetValue?: number;
        unit?: string;
        source?: string;
        targetDate?: string;
        durationMs: number;
    };
    board_card_updated: {
        cardType: 'task' | 'goal';
        cardId: string;
        title: string;
        durationMs: number;
    } & ChangedFields;
    board_card_save_failed: {
        cardType: 'task' | 'goal';
        action: 'create' | 'update' | 'move' | 'favourite' | 'checklist';
        cardId?: string;
        title?: string;
    } & Failure;
    board_card_favourited: { cardType: 'task' | 'goal'; cardId: string; title: string; favourite: boolean };
    board_checklist_item_toggled: {
        taskId: string;
        taskTitle: string;
        itemId: string;
        itemText: string;
        done: boolean;
        doneCount: number;
        totalCount: number;
    };
    goal_synced: { goalId: string; title: string; source: string; currentValue?: number; durationMs: number };
    goal_sync_failed: { goalId: string; title: string; source: string; durationMs: number } & Failure;
    setting_changed: { key: string; from?: string | number | boolean; to?: string | number | boolean };
    settings_saved: ChangedFields & { durationMs: number };
    settings_save_failed: Failure;
    prices_recalculate_started: { trigger: 'save' | 'standalone'; designCount?: number };
    prices_recalculate_completed: {
        trigger: 'save' | 'standalone';
        updated: number;
        total: number;
        durationMs: number;
    };
    prices_recalculate_failed: { trigger: 'save' | 'standalone'; durationMs: number } & Failure;
    etsy_taxonomy_picked: { designType: string; taxonomyId: number; taxonomyName: string; previousId?: number };
    etsy_shipping_profile_chosen: { shippingProfileId?: number; shippingProfileName: string; auto: boolean };
    etsy_description_template_edited: { length: number; previousLength: number; template: string };
    etsy_connect_started: { reconnect: boolean };
    etsy_connect_completed: undefined;
    etsy_connect_failed: Failure & { stage: 'start' | 'redirect' };
    etsy_disconnected: { shopName?: string };
    etsy_disconnect_failed: { shopName?: string } & Failure;
    unmatched_etsy_sales_shown: { count: number; titles: string; transactionIds: string };
    etsy_listing_link_started: { etsyListingId: number; listingTitle?: string };
    // --- Drafts, images, rich text, sections ---
    draft_saved: {
        draftType: string;
        draftId: string;
        name: string;
        created: boolean;
        fieldsFilled: number;
        filledFields: string;
        hasImage: boolean;
        durationMs: number;
    };
    draft_save_failed: { draftType: string; draftId?: string; name: string; durationMs: number } & Failure;
    draft_restored: {
        draftType: string;
        draftId: string;
        name?: string;
        fieldsFilled: number;
        filledFields: string;
        hasImage: boolean;
    };
    draft_restore_failed: { draftType: string; draftId: string } & Failure;
    /** The draft was deleted by the form: once its design or material was saved. */
    draft_discarded: { draftType: string; draftId: string; name?: string; reason: string };
    image_added: {
        kind: string;
        count: number;
        fileNames: string;
        totalSize: number;
        source: 'picker' | 'drop';
        total: number;
    };
    image_removed: { kind: string; fileName: string; saved: boolean; remaining: number };
    image_viewed: { imageKey: string; imageAlt: string; title: string; index: number; count: number };
    rich_text_formatted: { action: string; active?: boolean };
    rich_text_edited: { length: number; words: number; durationMs: number };
    section_toggled: { section: string; open: boolean };
    data_exported: { export: string; fileName: string; sizeBytes: number; durationMs: number };
    data_export_failed: { export: string; durationMs: number } & Failure;
    tag_added: { tag: string; count: number };
    tag_removed: { tag: string; count: number };
    app_update_checked: { result: string; durationMs: number };
    app_update_started: undefined;
    app_update_dismissed: undefined;
}

export const EVENTS = {
    click: 'click',
    rageClick: 'rage_click',
    deadClick: 'dead_click',
    contextmenu: 'contextmenu',
    inputChanged: 'input_changed',
    fieldFocused: 'field_focused',
    fieldBlurred: 'field_blurred',
    formSubmitted: 'form_submitted',
    timeOnPage: 'time_on_page',
    scrollDepth: 'scroll_depth',
    tabHidden: 'tab_hidden',
    tabVisible: 'tab_visible',
    pageUnload: 'page_unload',
    routeChanged: 'route_changed',
    resourceError: 'resource_error',
    jsError: 'js_error',
    unhandledRejection: 'unhandled_rejection',
    consoleError: 'console_error',
    apiRequest: 'api_request',
    webVital: 'web_vital',
    copy: 'copy',
    cut: 'cut',
    paste: 'paste',
    keyboardShortcut: 'keyboard_shortcut',
    beforePrint: 'beforeprint',
    online: 'online',
    offline: 'offline',
    pwaInstalled: 'pwa_installed',
    windowResized: 'window_resized',
    swUpdateAvailable: 'sw_update_available',

    designViewed: 'design_viewed',
    designCreateSubmitted: 'design_create_submitted',
    designCreated: 'design_created',
    designCreateFailed: 'design_create_failed',
    designUpdated: 'design_updated',
    designUpdateFailed: 'design_update_failed',
    designDeleted: 'design_deleted',
    designDeleteFailed: 'design_delete_failed',
    favouriteAdded: 'favourite_added',
    favouriteRemoved: 'favourite_removed',

    searchPerformed: 'search_performed',
    imageUploadStarted: 'image_upload_started',
    imageUploadCompleted: 'image_upload_completed',
    imageUploadFailed: 'image_upload_failed',
    registerCompleted: 'register_completed',
    registerFailed: 'register_failed',

    etsyPushStarted: 'etsy_push_started',
    etsyPushCompleted: 'etsy_push_completed',
    etsyPushFailed: 'etsy_push_failed',
    etsyQuantitySynced: 'etsy_quantity_synced',
    etsyQuantitySyncFailed: 'etsy_quantity_sync_failed',
    etsyListingImported: 'etsy_listing_imported',
    etsyListingImportFailed: 'etsy_listing_import_failed',
    etsyListingGenerationStarted: 'etsy_listing_generation_started',
    etsyListingGenerationCompleted: 'etsy_listing_generation_completed',
    etsyListingGenerationFailed: 'etsy_listing_generation_failed',
    etsyListingGenerationResolved: 'etsy_listing_generation_resolved',

    listingCopyProposed: 'listing_copy_proposed',
    listingCopyProposalFailed: 'listing_copy_proposal_failed',
    listingCopyAccepted: 'listing_copy_accepted',
    listingCopyAcceptFailed: 'listing_copy_accept_failed',
    listingCopySkipped: 'listing_copy_skipped',

    toastShown: 'toast_shown',
    emptyStateShown: 'empty_state_shown',
    validationError: 'validation_error',
    dialogOpened: 'dialog_opened',
    dialogClosed: 'dialog_closed',

    loginCompleted: 'login_completed',
    loginFailed: 'login_failed',
    logout: 'logout',

    // --- Materials, stock and prices ---
    materialCreated: 'material_created',
    materialCreateFailed: 'material_create_failed',
    materialUpdated: 'material_updated',
    materialUpdateFailed: 'material_update_failed',
    materialDeleted: 'material_deleted',
    materialDeleteFailed: 'material_delete_failed',
    materialStockChanged: 'material_stock_changed',
    materialPriceChanged: 'material_price_changed',
    materialPricesRecalculated: 'material_prices_recalculated',
    materialPricesRecalculateFailed: 'material_prices_recalculate_failed',
    materialPricesRecalculateSkipped: 'material_prices_recalculate_skipped',
    materialBuyClicked: 'material_buy_clicked',
    materialsListShown: 'materials_list_shown',
    materialsPageChanged: 'materials_page_changed',
    materialsPageSizeChanged: 'materials_page_size_changed',
    lowStockMaterialsShown: 'low_stock_materials_shown',
    stockOverviewShown: 'stock_overview_shown',
    designProduced: 'design_produced',
    designProduceFailed: 'design_produce_failed',
    designProduceBlocked: 'design_produce_blocked',
    designStockSet: 'design_stock_set',
    designStockSetFailed: 'design_stock_set_failed',
    inventoryVariantSelected: 'inventory_variant_selected',
    marginShown: 'margin_shown',
    designPriceEdited: 'design_price_edited',
    suggestedPriceUsed: 'suggested_price_used',
    priceAdviceRequested: 'price_advice_requested',
    priceAdviceCompleted: 'price_advice_completed',
    priceAdviceFailed: 'price_advice_failed',
    designMaterialAdded: 'design_material_added',
    designMaterialChanged: 'design_material_changed',
    designMaterialRemoved: 'design_material_removed',
    variationGroupAdded: 'variation_group_added',
    variationGroupRemoved: 'variation_group_removed',
    variationOptionAdded: 'variation_option_added',
    variationOptionRemoved: 'variation_option_removed',
    shoppingListBuilt: 'shopping_list_built',
    shoppingListBuildFailed: 'shopping_list_build_failed',
    shoppingListItemAdded: 'shopping_list_item_added',
    shoppingListItemRemoved: 'shopping_list_item_removed',
    shoppingListItemChanged: 'shopping_list_item_changed',
    shoppingListCopied: 'shopping_list_copied',
    shoppingListCsvDownloaded: 'shopping_list_csv_downloaded',
    shoppingListMaterialLinkClicked: 'shopping_list_material_link_clicked',
    // --- Board, settings, Etsy connection, sales ---
    listFilterChanged: 'list_filter_changed',
    listSortChanged: 'list_sort_changed',
    boardCardMoved: 'board_card_moved',
    boardTaskCompleted: 'board_task_completed',
    boardCardCreated: 'board_card_created',
    boardCardUpdated: 'board_card_updated',
    boardCardSaveFailed: 'board_card_save_failed',
    boardCardFavourited: 'board_card_favourited',
    boardChecklistItemToggled: 'board_checklist_item_toggled',
    goalSynced: 'goal_synced',
    goalSyncFailed: 'goal_sync_failed',
    settingChanged: 'setting_changed',
    settingsSaved: 'settings_saved',
    settingsSaveFailed: 'settings_save_failed',
    pricesRecalculateStarted: 'prices_recalculate_started',
    pricesRecalculateCompleted: 'prices_recalculate_completed',
    pricesRecalculateFailed: 'prices_recalculate_failed',
    etsyTaxonomyPicked: 'etsy_taxonomy_picked',
    etsyShippingProfileChosen: 'etsy_shipping_profile_chosen',
    etsyDescriptionTemplateEdited: 'etsy_description_template_edited',
    etsyConnectStarted: 'etsy_connect_started',
    etsyConnectCompleted: 'etsy_connect_completed',
    etsyConnectFailed: 'etsy_connect_failed',
    etsyDisconnected: 'etsy_disconnected',
    etsyDisconnectFailed: 'etsy_disconnect_failed',
    unmatchedEtsySalesShown: 'unmatched_etsy_sales_shown',
    etsyListingLinkStarted: 'etsy_listing_link_started',
    // --- Drafts, images, rich text, sections ---
    draftSaved: 'draft_saved',
    draftSaveFailed: 'draft_save_failed',
    draftRestored: 'draft_restored',
    draftRestoreFailed: 'draft_restore_failed',
    draftDiscarded: 'draft_discarded',
    imageAdded: 'image_added',
    imageRemoved: 'image_removed',
    imageViewed: 'image_viewed',
    richTextFormatted: 'rich_text_formatted',
    richTextEdited: 'rich_text_edited',
    sectionToggled: 'section_toggled',
    dataExported: 'data_exported',
    dataExportFailed: 'data_export_failed',
    tagAdded: 'tag_added',
    tagRemoved: 'tag_removed',
    appUpdateChecked: 'app_update_checked',
    appUpdateStarted: 'app_update_started',
    appUpdateDismissed: 'app_update_dismissed',
} as const satisfies Record<string, keyof EventPayloads>;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

/** The arguments after the event name: none when the event carries no payload. */
export type EventArgs<N extends EventName> = EventPayloads[N] extends undefined ? [] : [data: EventPayloads[N]];
