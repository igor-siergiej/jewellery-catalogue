import { useAuth } from '@imapps/web-utils';
import type { Goal, Task, TaskImportance, TaskStatus, TaskSubject } from '@jewellery-catalogue/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { getGoalsQuery, makeUpdateGoalRequest } from '../../api/endpoints/goals';
import { getTasksQuery, makeUpdateTaskRequest } from '../../api/endpoints/tasks';
import GoalProgress from '../../components/GoalProgress';
import AddGoalDialog from '../../components/GoalProgress/AddGoalDialog';
import EditGoalDialog from '../../components/GoalProgress/EditGoalDialog';
import { StateView } from '../../components/StateView';
import TaskBoard from '../../components/TaskBoard';
import AddTaskDialog from '../../components/TaskBoard/AddTaskDialog';
import EditTaskDialog from '../../components/TaskBoard/EditTaskDialog';
import TaskFilters from '../../components/TaskBoard/TaskFilters';
import { Button } from '../../components/ui/button';
import { useAlert } from '../../context/Alert';
import { AlertStoreActions } from '../../context/Alert/types';
import { pluralise } from '../../lib/utils';
import { EVENTS, track } from '../../utils/analytics';
import { errorMessageOf } from '../../utils/analytics/describe';
import type { EventPayloads } from '../../utils/analytics/events';

type SaveContext = Pick<EventPayloads['board_card_save_failed'], 'cardType' | 'action' | 'cardId' | 'title'>;

const applyTaskFilters = (tasks: Task[], subject: TaskSubject | 'all', importance: Set<TaskImportance>) =>
    tasks.filter((task) => {
        if (subject !== 'all' && task.subject !== subject) return false;

        return importance.size === 0 || importance.has(task.importance);
    });

const importanceText = (importance: Set<TaskImportance>) => [...importance].sort().join(',') || 'any';

