import type { DraftType } from '@jewellery-catalogue/types';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

import {
    makeCreateDraftRequest,
    makeDeleteDraftRequest,
    makeUpdateDraftRequest,
    makeUploadDraftImageRequest,
} from '../api/endpoints/drafts';
import { EVENTS, track } from '../utils/analytics';
import { errorMessageOf } from '../utils/analytics/describe';

const DEBOUNCE_MS = 2000;

/** The form fields that hold something, for the draft events. */
export const filledFieldsOf = (data: Record<string, unknown> | undefined): string[] =>
    Object.entries(data ?? {})
        .filter(
            ([, value]) =>
                value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length)
        )
        .map(([key]) => key);

const trackDraftImageUpload = async (file: File, upload: () => Promise<{ imageId?: string }>) => {
    const info = { count: 1, fileName: file.name, fileSize: file.size, mimeType: file.type };
    const startedAt = Date.now();
    track(EVENTS.imageUploadStarted, info);

    try {
        const result = await upload();
        track(EVENTS.imageUploadCompleted, { ...info, durationMs: Date.now() - startedAt });

        return result;
    } catch (e) {
        track(EVENTS.imageUploadFailed, {
            ...info,
            durationMs: Date.now() - startedAt,
            errorMessage: errorMessageOf(e),
        });
        throw e;
    }
};

interface UseDraftAutosaveOptions<T extends FieldValues> {
    form: UseFormReturn<T>;
    type: DraftType;
    initialDraftId?: string | null;
    initialImageId?: string | null;
    getAccessToken: () => string;
    onTokenRefresh: (token: string) => void;
    onTokenClear: () => void;
    onStatusChange?: (status: { isSaving: boolean; saveError: boolean; hasDraft: boolean }) => void;
}

interface UseDraftAutosaveResult {
    draftId: string | null;
    isSaving: boolean;
    saveError: boolean;
    uploadedImageId: string | null;
    clearDraft: () => void;
    deleteAndClearDraft: (
        getAccessToken: () => string,
        onTokenRefresh: (token: string) => void,
        onTokenClear: () => void
    ) => Promise<void>;
}

export const useDraftAutosave = <T extends FieldValues>({
    form,
    type,
    initialDraftId = null,
    initialImageId = null,
    getAccessToken,
    onTokenRefresh,
    onTokenClear,
    onStatusChange,
}: UseDraftAutosaveOptions<T>): UseDraftAutosaveResult => {
    const queryClient = useQueryClient();
    const [draftId, setDraftId] = useState<string | null>(initialDraftId);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState(false);

    const draftIdRef = useRef<string | null>(initialDraftId);
    const uploadedImageIdRef = useRef<string | null>(initialImageId);
    const pendingFileRef = useRef<File | null>(null);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isSavingRef = useRef(false);
    const nameRef = useRef<string | undefined>(undefined);

    const getAccessTokenRef = useRef(getAccessToken);
    const onTokenRefreshRef = useRef(onTokenRefresh);
    const onTokenClearRef = useRef(onTokenClear);
    const onStatusChangeRef = useRef(onStatusChange);
    getAccessTokenRef.current = getAccessToken;
    onTokenRefreshRef.current = onTokenRefresh;
    onTokenClearRef.current = onTokenClear;
    onStatusChangeRef.current = onStatusChange;

    const clearDraft = useCallback(() => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }

        setDraftId(null);
        draftIdRef.current = null;
        uploadedImageIdRef.current = null;
        pendingFileRef.current = null;
        onStatusChangeRef.current?.({ isSaving: false, saveError: false, hasDraft: false });
    }, []);

    const deleteAndClearDraft = useCallback(
        async (getAt: () => string, onRefresh: (token: string) => void, onClear: () => void) => {
            const id = draftIdRef.current;

            if (id) {
                await makeDeleteDraftRequest(id, getAt, onRefresh, onClear).catch(() => {});
                track(EVENTS.draftDiscarded, {
                    draftType: type,
                    draftId: id,
                    name: nameRef.current,
                    reason: 'submitted',
                });
            }

            queryClient.invalidateQueries({ queryKey: ['drafts', type] });
            clearDraft();
        },
        [clearDraft, queryClient, type]
    );

    const save = useCallback(
        async (values: Record<string, unknown>) => {
            if (isSavingRef.current) return;

            const name = (values.name as string) || '';

            if (!name.trim()) return;
            nameRef.current = name;

            const imagesValue = values.images as Array<File | string> | undefined;
            const firstNewFile = imagesValue?.find((v): v is File => v instanceof File);

            if (firstNewFile && firstNewFile !== pendingFileRef.current) {
                pendingFileRef.current = firstNewFile;
                uploadedImageIdRef.current = null;
            } else if (!firstNewFile) {
                pendingFileRef.current = null;
            }

            const { images: _images, ...serializableData } = values;

            isSavingRef.current = true;
            setIsSaving(true);
            setSaveError(false);
            onStatusChangeRef.current?.({ isSaving: true, saveError: false, hasDraft: true });

            const authArgs = [getAccessTokenRef.current, onTokenRefreshRef.current, onTokenClearRef.current] as const;
            const startedAt = Date.now();
            const created = !draftIdRef.current;

            try {
                if (!draftIdRef.current) {
                    const draft = await makeCreateDraftRequest({ type, name, data: serializableData }, ...authArgs);
                    draftIdRef.current = draft.id;
                    setDraftId(draft.id);
                }

                if (pendingFileRef.current && !uploadedImageIdRef.current) {
                    const draftIdForImage = draftIdRef.current!;
                    const fileToUpload = pendingFileRef.current;

                    const updated = await trackDraftImageUpload(fileToUpload, () =>
                        makeUploadDraftImageRequest(draftIdForImage, fileToUpload, ...authArgs)
                    );

                    uploadedImageIdRef.current = updated.imageId ?? null;
                }

                await makeUpdateDraftRequest(
                    draftIdRef.current!,
                    {
                        name,
                        data: serializableData,
                        imageId: uploadedImageIdRef.current ?? undefined,
                    },
                    ...authArgs
                );
                onStatusChangeRef.current?.({ isSaving: false, saveError: false, hasDraft: true });
                const filled = filledFieldsOf(serializableData);
                track(EVENTS.draftSaved, {
                    draftType: type,
                    draftId: draftIdRef.current!,
                    name,
                    created,
                    fieldsFilled: filled.length,
                    filledFields: filled.join(','),
                    hasImage: !!uploadedImageIdRef.current,
                    durationMs: Date.now() - startedAt,
                });
            } catch (e) {
                track(EVENTS.draftSaveFailed, {
                    draftType: type,
                    draftId: draftIdRef.current ?? undefined,
                    name,
                    durationMs: Date.now() - startedAt,
                    errorMessage: errorMessageOf(e),
                });
                setSaveError(true);
                onStatusChangeRef.current?.({ isSaving: false, saveError: true, hasDraft: !!draftIdRef.current });
            } finally {
                isSavingRef.current = false;
                setIsSaving(false);
            }
        },
        [type]
    );

    useEffect(() => {
        const subscription = form.watch((values) => {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }

            debounceTimerRef.current = setTimeout(() => {
                save(values as Record<string, unknown>);
            }, DEBOUNCE_MS);
        });

        return () => {
            subscription.unsubscribe();

            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }
        };
    }, [form.watch, save]);

    return {
        draftId,
        isSaving,
        saveError,
        uploadedImageId: uploadedImageIdRef.current,
        clearDraft,
        deleteAndClearDraft,
    };
};
