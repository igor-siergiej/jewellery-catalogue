import { useAlert } from '@/context/Alert';
import { AlertStoreActions } from '@/context/Alert/types';

import { useEtsyReconcile } from './useEtsyReconcile';

/** Links an Etsy listing to a design, warning when the design's variants will not match the listing's options. */
export const useLinkListing = () => {
    const { linkToDesign, isLinking } = useEtsyReconcile();
    const { dispatch } = useAlert();

    const link = async (listingId: number, designId: string) => {
        const { variantWarnings } = await linkToDesign({ listingId, designId });

        if (variantWarnings?.length) {
            dispatch({
                type: AlertStoreActions.SHOW_ALERT,
                payload: {
                    title: 'Linked, but sales may not match a variant',
                    message: variantWarnings.join(' '),
                    severity: 'warning',
                    variant: 'standard',
                },
            });
        }
    };

    return { link, isLinking };
};
