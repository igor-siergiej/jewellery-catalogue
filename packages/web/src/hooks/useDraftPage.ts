import { useAuth } from '@imapps/web-utils';
import type { DraftType } from '@jewellery-catalogue/types';
import { useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';

import { DRAFTS_ENDPOINT } from '../api/endpoints';
import { useDraftStatus } from '../context/DraftStatus';
import { EVENTS, track } from '../utils/analytics';
import { errorMessageOf } from '../utils/analytics/describe';
import { filledFieldsOf, useDraftAutosave } from './useDraftAutosave';

interface LoadedDraft {
    name?: string;
    data?: Record<string, unknown>;
    imageId?: string;
}

interface UseDraftPageOptions<T extends FieldValues> {
    form: UseFormReturn<T>;
    type: DraftType;
    onLoaded: (draft: LoadedDraft) => void;
}

/** Autosaves the form as a draft and, when the URL has a `draftId`, loads that draft into the form. */
export const useDraftPage = <T extends FieldValues>({ form, type, onLoaded }: UseDraftPageOptions<T>) => {
    const { accessToken, login, logout } = useAuth();
    const [searchParams] = useSearchParams();
    const draftId = searchParams.get('draftId');
    const { setDraftStatus, clearDraftStatus } = useDraftStatus();
    const [isLoadingDraft, setIsLoadingDraft] = useState(false);
    const onLoadedRef = useRef(onLoaded);
    onLoadedRef.current = onLoaded;

    const { uploadedImageId, deleteAndClearDraft } = useDraftAutosave({
        form,
        type,
        initialDraftId: draftId,
        getAccessToken: () => accessToken,
        onTokenRefresh: login,
        onTokenClear: logout,
        onStatusChange: setDraftStatus,
    });

    useEffect(() => () => clearDraftStatus(), [clearDraftStatus]);

    useEffect(() => {
        if (!draftId || !accessToken) return;

        setIsLoadingDraft(true);

        fetch(`${DRAFTS_ENDPOINT}/${draftId}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        })
            .then((res) => res.json())
            .then((draft: LoadedDraft | null) => {
                const filled = filledFieldsOf(draft?.data);
                track(EVENTS.draftRestored, {
                    draftType: type,
                    draftId,
                    name: draft?.name,
                    fieldsFilled: filled.length,
                    filledFields: filled.join(','),
                    hasImage: !!draft?.imageId,
                });
                onLoadedRef.current(draft ?? {});
            })
            .catch((e) =>
                track(EVENTS.draftRestoreFailed, { draftType: type, draftId, errorMessage: errorMessageOf(e) })
            )
            .finally(() => setIsLoadingDraft(false));
    }, [draftId, accessToken]);

    return { isLoadingDraft, uploadedImageId, deleteAndClearDraft };
};