const Board = () => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();
    const { dispatch } = useAlert();
    const [addTaskOpen, setAddTaskOpen] = useState(false);
    const [addGoalOpen, setAddGoalOpen] = useState(false);
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [subjectFilter, setSubjectFilter] = useState<TaskSubject | 'all'>('all');
    const [importanceFilter, setImportanceFilter] = useState<Set<TaskImportance>>(new Set());

    const {
        data: tasks,
        isLoading: tasksLoading,
        isError: tasksIsError,
        refetch: refetchTasks,
    } = useQuery({
        ...getTasksQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const {
        data: goals,
        isLoading: goalsLoading,
        isError: goalsIsError,
        refetch: refetchGoals,
    } = useQuery({
        ...getGoalsQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const toggleImportanceFilter = (importance: TaskImportance) => {
        const next = new Set(importanceFilter);

        if (next.has(importance)) {
            next.delete(importance);
        } else {
            next.add(importance);
        }

        track(EVENTS.listFilterChanged, {
            scope: 'board',
            filter: 'importance',
            from: importanceText(importanceFilter),
            to: importanceText(next),
            results: applyTaskFilters(tasks ?? [], subjectFilter, next).length,
        });
        setImportanceFilter(next);
    };

    const handleSubjectFilterChange = (subject: TaskSubject | 'all') => {
        track(EVENTS.listFilterChanged, {
            scope: 'board',
            filter: 'subject',
            from: subjectFilter,
            to: subject,
            results: applyTaskFilters(tasks ?? [], subject, importanceFilter).length,
        });
        setSubjectFilter(subject);
    };

    const filteredTasks = useMemo(
        () => applyTaskFilters(tasks ?? [], subjectFilter, importanceFilter),
        [tasks, subjectFilter, importanceFilter]
    );

    if (tasksIsError || goalsIsError) {
        return (
            <div className="p-4 md:p-6">
                <StateView
                    kind="error"
                    what="your board"
                    onRetry={() => {
                        refetchTasks();
                        refetchGoals();
                    }}
                />
            </div>
        );
    }

    if (tasksLoading || goalsLoading) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="loading" what="your board" />
            </div>
        );
    }

    /** Runs a save and refreshes the list. Resolves true when it saved, so the caller can report the change. */
    const saveAndRefresh = async (context: SaveContext, save: () => Promise<unknown>) => {
        const kind = context.cardType;

        try {
            await save();
            queryClient.invalidateQueries({ queryKey: [`${kind}s`] });

            return true;
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Unknown error';

            track(EVENTS.boardCardSaveFailed, { ...context, errorMessage: errorMessageOf(e) });
            dispatch({
                type: AlertStoreActions.SHOW_ALERT,
                payload: {
                    title: `Couldn't save the ${kind}. Try again.`,
                    message: `Details: ${message}`,
                    severity: 'error',
                    variant: 'standard',
                },
            });

            return false;
        }
    };

    const handleStatusChange = async (taskId: string, status: TaskStatus) => {
        const task = (tasks ?? []).find((t) => t.id === taskId);
        const startedAt = performance.now();

        const saved = await saveAndRefresh(
            { cardType: 'task', action: 'move', cardId: taskId, title: task?.title },
            () => makeUpdateTaskRequest(taskId, { status }, () => accessToken, login, logout)
        );

        if (!saved || !task) return;

        track(EVENTS.boardCardMoved, {
            cardType: 'task',
            cardId: taskId,
            title: task.title,
            from: task.status,
            to: status,
            completed: status === 'done',
            durationMs: Math.round(performance.now() - startedAt),
        });

        if (status === 'done') {
            track(EVENTS.boardTaskCompleted, {
                cardId: taskId,
                title: task.title,
                subject: task.subject,
                importance: task.importance,
            });
        }
    };

    const handleToggleFavourite = async (taskId: string) => {
        const task = (tasks ?? []).find((t) => t.id === taskId);

        if (!task) return;

        const saved = await saveAndRefresh(
            { cardType: 'task', action: 'favourite', cardId: taskId, title: task.title },
            () => makeUpdateTaskRequest(taskId, { favourite: !task.favourite }, () => accessToken, login, logout)
        );

        if (saved) {
            track(EVENTS.boardCardFavourited, {
                cardType: 'task',
                cardId: taskId,
                title: task.title,
                favourite: !task.favourite,
            });
        }
    };

    const handleToggleChecklistItem = async (taskId: string, itemId: string) => {
        const task = (tasks ?? []).find((t) => t.id === taskId);

        if (!task?.checklist) return;

        const checklist = task.checklist.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item));
        const toggled = checklist.find((item) => item.id === itemId);

        const saved = await saveAndRefresh(
            { cardType: 'task', action: 'checklist', cardId: taskId, title: task.title },
            () => makeUpdateTaskRequest(taskId, { checklist }, () => accessToken, login, logout)
        );

        if (saved && toggled) {
            track(EVENTS.boardChecklistItemToggled, {
                taskId,
                taskTitle: task.title,
                itemId,
                itemText: toggled.text,
                done: toggled.done,
                doneCount: checklist.filter((item) => item.done).length,
                totalCount: checklist.length,
            });
        }
    };

    const handleToggleGoalFavourite = async (goalId: string) => {
        const goal = (goals ?? []).find((g) => g.id === goalId);

        if (!goal) return;

        const saved = await saveAndRefresh(
            { cardType: 'goal', action: 'favourite', cardId: goalId, title: goal.title },
            () => makeUpdateGoalRequest(goalId, { favourite: !goal.favourite }, () => accessToken, login, logout)
        );

        if (saved) {
            track(EVENTS.boardCardFavourited, {
                cardType: 'goal',
                cardId: goalId,
                title: goal.title,
                favourite: !goal.favourite,
            });
        }
    };

    return (
        <div className="space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-3xl font-semibold">Board</h1>
                <Button onClick={() => setAddTaskOpen(true)}>Add task</Button>
            </div>

            <section aria-labelledby="goals-heading" className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="goals-heading" className="text-sm text-muted-foreground">
                        {pluralise(goals?.length ?? 0, 'goal')}
                    </h2>
                    <Button variant="outline" onClick={() => setAddGoalOpen(true)}>
                        Add goal
                    </Button>
                </div>
                {(goals?.length ?? 0) > 0 && (
                    <div className="flex gap-3 overflow-x-auto pb-2">
                        {goals?.map((goal) => (
                            <GoalProgress
                                key={goal.id}
                                goal={goal}
                                onSynced={() => queryClient.invalidateQueries({ queryKey: ['goals'] })}
                                onEdit={setEditingGoal}
                                onToggleFavourite={handleToggleGoalFavourite}
                            />
                        ))}
                    </div>
                )}
            </section>

            <div className="space-y-4">
                <TaskFilters
                    tasks={tasks ?? []}
                    subjectFilter={subjectFilter}
                    importanceFilter={importanceFilter}
                    onSubjectFilterChange={handleSubjectFilterChange}
                    onImportanceFilterChange={toggleImportanceFilter}
                />
                <TaskBoard
                    tasks={filteredTasks}
                    onStatusChange={handleStatusChange}
                    onToggleFavourite={handleToggleFavourite}
                    onToggleChecklistItem={handleToggleChecklistItem}
                    onEdit={setEditingTask}
                />
            </div>

            {addTaskOpen && (
                <AddTaskDialog
                    open
                    onOpenChange={setAddTaskOpen}
                    onCreated={() => queryClient.invalidateQueries({ queryKey: ['tasks'] })}
                />
            )}
            {addGoalOpen && (
                <AddGoalDialog
                    open
                    onOpenChange={setAddGoalOpen}
                    onCreated={() => queryClient.invalidateQueries({ queryKey: ['goals'] })}
                />
            )}
            {editingGoal && (
                <EditGoalDialog
                    key={editingGoal.id}
                    goal={editingGoal}
                    onOpenChange={(open) => {
                        if (!open) setEditingGoal(null);
                    }}
                    onUpdated={() => queryClient.invalidateQueries({ queryKey: ['goals'] })}
                />
            )}
            {editingTask && (
                <EditTaskDialog
                    key={editingTask.id}
                    task={editingTask}
                    onOpenChange={(open) => {
                        if (!open) setEditingTask(null);
                    }}
                    onUpdated={() => queryClient.invalidateQueries({ queryKey: ['tasks'] })}
                />
            )}
        </div>
    );
};

export default Board;
