import { useAuth } from '@imapps/web-utils';
import { useId, useState } from 'react';

import { makeCreateGoalRequest } from '../../api/endpoints/goals';
import { EVENTS, track } from '../../utils/analytics';
import { BoardFormDialog, useSaveSubmit } from '../BoardForm';
import GoalForm, {
    canSubmitGoal,
    EMPTY_GOAL_VALUES,
    type GoalFormValues,
    goalToPayload,
    goalTrackingFields,
} from './GoalForm';

const AddGoalDialog: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => void }> = ({
    open,
    onOpenChange,
    onCreated,
}) => {
    const formId = useId();
    const { accessToken, login, logout } = useAuth();
    const [values, setValues] = useState<GoalFormValues>(EMPTY_GOAL_VALUES);

    const { submitting, run } = useSaveSubmit("Couldn't create the goal. Try again.", {
        cardType: 'goal',
        action: 'create',
    });

    const handleSubmit = async () => {
        const target = Number(values.targetValue);

        if (!values.title.trim() || !target || target <= 0) return;

        const startedAt = performance.now();
        const tracked = goalTrackingFields(values);

        await run(
            async () => {
                await makeCreateGoalRequest(goalToPayload(values, target), () => accessToken, login, logout);
                track(EVENTS.boardCardCreated, {
                    cardType: 'goal',
                    title: tracked.title,
                    targetValue: target,
                    unit: tracked.unit,
                    source: tracked.source,
                    targetDate: tracked.targetDate,
                    durationMs: Math.round(performance.now() - startedAt),
                });
                setValues(EMPTY_GOAL_VALUES);
                onOpenChange(false);
                onCreated();
            },
            { title: tracked.title }
        );
    };

    return (
        <BoardFormDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Add goal"
            description="Set a target to work towards."
            formId={formId}
            submitLabel="Add goal"
            submitDisabled={submitting || !canSubmitGoal(values)}
        >
            <GoalForm formId={formId} mode="add" values={values} onChange={setValues} onSubmit={handleSubmit} />
        </BoardFormDialog>
    );
};

export default AddGoalDialog;
