'use client';
// « My tasks » and « My approvals » of Norma (charte/ds/MyTasks.tsx, MyApprovals.tsx) with the state in the URL: view
// (`?vue=liste|kanban|calendrier`), scope (`?portee=suite|outil`, TA-15) and the calendar's mode and day. The rows come from the
// page (Crucible's own rows and matrix.pub_taches, src/server/dal/tasks.ts). Phase 1 of the contract: nothing is decided here —
// Crucible's own decisions are taken on their screen (« To decide », conflicts, proposals, scenarios) and the rows of the other
// tools open in their own tool; no card moves on the board.
import { MyApprovals } from '@norma/charte/ds/MyApprovals';
import { MyTasks } from '@norma/charte/ds/MyTasks';
import type { CalendarMode, TaskRow, TaskView } from '@norma/charte/ds/task-rules';
import { tasksHref, type TaskScope } from './href';

export interface TasksViewProps {
  items: TaskRow[];
  today: string;
  view: TaskView;
  scope: TaskScope;
  mode: CalendarMode;
  date: string;
  unavailable: string[];
}

export function TasksView({ items, today, view, scope, mode, date, unavailable }: TasksViewProps) {
  return (
    <MyTasks
      tool="crucible"
      items={items}
      today={today}
      view={view}
      viewHref={(v) => tasksHref({ view: v, scope })}
      unavailable={unavailable}
      calendar={{ mode, date, href: (m, d) => tasksHref({ view: 'calendrier', scope, mode: m, date: d }) }}
    />
  );
}

export function ApprovalsView({ items, today, unavailable }: { items: TaskRow[]; today: string; unavailable: string[] }) {
  return <MyApprovals tool="crucible" items={items} today={today} unavailable={unavailable} />;
}
