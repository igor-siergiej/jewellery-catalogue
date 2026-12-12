import type { Control } from 'react-hook-form';

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';

import type { AddDesignFormData } from '../DesignForm/types';
import MultiImageUpload from '../MultiImageUpload';

interface MakerDocsSectionProps {
    control: Control<AddDesignFormData>;
}

const MakerDocsSection: React.FC<MakerDocsSectionProps> = ({ control }) => (
    <div className="space-y-4">
        <FormField
            control={control}
            name="diagramImages"
            render={({ field, fieldState }) => (
                <FormItem>
                    <FormLabel>Diagrams</FormLabel>
                    <FormControl>
                        <MultiImageUpload
                            value={field.value ?? []}
                            onChange={field.onChange}
                            hasError={!!fieldState.error}
                            kind="diagram"
                        />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
        <FormField
            control={control}
            name="makingNotes"
            render={({ field }) => (
                <FormItem>
                    <FormLabel>Making notes</FormLabel>
                    <FormControl>
                        <Textarea
                            placeholder="Steps, measurements, gotchas for making this design again..."
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            rows={4}
                        />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
    </div>
);

export default MakerDocsSection;
