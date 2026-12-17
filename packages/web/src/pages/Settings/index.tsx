import { useAuth } from '@imapps/web-utils';
import { DesignType } from '@jewellery-catalogue/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { getDesignsQuery } from '@/api/endpoints/getDesigns';
import AppVersionCard from '@/components/AppVersionCard';
import { FormSection } from '@/components/FormSection';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DESIGN_TYPE_LABELS } from '@/lib/materialLabels';

import { DataExport } from '../../components/DataExport';
import { useEtsyConnection } from '../../hooks/useEtsyConnection';
import { useEtsyShippingProfiles } from '../../hooks/useEtsyShippingProfiles';
import { useEtsyTaxonomy } from '../../hooks/useEtsyTaxonomy';
import { useUserSettings } from '../../hooks/useUserSettings';
import { EVENTS, track } from '../../utils/analytics';
import { errorMessageOf } from '../../utils/analytics/describe';
import { diffFields } from '../../utils/analytics/diff';
import { getDefaultTaxonomyId } from '../../utils/getDefaultTaxonomyId';

const AUTO_SHIPPING = 'auto';

interface SettingsValues {
    hourlyWage: number;
    profitMargin: number;
    markupMultiplier: number;
    hourlyRate: number;
    etsyDescriptionTemplate: string;
    etsyTaxonomyMap: Record<string, number>;
    etsyShippingProfileId: number | null;
}

/** The settings as flat scalars, one key per design type for the taxonomy map, so a diff names the type that changed. */
const flattenSettings = ({ etsyTaxonomyMap, etsyShippingProfileId, ...rest }: SettingsValues) => ({
    ...rest,
    etsyShippingProfileId: etsyShippingProfileId ?? undefined,
    ...Object.fromEntries(Object.entries(etsyTaxonomyMap).map(([type, id]) => [`etsyTaxonomy.${type}`, id])),
});

/** Reports a saved settings form: one `setting_changed` per changed setting, then `settings_saved`. */
const trackSettingsSaved = (before: SettingsValues, after: SettingsValues, durationMs: number) => {
    const { changedFields, changes } = diffFields(flattenSettings(before), flattenSettings(after));

    for (const key of changedFields) track(EVENTS.settingChanged, { key, ...changes[key] });
    track(EVENTS.settingsSaved, {
        changedFields: changedFields.join(','),
        changedCount: changedFields.length,
        changes,
        durationMs,
    });
};

interface NumberFieldProps {
    id: string;
    label: string;
    maxWidth: string;
    prefix?: string;
    suffix: string;
    step: string;
    disabled: boolean;
    value: number | '';
    onChange: (value: number | '') => void;
}

const NumberField = ({ id, label, maxWidth, prefix, suffix, step, disabled, value, onChange }: NumberFieldProps) => (
    <div className="space-y-1.5">
        <Label htmlFor={id}>{label}</Label>
        <InputGroup className={maxWidth}>
            {prefix && (
                <InputGroupAddon align="inline-start">
                    <InputGroupText>{prefix}</InputGroupText>
                </InputGroupAddon>
            )}
            <InputGroupInput
                id={id}
                type="number"
                min="0"
                step={step}
                disabled={disabled}
                value={value}
                onChange={(e) => onChange(e.target.value === '' ? '' : parseFloat(e.target.value))}
            />
            <InputGroupAddon align="inline-end">
                <InputGroupText>{suffix}</InputGroupText>
            </InputGroupAddon>
        </InputGroup>
    </div>
);

