# Analytics

The web app reports to a self-hosted Umami v3 instance (same-origin `/pulse`; the host and website id come from `/config.json`). This is an internal tool with one user, so it captures everything: there is no consent banner and no redaction apart from passwords. Nothing is sent when `analytics.enabled` is `false`, the host is missing, or the visitor has `localStorage['umami.disabled']` set.

Code: `packages/web/src/utils/analytics/`.

| File | What |
|---|---|
| `index.ts` | The wrapper: `track`, `identify`, `startReplay`, `setSuperProperties`. Loads `<host>/p.js`, holds up to 200 events (and the latest identity) until it has loaded, then loads `<host>/recorder.js` and starts session replay. |
| `autoCapture.ts` | Installed from `index.tsx` after `loadTracker()`. Everything below that no component asks for. |
| `payload.ts` | Event data is flattened to dotted keys, strings are cut to 500 characters (Umami's limit), only strings, numbers and booleans are kept, at most 50 properties. |
| `urlPattern.ts`, `selector.ts`, `fields.ts`, `clickDetector.ts`, `eventDetails.ts` | The pure parts (path and route patterns, CSS paths, field values, rage/dead clicks, error and shortcut helpers), each with unit tests. |
| `components/AnalyticsIdentity` | Calls `identify(userId, claims)` after login, on a login switch and on every token refresh. |

## On every event (super-properties)

`route` (pattern, e.g. `/designs/:id`), `pathname`, `search`, `viewport`, `screen`, `dpr`, `colorScheme`, `language`, `timezone`, `online`, `connection.{effectiveType,downlink,rtt,saveData}`, `appVersion`, `standalone` (installed PWA), `visibility`. An event's own data wins when a key clashes.

## Automatic events

| Event | Fields |
|---|---|
| `click` | `tag`, `role`, `aria-label`, `text`, `id`, `name`, `data-testid`, `href`, `selector`, `x`, `y` |
| `rage_click`, `dead_click` | as `click`. Rage: three clicks on one element within 700 ms. Dead: a button or link click with no DOM change and no route change within 1 s |
| `field_focused`, `field_blurred`, `input_changed` | `field_name`, `field_type`, `field_label`, `form_id`, `form_name`, `value` (full text, checkbox state, chosen option), `time_in_field_ms` (blur), `input_events` (change). Text input is debounced to 800 ms per field |
| `form_submitted` | `form_id`, `form_name`, `action`, `method`, `field_count`, `values.<field>` |
| `scroll_depth` | `depth` (25, 50, 75 or 100, once per route view), `milestones`, `percent` |
| `time_on_page`, `tab_hidden`, `tab_visible`, `page_unload` | active milliseconds per route view (on tab hide, page hide and route change), `hidden_ms`, `session_ms` |
| `route_changed` | `from`, `to`, `from_route`, `to_route`, `trigger`, `navigation_duration_ms` (until the new view has painted) |
| `js_error`, `unhandled_rejection`, `console_error`, `resource_error` | `message`, `name`, `stack` (top 5 frames), `source`, `line`, `col`; `tag` and `url` for resources |
| `api_request` | `method`, `path` (ids as `:id`), `url`, `status`, `ok`, `duration_ms`, `request_size`, `response_size`, `error_message` on failure. Only the app's own `/api/*` calls, never `/api/logs` or the analytics host |
| `web_vital` | `metric` (LCP, CLS, INP, FCP, TTFB), `value`, `rating`, `delta`, `navigation_type` |
| `copy`, `cut`, `paste`, `contextmenu`, `keyboard_shortcut`, `beforeprint`, `online`, `offline`, `pwa_installed`, `sw_update_available`, `window_resized` | clipboard text and length, the shortcut as `Ctrl+K` (modifier combinations only, never plain typing), old and new window size |

Everything a component reports is a product event, listed below.

## Product events

Every event name lives in one map, `EVENTS`, in `packages/web/src/utils/analytics/events.ts`, next to `EventPayloads`, the payload type of each event. `track(EVENTS.designCreated, { ... })` only compiles for a declared event with its declared payload, so a call cannot drift from this list. To add an event: declare its payload in `EventPayloads`, add its name to `EVENTS`, call `track(EVENTS.x, ...)`, and add a row below. Payloads carry names and full values (design and material names, search text, prices, error messages), not just ids; lists are joined into one comma separated string (`materialNames: 'Silver Spacer, Amethyst Bead'`).

Shared payload shapes, used in the tables as shorthand where they are spelled out:

| Shape | Fields |
|---|---|
| design | `designId`, `designName` |
| `*_failed` | `errorMessage` (the thrown message, such as `Response was not ok 502: Bad Gateway`) |
| started to completed pairs | `durationMs` on the completed and failed event |
| changed fields | `changedFields` (comma separated names), `changedCount`, and for updates `changes.<field>.from` / `changes.<field>.to` (lists and objects as JSON text, empty values left out). Computed by `diffFields` in `utils/analytics/diff.ts`: `null`, `undefined`, `''` and `[]` all count as "not set", so only real edits are listed |

`design_created` reports `changedFields` against an empty form (the fields the user filled in) and the full field set (`designType`, `price`, `materialNames`, `imageCount`, `variantCount`, and so on). `design_updated` reports the fields that differ from the saved design.

Not covered because the app has no such feature: duplicating a design, reordering images (photos can only be added and removed), sorting any list other than materials, deleting tasks or goals, dismissing an unmatched sale. The prompt sent to the AI is built on the server; `etsy_listing_generation_started` records its inputs (materials and photo count) and `etsy_listing_generation_completed` the full result.

How dialogs are left (`dialog_closed.how`): `escape` for the Escape key, `outside` for a press on the page behind, `cancel` for a button labelled Cancel, Close, Back, No or Dismiss, `confirm` for any other button in the dialog, `close` when the app closed it itself.

### Designs

| Event | Payload | Fires in |
|---|---|---|
| `design_viewed` | designId, designName, source, designType, price, materialNames, etsyListingId | `pages/ViewDesign/index.tsx` |
| `design_create_submitted` | designName | `pages/AddDesign/index.tsx` |
| `design_created` | designName, designType, price, timeRequired, totalMaterialCosts, materialNames, materialCount, imageCount, variantCount, catalogueOnly, lowStockThreshold, descriptionLength, makingNotesLength, changedFields, changedCount, changes, durationMs, draftId | `pages/AddDesign/index.tsx` |
| `design_create_failed` | designName, errorMessage | `pages/AddDesign/index.tsx` |
| `design_updated` | designId, designName, changedFields, changedCount, changes, durationMs | `components/EditDesignDialog/index.tsx` |
| `design_update_failed` | designId, designName, errorMessage | `components/EditDesignDialog/index.tsx` |
| `design_deleted` | designId, designName, designType, totalQuantity | `components/DesignCard/index.tsx` |
| `design_delete_failed` | designId, designName, errorMessage | `components/DesignCard/index.tsx` |
| `favourite_added` | designId, designName | `components/DesignCard/index.tsx` |
| `favourite_removed` | designId, designName | `components/DesignCard/index.tsx` |

### Search, images, registration

| Event | Payload | Fires in |
|---|---|---|
| `search_performed` | scope, results, searchQuery | `hooks/useSearchAnalytics.ts` |
| `image_upload_started` | count, fileName, fileSize, mimeType | `components/RichTextEditor/index.tsx`, `hooks/useDraftAutosave.ts` |
| `image_upload_completed` | count, fileName, fileSize, mimeType, durationMs | `components/RichTextEditor/index.tsx`, `hooks/useDraftAutosave.ts` |
| `image_upload_failed` | count, fileName, fileSize, mimeType, durationMs, errorMessage | `components/RichTextEditor/index.tsx`, `hooks/useDraftAutosave.ts` |
| `register_completed` | username | `components/RegisterForm/index.tsx` |
| `register_failed` | username, errorMessage | `hooks/useAuthSubmit.ts` |

### Etsy

| Event | Payload | Fires in |
|---|---|---|
| `etsy_push_started` | designId, designName, listingTitle, price, tagCount, resume | `hooks/useEtsyPush.ts` |
| `etsy_push_completed` | designId, designName, listingTitle, price, etsyListingId, durationMs | `hooks/useEtsyPush.ts` |
| `etsy_push_failed` | designId, designName, listingTitle, price, durationMs, errorMessage | `hooks/useEtsyPush.ts` |
| `etsy_quantity_synced` | designId, designName, quantity, etsyListingId, durationMs | `hooks/useEtsySyncQuantity.ts` |
| `etsy_quantity_sync_failed` | designId, designName, durationMs, errorMessage | `hooks/useEtsySyncQuantity.ts` |
| `etsy_listing_imported` | action (created/linked), etsyListingId, listingTitle, designId, designName, variantWarnings, durationMs | `hooks/useEtsyReconcile.ts` |
| `etsy_listing_import_failed` | action (created/linked), etsyListingId, listingTitle, designId, designName, durationMs, errorMessage | `hooks/useEtsyReconcile.ts` |
| `etsy_listing_generation_started` | designId, designName, materialNames, imageCount | `hooks/useGenerateEtsyListing.ts` |
| `etsy_listing_generation_completed` | designId, designName, durationMs, listingTitle, titleLength, description, descriptionLength, tagCount, tags | `hooks/useGenerateEtsyListing.ts` |
| `etsy_listing_generation_failed` | designId, designName, durationMs, errorMessage | `hooks/useGenerateEtsyListing.ts` |
| `etsy_listing_generation_resolved` | designId, designName, outcome (accepted/edited), editedFields | `components/EtsyPushDialog/index.tsx` |
| `listing_copy_proposed` | etsyListingId, listingTitle, proposedTitle, proposedTags, durationMs | `components/ListingCopyRefresh/index.tsx` |
| `listing_copy_proposal_failed` | etsyListingId, listingTitle, durationMs, errorMessage | `components/ListingCopyRefresh/index.tsx` |
| `listing_copy_accepted` | etsyListingId, listingTitle, proposedTitle, durationMs | `components/ListingCopyRefresh/index.tsx` |
| `listing_copy_accept_failed` | etsyListingId, listingTitle, durationMs, errorMessage | `components/ListingCopyRefresh/index.tsx` |
| `listing_copy_skipped` | etsyListingId, listingTitle | `components/ListingCopyRefresh/index.tsx` |

### Generic: what the user saw

| Event | Payload | Fires in |
|---|---|---|
| `toast_shown` | type, title, text | `context/Alert/index.tsx` |
| `empty_state_shown` | title, body | `components/StateView/index.tsx` |
| `validation_error` | field, message | `components/AuthFormBase/index.tsx`, `components/ui/form.tsx` |
| `dialog_opened` | dialog | `hooks/useDialogAnalytics.ts` |
| `dialog_closed` | dialog, how (confirm/cancel/escape/outside/close), openMs | `hooks/useDialogAnalytics.ts` |

### Account

| Event | Payload | Fires in |
|---|---|---|
| `login_completed` | username | `components/LoginForm/index.tsx` |
| `login_failed` | username, errorMessage | `hooks/useAuthSubmit.ts` |
| `logout` | (none) | `components/UserInfo/index.tsx` |

### Materials, stock and prices

| Event | Payload | Fires in |
|---|---|---|
| `material_created` | Omit<MaterialDetails, 'materialId'>, packs, durationMs | `pages/AddMaterial/index.tsx` |
| `material_create_failed` | materialName, materialType, errorMessage | `pages/AddMaterial/index.tsx` |
| `material_updated` | materialId, materialName, changedFields, changedCount, changes, materialType, priceChanged, affectedDesignsCount, durationMs | `components/MaterialUpdateForm/index.tsx` |
| `material_update_failed` | materialId, materialName, materialType, errorMessage | `components/MaterialUpdateForm/index.tsx` |
| `material_deleted` | materialId, materialName, materialType, brand, materialCode, purchaseUrl, pricePerPack, packSize, quantity, lowStockThreshold | `components/MaterialsLedger/index.tsx` |
| `material_delete_failed` | materialId, materialName, materialType, errorMessage | `components/MaterialsLedger/index.tsx` |
| `material_stock_changed` | materialId, materialName, materialType, from, to, addedPacks | `components/MaterialUpdateForm/index.tsx` |
| `material_price_changed` | materialId, materialName, materialType, from, to, affectedDesignsCount | `components/MaterialUpdateForm/index.tsx` |
| `material_prices_recalculated` | materialId, materialName, updated, total, durationMs | `components/MaterialUpdateForm/index.tsx` |
| `material_prices_recalculate_failed` | materialId, materialName, durationMs, errorMessage | `components/MaterialUpdateForm/index.tsx` |
| `material_prices_recalculate_skipped` | materialId, materialName, affectedDesignsCount | `components/MaterialUpdateForm/index.tsx` |
| `material_buy_clicked` | materialId, materialName, purchaseUrl | `components/MaterialsLedger/MaterialRowMenu.tsx` |
| `materials_list_shown` | count, wireCount, beadCount, chainCount, earHookCount, lowStockCount, lowStockNames | `pages/Materials/index.tsx` |
| `materials_page_changed` | from, to, pageSize, totalPages | `components/MaterialsTable/index.tsx` |
| `materials_page_size_changed` | from, to | `components/MaterialsTable/index.tsx` |
| `low_stock_materials_shown` | count, names | `components/StockSidePanel/index.tsx` |
| `stock_overview_shown` | designCount, outOfStockCount, outOfStockNames, lowStockCount, lowStockNames, producibleCount, producibleNames, notOnEtsyCount | `pages/Home/index.tsx` |
| `design_produced` | designId, designName, variantId, variantName, quantity, from, to, materialsUsed, durationMs | `components/InventoryDialog/index.tsx` |
| `design_produce_failed` | designId, designName, variantId, variantName, quantity, errorMessage | `components/InventoryDialog/index.tsx` |
| `design_produce_blocked` | designId, designName, variantId, variantName, quantity, reason (no_variant/not_enough_materials), canMake | `components/InventoryDialog/index.tsx` |
| `design_stock_set` | designId, designName, variantId, variantName, from, to, durationMs | `components/InventoryDialog/index.tsx` |
| `design_stock_set_failed` | designId, designName, variantId, variantName, to, errorMessage | `components/InventoryDialog/index.tsx` |
| `inventory_variant_selected` | designId, designName, variantId, variantName, inStock, price | `components/InventoryDialog/index.tsx` |
| `margin_shown` | designName, price, materialCost, labourCost, totalCost, profitAmount, marginPercent, configuredMarginPercent, hourlyWage, timeRequired | `components/PriceBreakdown/index.tsx` |
| `design_price_edited` | designName, from, to, materialCost, labourCost, marginPercent | `components/DesignForm/sections/PriceSection.tsx` |
| `suggested_price_used` | designName, suggested, from | `components/DesignForm/sections/PriceSection.tsx` |
| `price_advice_requested` | designId | `components/PriceAdvice/index.tsx` |
| `price_advice_completed` | designId, low, high, recommended, formulaPrice, materialCost, durationMs | `components/PriceAdvice/index.tsx` |
| `price_advice_failed` | designId, durationMs, errorMessage | `components/PriceAdvice/index.tsx` |
| `design_material_added` | materialId, materialName, required | `components/AddMaterialsTable/index.tsx` |
| `design_material_changed` | materialId, materialName, from, to | `components/AddMaterialsTable/index.tsx` |
| `design_material_removed` | materialId, materialName, required | `components/AddMaterialsTable/index.tsx` |
| `variation_group_added` | groupCount | `components/VariationGroupBuilder/index.tsx` |
| `variation_group_removed` | groupName, optionCount, groupCount | `components/VariationGroupBuilder/index.tsx` |
| `variation_option_added` | groupName, materialName, optionCount | `components/VariationGroupBuilder/index.tsx` |
| `variation_option_removed` | groupName, materialName, optionCount | `components/VariationGroupBuilder/index.tsx` |
| `shopping_list_built` | count, designNames, items, totalQuantity, materialCount, materialNames, toBuyCount, toBuyNames, totalCost, durationMs | `pages/ShoppingList/index.tsx` |
| `shopping_list_build_failed` | count, designNames, items, durationMs, errorMessage | `pages/ShoppingList/index.tsx` |
| `shopping_list_item_added` | designId, designName, rowCount | `pages/ShoppingList/index.tsx` |
| `shopping_list_item_removed` | designId, designName, variantName, quantity, rowCount | `pages/ShoppingList/index.tsx` |
| `shopping_list_item_changed` | designId, designName, field (design/variant/quantity), from: string \| number, to: string \| number | `pages/ShoppingList/index.tsx` |
| `shopping_list_copied` | lineCount, toBuyCount, totalCost | `pages/ShoppingList/index.tsx` |
| `shopping_list_csv_downloaded` | lineCount, toBuyCount, totalCost | `pages/ShoppingList/index.tsx` |
| `shopping_list_material_link_clicked` | materialId, materialName, purchaseUrl, packsToBuy | `pages/ShoppingList/index.tsx` |

### Board, settings, Etsy connection, sales

| Event | Payload | Fires in |
|---|---|---|
| `list_filter_changed` | scope, filter, from, to, results | `components/MaterialsTable/index.tsx`, `components/SalesDashboard/index.tsx`, `pages/Board/index.tsx`, `pages/Designs/index.tsx` |
| `list_sort_changed` | scope, sort, direction | `components/MaterialsTable/index.tsx` |
| `board_card_moved` | cardType (task), cardId, title, from, to, completed, durationMs | `pages/Board/index.tsx` |
| `board_task_completed` | cardId, title, subject, importance | `pages/Board/index.tsx` |
| `board_card_created` | cardType (task/goal), title, subject, importance, recurrence, dueDate, checklistCount, descriptionLength, targetValue, unit, source, targetDate, durationMs | `components/GoalProgress/AddGoalDialog.tsx`, `components/TaskBoard/AddTaskDialog.tsx` |
| `board_card_updated` | cardType (task/goal), cardId, title, durationMs, changedFields, changedCount, changes | `components/GoalProgress/EditGoalDialog.tsx`, `components/TaskBoard/EditTaskDialog.tsx` |
| `board_card_save_failed` | cardType (task/goal), action (create/update/move/favourite/checklist), cardId, title, errorMessage | `components/BoardForm/index.tsx`, `pages/Board/index.tsx` |
| `board_card_favourited` | cardType (task/goal), cardId, title, favourite | `pages/Board/index.tsx` |
| `board_checklist_item_toggled` | taskId, taskTitle, itemId, itemText, done, doneCount, totalCount | `pages/Board/index.tsx` |
| `goal_synced` | goalId, title, source, currentValue, durationMs | `components/GoalProgress/index.tsx` |
| `goal_sync_failed` | goalId, title, source, durationMs, errorMessage | `components/GoalProgress/index.tsx` |
| `setting_changed` | key, from: string \| number \| boolean, to: string \| number \| boolean | `pages/Settings/index.tsx` |
| `settings_saved` | changedFields, changedCount, changes, durationMs | `pages/Settings/index.tsx` |
| `settings_save_failed` | errorMessage | `pages/Settings/index.tsx` |
| `prices_recalculate_started` | trigger (save/standalone), designCount | `pages/Settings/index.tsx` |
| `prices_recalculate_completed` | trigger (save/standalone), updated, total, durationMs | `pages/Settings/index.tsx` |
| `prices_recalculate_failed` | trigger (save/standalone), durationMs, errorMessage | `pages/Settings/index.tsx` |
| `etsy_taxonomy_picked` | designType, taxonomyId, taxonomyName, previousId | `pages/Settings/index.tsx` |
| `etsy_shipping_profile_chosen` | shippingProfileId, shippingProfileName, auto | `pages/Settings/index.tsx` |
| `etsy_description_template_edited` | length, previousLength, template | `pages/Settings/index.tsx` |
| `etsy_connect_started` | reconnect | `hooks/useEtsyConnection.ts` |
| `etsy_connect_completed` | (none) | `pages/Settings/index.tsx` |
| `etsy_connect_failed` | errorMessage, stage (start/redirect) | `hooks/useEtsyConnection.ts`, `pages/Settings/index.tsx` |
| `etsy_disconnected` | shopName | `hooks/useEtsyConnection.ts` |
| `etsy_disconnect_failed` | shopName, errorMessage | `hooks/useEtsyConnection.ts` |
| `unmatched_etsy_sales_shown` | count, titles, transactionIds | `components/UnmatchedEtsySales/index.tsx` |
| `etsy_listing_link_started` | etsyListingId, listingTitle | `pages/Listings/index.tsx` |

### Drafts, images, rich text, sections

| Event | Payload | Fires in |
|---|---|---|
| `draft_saved` | draftType, draftId, name, created, fieldsFilled, filledFields, hasImage, durationMs | `hooks/useDraftAutosave.ts` |
| `draft_save_failed` | draftType, draftId, name, durationMs, errorMessage | `hooks/useDraftAutosave.ts` |
| `draft_restored` | draftType, draftId, name, fieldsFilled, filledFields, hasImage | `hooks/useDraftPage.ts` |
| `draft_restore_failed` | draftType, draftId, errorMessage | `hooks/useDraftPage.ts` |
| `draft_discarded` | draftType, draftId, name, reason | `hooks/useDraftAutosave.ts`, `pages/Designs/index.tsx` |
| `image_added` | kind, count, fileNames, totalSize, source (picker/drop), total | `components/MultiImageUpload/index.tsx` |
| `image_removed` | kind, fileName, saved, remaining | `components/MultiImageUpload/index.tsx` |
| `image_viewed` | imageKey, imageAlt, title, index, count | `components/ImageLightbox/index.tsx` |
| `rich_text_formatted` | action, active | `components/RichTextEditor/index.tsx` |
| `rich_text_edited` | length, words, durationMs | `components/RichTextEditor/index.tsx` |
| `section_toggled` | section, open | `components/DesignForm/sections/MoreOptions.tsx` |
| `data_exported` | export, fileName, sizeBytes, durationMs | `components/DataExport/index.tsx` |
| `data_export_failed` | export, durationMs, errorMessage | `components/DataExport/index.tsx` |
| `tag_added` | tag, count | `components/TagInput/index.tsx` |
| `tag_removed` | tag, count | `components/TagInput/index.tsx` |
| `app_update_checked` | result, durationMs | `contexts/PWAContext.tsx` |
| `app_update_started` | (none) | `contexts/PWAContext.tsx` |
| `app_update_dismissed` | (none) | `contexts/PWAContext.tsx` |

## Funnels to build in Umami

| Funnel | Steps |
|---|---|
| Add a design | `route_changed` to `/addDesign` -> `draft_saved` -> `design_create_submitted` -> `design_created` |
| Design to Etsy | `design_created` -> `design_viewed` -> `dialog_opened` (`dialog` = Send to Etsy) -> `etsy_push_started` -> `etsy_push_completed` |
| AI listing copy | `etsy_listing_generation_started` -> `etsy_listing_generation_completed` -> `etsy_listing_generation_resolved` -> `etsy_push_completed` |
| Import from Etsy | `etsy_listing_link_started` -> `etsy_listing_imported` |
| Restock | `low_stock_materials_shown` -> `shopping_list_built` -> `shopping_list_material_link_clicked` -> `material_stock_changed` |
| Produce | `design_viewed` -> `dialog_opened` (`dialog` = Manage inventory) -> `design_produced` |
| Connect Etsy | `etsy_connect_started` -> `etsy_connect_completed` |
| Sign up | `register_completed` -> `design_created` |

## Questions this data should answer

- Where do design drafts stall? Compare `draft_saved` fields (`filledFields`) with `design_created`, and look at `draft_discarded` and `draft_restored`.
- Which fields change most when a design is edited (`design_updated.changedFields`), and does the price move after the margin is shown (`margin_shown`, `design_price_edited`, `suggested_price_used`)?
- Which materials go into designs that get listed, and which low-stock materials are restocked (`material_stock_changed`) versus ignored?
- How often is AI copy used as written, edited, or discarded (`etsy_listing_generation_resolved.outcome`), and how long does it take (`durationMs`)?
- Why do Etsy pushes fail (`etsy_push_failed.errorMessage`), and how long do successful ones take?
- Which forms fail validation, on which field and message (`validation_error`), and which toasts and empty states do people hit (`toast_shown`, `empty_state_shown`)?
- Which dialogs are opened and cancelled without confirming (`dialog_closed.how`)?
- Which board columns do cards move between, how long do they sit (`board_card_moved`), and which settings are changed (`setting_changed`)?
- What do searches look for and find nothing (`search_performed.searchQuery` with `results` 0)?
- Which screens are slow or broken (`api_request.duration_ms`, `error_message`, `js_error`)?

## Passwords

A password field's value is never sent: it appears as `[password]` in `input_changed`, `field_blurred`, `form_submitted` and clipboard events, and keystrokes in it are not reported as shortcuts.

## Session replay

`startReplay()` runs once the tracker has loaded. Whether the recorder records is decided by the Umami website settings, which the operator controls.

## Sending on page hide

Umami's tracker posts with a keepalive `fetch`, so `time_on_page` and `page_unload` fired from `visibilitychange` and `pagehide` survive the page going away.

## Heatmap preview

Umami's heatmap view frames the recorded page at `https://jewellery-catalogue.imapps.uk/<path>` inside `https://analytics.imapps.uk` and draws click and scroll data on top. A frame on another origin has no session (the auth refresh to the auth service is a third-party cookie request), so without help every route would show the login page. The app detects that it runs in a cross-origin frame and shows the real screen from fixtures instead.

Code: `packages/web/src/heatmapPreview/`.

| File | What |
|---|---|
| `isHeatmapPreview.ts` | True when `window.top.location` cannot be read, which is the case in a cross-origin frame. |
| `installPreviewApi.ts` | Installed first thing in `index.tsx` when `isHeatmapPreview`. A `window.fetch` shim that answers the auth refresh with `{ accessToken }` (an unsigned token that decodes to a placeholder user, so `ProtectedRoute` lets every page through), serves each read-only `GET /api/*` from `fixtures.ts`, answers `POST /api/logs` with 204 and `POST /api/shopping-list` (a read that only computes) from a fixture, and returns 404 for everything else under `/api/` (writes, Etsy OAuth, AI calls, exports). Requests to other origins and paths outside `/api/` (`/config.json`, assets) pass through unchanged. |
| `fixtures.ts` | Placeholder data typed with `@jewellery-catalogue/types`: a dozen designs ("Sample pendant 1") with varied status, stock, price and Etsy link, fifteen materials with one low on stock, board tasks and goals, a sales report, Etsy listings and one unmatched sale. Any id under `/api/designs/<id>` or `/api/materials/<id>` resolves to a fixture under that id, so every recorded route renders. Images are an SVG placeholder: `<img>` tags bypass `fetch`, so `getImageSrc` returns it inline in the preview. |

The preview never records: `trackerConfig()` in `utils/analytics/index.ts` returns null when `isHeatmapPreview`, so the tracker and recorder are not loaded in the frame.

**A new read-only `GET /api/*` endpoint that a page loads on open needs a fixture.** Add the data to `fixtures.ts` and the path to `installPreviewApi.ts`, otherwise the frame gets a 404 and the page shows its error state in the heatmap. `tests/e2e/heatmap-preview.spec.ts` opens the main pages in a cross-origin frame and fails if one shows the login form or reaches the real API or auth host.

## Content-Security-Policy

`packages/web/nginx.conf` sends `Content-Security-Policy: frame-ancestors 'self' https://analytics.imapps.uk` on the HTML responses, so the Umami heatmap view can frame the app and no other site can. The app sets no other policy. If one is added, it must allow scripts and `connect-src` from the `/pulse` host only, and keep that `frame-ancestors` directive.
