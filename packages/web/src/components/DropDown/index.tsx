import { METAL_TYPE, WIRE_TYPE } from '@jewellery-catalogue/types';
import { type Control, Controller, type FieldValues, type Path, type PathValue } from 'react-hook-form';

import { METAL_TYPE_LABELS, WIRE_TYPE_LABELS } from '@/lib/materialLabels';

import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export interface IProps<T extends FieldValues> {
    options: Array<string>;
    control: Control<T>;
    label: string;
    name: Path<T>;
}

const getDisplayLabel = (value: string, name: string): string => {
    if (name === 'wireType' && value in WIRE_TYPE) {
        return WIRE_TYPE_LABELS[value as WIRE_TYPE];
    }

    if (name === 'metalType' && value in METAL_TYPE) {
        return METAL_TYPE_LABELS[value as METAL_TYPE];
    }

    return value;
};

function DropDown<T extends FieldValues>({ control, options, label, name }: IProps<T>) {
    return (
        <div className="mb-4 space-y-2">
            <Controller
                name={name}
                control={control}
                defaultValue={'' as PathValue<T, Path<T>>}
                render={({ field }) => (
                    <div className="w-48">
                        <Label htmlFor={name}>{label}</Label>
                        <Select value={field.value} onValueChange={field.onChange} required>
                            <SelectTrigger id={name}>
                                <SelectValue placeholder={`Select ${label.toLowerCase()}`} />
                            </SelectTrigger>
                            <SelectContent>
                                {options.map((type) => (
                                    <SelectItem key={type} value={type}>
                                        {getDisplayLabel(type, name)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            />
        </div>
    );
}

export default DropDown;