const Settings = () => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();
    const [searchParams, setSearchParams] = useSearchParams();
    // Captured once on mount: the query param gets stripped from the URL right after,
    // so the banner has to live in state rather than being derived from searchParams directly.
    const [etsyRedirectResult] = useState(() => searchParams.get('etsy'));

    const {
        connected,
        shopName,
        broken,
        isLoading: etsyLoading,
        connect,
        isConnecting,
        disconnect,
        isDisconnecting,
    } = useEtsyConnection();

    const {
        hourlyWage,
        profitMargin,
        markupMultiplier,
        hourlyRate,
        etsyDescriptionTemplate,
        etsyTaxonomyMap,
        etsyShippingProfileId,
        makeToOrder,
        updateSettings,
        recalculate,
        isLoading: pricingLoading,
    } = useUserSettings();

    const { data: cachedDesigns } = useQuery({
        ...getDesignsQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const { options: taxonomyOptions, isLoading: taxonomyLoading } = useEtsyTaxonomy(connected);
    const { profiles: shippingProfiles, isLoading: shippingProfilesLoading } = useEtsyShippingProfiles(connected);

    const [localWage, setLocalWage] = useState<number | ''>(hourlyWage);
    const [localMargin, setLocalMargin] = useState<number | ''>(profitMargin);
    const [localMarkupMultiplier, setLocalMarkupMultiplier] = useState<number | ''>(markupMultiplier);
    const [localHourlyRate, setLocalHourlyRate] = useState<number | ''>(hourlyRate);
    const [localEtsyDescriptionTemplate, setLocalEtsyDescriptionTemplate] = useState(etsyDescriptionTemplate);
    const [localEtsyTaxonomyMap, setLocalEtsyTaxonomyMap] = useState<Record<string, number>>(etsyTaxonomyMap);
    const [localEtsyShippingProfileId, setLocalEtsyShippingProfileId] = useState<number | null>(etsyShippingProfileId);

    // The template as last reported (or loaded), so leaving the field only reports a real edit.
    const reportedTemplate = useRef(etsyDescriptionTemplate);

    const [pricingStatus, setPricingStatus] = useState<'idle' | 'saving' | 'recalculating' | 'success' | 'error'>(
        'idle'
    );

    const [pricingError, setPricingError] = useState('');
    const [pricingAction, setPricingAction] = useState<'save' | 'recalculate' | null>(null);
    const [recalculateResult, setRecalculateResult] = useState<{ updated: number; total: number } | null>(null);
    const [countWarning, setCountWarning] = useState(false);
    const [pendingPriceUpdate, setPendingPriceUpdate] = useState<{ count: number; standalone?: boolean } | null>(null);
    const pricingBusy = pricingStatus === 'saving' || pricingStatus === 'recalculating';
    // Set in the same commit as the first sync of the local values, so a field is never editable while it still
    // shows the defaults: an edit made in that window is replaced or appended to when the saved values land.
    const [pricingHydrated, setPricingHydrated] = useState(false);

    useEffect(() => {
        setLocalWage(hourlyWage);
        setLocalMargin(profitMargin);
        setLocalMarkupMultiplier(markupMultiplier);
        setLocalHourlyRate(hourlyRate);
        setLocalEtsyDescriptionTemplate(etsyDescriptionTemplate);
        setLocalEtsyTaxonomyMap(etsyTaxonomyMap);
        setLocalEtsyShippingProfileId(etsyShippingProfileId);

        if (!pricingLoading) setPricingHydrated(true);
        reportedTemplate.current = etsyDescriptionTemplate;
    }, [
        pricingLoading,
        hourlyWage,
        profitMargin,
        markupMultiplier,
        hourlyRate,
        etsyDescriptionTemplate,
        etsyTaxonomyMap,
        etsyShippingProfileId,
    ]);

    useEffect(() => {
        if (taxonomyLoading || taxonomyOptions.length === 0) return;

        setLocalEtsyTaxonomyMap((prev) => {
            let changed = false;
            const next = { ...prev };

            for (const designType of Object.values(DesignType)) {
                if (next[designType] === undefined) {
                    const defaultId = getDefaultTaxonomyId(designType, taxonomyOptions);

                    if (defaultId !== undefined) {
                        next[designType] = defaultId;
                        changed = true;
                    }
                }
            }

            return changed ? next : prev;
        });
    }, [taxonomyOptions, taxonomyLoading]);

    // biome-ignore lint/correctness/useExhaustiveDependencies: runs once on mount to strip the ?etsy param from the URL
    useEffect(() => {
        if (etsyRedirectResult === 'connected') track(EVENTS.etsyConnectCompleted);

        if (etsyRedirectResult === 'error') {
            track(EVENTS.etsyConnectFailed, { stage: 'redirect', errorMessage: 'Etsy sent back an error' });
        }

        if (etsyRedirectResult) {
            const next = new URLSearchParams(searchParams);
            next.delete('etsy');
            setSearchParams(next, { replace: true });
        }
    }, []);

    const handleConnect = async () => {
        const { url } = await connect();
        window.location.href = url;
    };

    const handleSavePricing = async (thenRecalculate: boolean) => {
        const wage = Number(localWage);
        const margin = Number(localMargin);

        if (Number.isNaN(wage) || Number.isNaN(margin)) return;

        setPricingAction(thenRecalculate ? 'recalculate' : 'save');
        setPricingStatus('saving');

        const trigger = pendingPriceUpdate?.standalone ? 'standalone' : 'save';
        const startedAt = performance.now();
        let stage: 'save' | 'recalculate' = 'save';
        let recalculateStartedAt = startedAt;

        try {
            const updated: SettingsValues = {
                hourlyWage: wage,
                profitMargin: margin,
                markupMultiplier: Number(localMarkupMultiplier),
                hourlyRate: Number(localHourlyRate),
                etsyDescriptionTemplate: localEtsyDescriptionTemplate,
                etsyTaxonomyMap: localEtsyTaxonomyMap,
                etsyShippingProfileId: localEtsyShippingProfileId,
            };

            await updateSettings(updated);
            trackSettingsSaved(
                {
                    hourlyWage,
                    profitMargin,
                    markupMultiplier,
                    hourlyRate,
                    etsyDescriptionTemplate,
                    etsyTaxonomyMap,
                    etsyShippingProfileId,
                },
                updated,
                Math.round(performance.now() - startedAt)
            );

            if (thenRecalculate) {
                stage = 'recalculate';
                recalculateStartedAt = performance.now();
                track(EVENTS.pricesRecalculateStarted, { trigger, designCount: pendingPriceUpdate?.count });
                setPricingStatus('recalculating');
                const result = await recalculate();
                track(EVENTS.pricesRecalculateCompleted, {
                    trigger,
                    updated: result.updated,
                    total: result.total,
                    durationMs: Math.round(performance.now() - recalculateStartedAt),
                });
                setRecalculateResult(result);
            } else {
                setRecalculateResult(null);
            }

            setPricingStatus('success');
        } catch (err) {
            if (stage === 'save') {
                track(EVENTS.settingsSaveFailed, { errorMessage: errorMessageOf(err) });
            } else {
                track(EVENTS.pricesRecalculateFailed, {
                    trigger,
                    durationMs: Math.round(performance.now() - recalculateStartedAt),
                    errorMessage: errorMessageOf(err),
                });
            }

            setPricingError(err instanceof Error ? err.message : 'Unknown error');
            setPricingStatus('error');
        }
    };

    const [makeToOrderError, setMakeToOrderError] = useState('');

    // Saves on its own with the stored values, so it never carries unsaved edits from the pricing form.
    const handleMakeToOrderChange = async (checked: boolean) => {
        setMakeToOrderError('');

        try {
            await updateSettings({
                hourlyWage,
                profitMargin,
                markupMultiplier,
                hourlyRate,
                etsyDescriptionTemplate,
                etsyTaxonomyMap,
                etsyShippingProfileId,
                makeToOrder: checked,
            });
            track(EVENTS.settingChanged, { key: 'makeToOrder', from: makeToOrder, to: checked });
        } catch (err) {
            track(EVENTS.settingsSaveFailed, { errorMessage: errorMessageOf(err) });
            setMakeToOrderError(err instanceof Error ? err.message : 'Unknown error');
        }
    };

    const fetchDesignCount = () =>
        queryClient
            .fetchQuery({ ...getDesignsQuery(() => accessToken, login, logout), staleTime: 0 })
            .then((designs) => designs.length);

    const handleSave = async (event: FormEvent) => {
        event.preventDefault();

        const wage = Number(localWage);
        const margin = Number(localMargin);

        if (Number.isNaN(wage) || Number.isNaN(margin)) return;

        setCountWarning(false);

        if (wage === hourlyWage && margin === profitMargin) {
            await handleSavePricing(false);

            return;
        }

        let count: number;

        try {
            count = await fetchDesignCount();
        } catch {
            await handleSavePricing(false);
            setCountWarning(true);

            return;
        }

        if (count === 0) {
            await handleSavePricing(false);

            return;
        }

        setPendingPriceUpdate({ count });
    };

    const handleUpdateAllPrices = async () => {
        setCountWarning(false);

        try {
            const count = await fetchDesignCount();

            if (count > 0) setPendingPriceUpdate({ count, standalone: true });
        } catch {
            setPricingError("Couldn't count your designs. Try again.");
            setPricingStatus('error');
        }
    };

    const shippingProfileLabel =
        localEtsyShippingProfileId === null
            ? shippingProfiles.length > 1
                ? undefined
                : "Auto (use the shop's only profile)"
            : shippingProfiles.find((p) => p.shippingProfileId === localEtsyShippingProfileId)?.title;

    const saveLabel =
        pricingStatus === 'saving'
            ? 'Saving…'
            : pricingStatus === 'recalculating'
              ? 'Updating suggested prices…'
              : 'Save';

    const pendingCount = pendingPriceUpdate?.count ?? 0;

    return (
        <div className="max-w-3xl space-y-2 p-4 md:p-6">
            <h1 className="font-display text-3xl font-semibold">Settings</h1>

            {etsyRedirectResult === 'connected' && (
                <div
                    role="status"
                    className="flex items-center gap-2 rounded-md border border-success bg-card p-3 text-sm text-success"
                >
                    <CheckCircle2 className="h-4 w-4" /> Etsy connected successfully.
                </div>
            )}
            {etsyRedirectResult === 'error' && (
                <div
                    role="alert"
                    className="flex items-center gap-2 rounded-md border border-destructive bg-card p-3 text-sm text-destructive"
                >
                    <AlertCircle className="h-4 w-4" /> Failed to connect to Etsy. Please try again.
                </div>
            )}

            <FormSection title="Etsy connection">
                {etsyLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : connected ? (
                    <div className="space-y-3">
                        {broken && (
                            <div
                                role="alert"
                                className="flex items-center gap-2 rounded-md border border-destructive bg-card p-3 text-sm text-destructive"
                            >
                                <AlertCircle className="h-4 w-4" /> Etsy connection needs to be re-authorized.
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-3">
                            <a
                                href={`https://www.etsy.com/shop/${encodeURIComponent(shopName ?? '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center gap-1 rounded-md border px-3 text-sm font-medium hover:bg-accent md:min-h-9"
                            >
                                {shopName} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={broken ? isConnecting : isDisconnecting}
                                onClick={broken ? handleConnect : () => disconnect()}
                            >
                                {broken
                                    ? isConnecting
                                        ? 'Redirecting…'
                                        : 'Reconnect Etsy'
                                    : isDisconnecting
                                      ? 'Disconnecting…'
                                      : 'Disconnect'}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Button type="button" disabled={isConnecting} onClick={handleConnect}>
                        {isConnecting ? 'Redirecting…' : 'Connect Etsy'}
                    </Button>
                )}
            </FormSection>

            <form onSubmit={handleSave} noValidate>
                <FormSection
                    title="Pricing"
                    description="Used to work out design prices. Private, never shown on Etsy."
                >
                    <NumberField
                        id="hourly-wage"
                        label="Hourly wage"
                        maxWidth="max-w-[160px]"
                        prefix="£"
                        suffix="/hr"
                        step="0.50"
                        disabled={!pricingHydrated}
                        value={localWage}
                        onChange={setLocalWage}
                    />
                    <NumberField
                        id="profit-margin"
                        label="Profit margin"
                        maxWidth="max-w-[140px]"
                        suffix="%"
                        step="1"
                        disabled={!pricingHydrated}
                        value={localMargin}
                        onChange={setLocalMargin}
                    />
                    <NumberField
                        id="markup-multiplier"
                        label="Etsy price suggestion: markup multiplier"
                        maxWidth="max-w-[140px]"
                        suffix="×"
                        step="0.1"
                        disabled={!pricingHydrated || pricingBusy}
                        value={localMarkupMultiplier}
                        onChange={setLocalMarkupMultiplier}
                    />
                    <NumberField
                        id="suggestion-hourly-rate"
                        label="Etsy price suggestion: hourly rate"
                        maxWidth="max-w-[160px]"
                        prefix="£"
                        suffix="/hr"
                        step="0.50"
                        disabled={!pricingHydrated || pricingBusy}
                        value={localHourlyRate}
                        onChange={setLocalHourlyRate}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        disabled={pricingBusy || cachedDesigns?.length === 0}
                        onClick={handleUpdateAllPrices}
                    >
                        Update all design prices
                    </Button>
                </FormSection>

                {connected && (
                    <FormSection title="Etsy defaults" description="Used when you send a design to Etsy.">
                        <div className="space-y-1.5">
                            <Label htmlFor="etsy-description-template">Description template</Label>
                            <Textarea
                                id="etsy-description-template"
                                value={localEtsyDescriptionTemplate}
                                onChange={(e) => setLocalEtsyDescriptionTemplate(e.target.value)}
                                onBlur={() => {
                                    if (localEtsyDescriptionTemplate === reportedTemplate.current) return;

                                    track(EVENTS.etsyDescriptionTemplateEdited, {
                                        length: localEtsyDescriptionTemplate.length,
                                        previousLength: reportedTemplate.current.length,
                                        template: localEtsyDescriptionTemplate,
                                    });
                                    reportedTemplate.current = localEtsyDescriptionTemplate;
                                }}
                                placeholder={'{description}\n\nMaterials: {materials}'}
                                rows={4}
                            />
                            <p className="text-xs text-muted-foreground">
                                Use {'{description}'} and {'{materials}'} as placeholders.
                            </p>
                        </div>

                        <div className="space-y-3">
                            <p className="text-sm font-medium">Category by design type</p>
                            {Object.values(DesignType).map((designType) => {
                                const typeLabel = DESIGN_TYPE_LABELS[designType];

                                return (
                                    <div
                                        key={designType}
                                        className="grid grid-cols-1 gap-1.5 sm:grid-cols-[7rem_1fr] sm:items-center sm:gap-3"
                                    >
                                        <span className="text-sm">{typeLabel}</span>
                                        <Select
                                            disabled={taxonomyLoading}
                                            value={
                                                localEtsyTaxonomyMap[designType] === undefined
                                                    ? ''
                                                    : String(localEtsyTaxonomyMap[designType])
                                            }
                                            onValueChange={(value) => {
                                                // Radix reports '' when its items change under a selected value
                                                if (!value) return;

                                                track(EVENTS.etsyTaxonomyPicked, {
                                                    designType,
                                                    taxonomyId: Number(value),
                                                    taxonomyName:
                                                        taxonomyOptions.find((opt) => opt.id === Number(value))
                                                            ?.label ?? '',
                                                    previousId: localEtsyTaxonomyMap[designType],
                                                });
                                                setLocalEtsyTaxonomyMap((prev) => ({
                                                    ...prev,
                                                    [designType]: Number(value),
                                                }));
                                            }}
                                        >
                                            <SelectTrigger
                                                aria-label={`Etsy category for ${typeLabel}`}
                                                className="min-h-11 md:min-h-9"
                                            >
                                                <SelectValue placeholder="Select a category">
                                                    {
                                                        taxonomyOptions.find(
                                                            (opt) => opt.id === localEtsyTaxonomyMap[designType]
                                                        )?.label
                                                    }
                                                </SelectValue>
                                            </SelectTrigger>
                                            <SelectContent>
                                                {taxonomyOptions.map((opt) => (
                                                    <SelectItem key={opt.id} value={String(opt.id)}>
                                                        {opt.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="etsy-shipping-profile">Shipping profile</Label>
                            <Select
                                disabled={shippingProfilesLoading}
                                value={
                                    localEtsyShippingProfileId === null
                                        ? shippingProfiles.length > 1
                                            ? ''
                                            : AUTO_SHIPPING
                                        : String(localEtsyShippingProfileId)
                                }
                                onValueChange={(value) => {
                                    if (!value) return;

                                    const auto = value === AUTO_SHIPPING;
                                    track(EVENTS.etsyShippingProfileChosen, {
                                        shippingProfileId: auto ? undefined : Number(value),
                                        shippingProfileName: auto
                                            ? 'Auto'
                                            : (shippingProfiles.find((p) => p.shippingProfileId === Number(value))
                                                  ?.title ?? ''),
                                        auto,
                                    });
                                    setLocalEtsyShippingProfileId(auto ? null : Number(value));
                                }}
                            >
                                <SelectTrigger id="etsy-shipping-profile" className="min-h-11 md:min-h-9">
                                    <SelectValue placeholder="Select a shipping profile">
                                        {shippingProfileLabel}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {shippingProfiles.length <= 1 && (
                                        <SelectItem value={AUTO_SHIPPING}>
                                            Auto (use the shop's only profile)
                                        </SelectItem>
                                    )}
                                    {shippingProfiles.map((profile) => (
                                        <SelectItem
                                            key={profile.shippingProfileId}
                                            value={String(profile.shippingProfileId)}
                                        >
                                            {profile.title}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {shippingProfiles.length > 1 && (
                                <p className="text-xs text-muted-foreground">
                                    Your shop has multiple shipping profiles. Pick one, otherwise sending to Etsy will
                                    fail.
                                </p>
                            )}
                        </div>
                    </FormSection>
                )}

                <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-background px-4 py-3 md:static md:mx-0 md:px-0">
                    <Button type="submit" disabled={pricingBusy}>
                        {saveLabel}
                    </Button>
                    {pricingStatus === 'recalculating' && (
                        <span role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" /> Updating suggested prices for all your designs…
                        </span>
                    )}
                    {pricingStatus === 'success' && pricingAction === 'recalculate' && recalculateResult && (
                        <p role="status" className="text-sm text-success">
                            Updated {recalculateResult.updated} of {recalculateResult.total}{' '}
                            {recalculateResult.total === 1 ? 'design' : 'designs'}
                        </p>
                    )}
                    {pricingStatus === 'success' && pricingAction === 'save' && (
                        <p role="status" className="text-sm text-success">
                            Saved.
                        </p>
                    )}
                    {countWarning && (
                        <p role="alert" className="text-sm text-destructive">
                            Couldn't count your designs, settings saved without updating suggested prices.
                        </p>
                    )}
                    {pricingStatus === 'error' && (
                        <p role="alert" className="text-sm text-destructive">
                            {pricingError}
                        </p>
                    )}
                </div>
            </form>

            <FormSection title="Stock" description="How the Stock page treats the pieces you sell.">
                <div className="flex items-start gap-3">
                    <Checkbox
                        id="make-to-order"
                        checked={makeToOrder}
                        disabled={pricingLoading}
                        onCheckedChange={(checked) => handleMakeToOrderChange(checked === true)}
                        className="mt-0.5"
                    />
                    <div className="space-y-1">
                        <Label htmlFor="make-to-order">I make pieces to order</Label>
                        <p className="text-sm text-muted-foreground">
                            The Stock page then leads with the materials running low instead of finished-stock counts,
                            so every material needs a low-stock alert.
                        </p>
                        {makeToOrderError && (
                            <p role="alert" className="text-sm text-destructive">
                                {makeToOrderError}
                            </p>
                        )}
                    </div>
                </div>
            </FormSection>
            <FormSection title="App">
                <AppVersionCard />
            </FormSection>
            <FormSection title="Your data">
                <DataExport />
            </FormSection>

            <AlertDialog open={!!pendingPriceUpdate} onOpenChange={(open) => !open && setPendingPriceUpdate(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Update suggested prices for {pendingCount} {pendingCount === 1 ? 'design' : 'designs'}?
                        </AlertDialogTitle>
                        {pendingPriceUpdate?.standalone ? (
                            <AlertDialogDescription>
                                This recalculates the suggested price of{' '}
                                {pendingCount === 1 ? 'your design' : 'every design'} from your current hourly wage and
                                margin. Selling prices are not changed.
                            </AlertDialogDescription>
                        ) : (
                            <AlertDialogDescription>
                                Your hourly wage or profit margin changed. Update suggested prices recalculates the
                                suggested price of {pendingCount === 1 ? 'your design' : 'every design'} with the new
                                values. Selling prices are not changed.
                            </AlertDialogDescription>
                        )}
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => handleSavePricing(false)}>
                            Save without updating
                        </AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleSavePricing(true)}>
                            Update suggested prices
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default Settings;
