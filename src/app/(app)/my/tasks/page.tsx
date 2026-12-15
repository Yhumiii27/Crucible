// My tasks (Norma 2.4, COQUE.md § 2 bis.4): every task and approval of the person in the whole suite — list, board, calendar —
// read in matrix.pub_taches, with Crucible's own rows (the "To decide" queue, src/server/dal/tasks.ts); tabs « Whole suite » /
// « This tool » (TA-15). « This tool » shows Crucible's rows even when Matrix cannot be read.
import Link from 'next/link';
import { Segmented } from '@norma/charte/ds/Segmented';
import { TASK_VIEWS, type CalendarMode, type TaskView } from '@norma/charte/ds/task-rules';
import { Callout } from '@/components/app/Callout';
import { PageHeader } from '@/components/app/shell/page-header';
import { canSee } from '@/config/screens';
import { tasksHref, type TaskScope } from '@/features/tasks/href';
import { TasksView } from '@/features/tasks/views';
import { businessToday } from '@/server/clock';
import { allTasksOf } from '@/server/dal/tasks';
import { getI18n, getViewer } from '@/server/session';

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function MyTasksPage({ searchParams }: { searchParams: Promise<SP> }) {
  const [{ t }, viewer, today, sp] = await Promise.all([getI18n(), getViewer(), businessToday(), searchParams]);
  const tasks = await allTasksOf(viewer, today);
  const vue = one(sp.vue);
  const view: TaskView = (TASK_VIEWS as readonly string[]).includes(vue ?? '') ? (vue as TaskView) : 'liste';
  const scope: TaskScope = one(sp.portee) === 'outil' ? 'outil' : 'suite';
  const mode: CalendarMode = one(sp.mode) === 'semaine' ? 'semaine' : 'mois';
  const d = one(sp.date);
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today;
  const items = scope === 'outil' ? tasks.rows.filter((r) => r.outil === 'crucible') : tasks.rows;
  return (
    <>
      <PageHeader
        screen="tasks"
        toolbar={
          <Segmented
            label={t('Scope')}
            value={scope}
            options={[
              { value: 'suite', label: t('Whole suite'), href: tasksHref({ view, scope: 'suite' }) },
              { value: 'outil', label: t('This tool'), href: tasksHref({ view, scope: 'outil' }) },
            ]}
          />
        }
      />
      {tasks.simulated && <Callout variant="compact">{t('Tasks of the other tools simulated (demonstration data set)')}</Callout>}
      {scope === 'outil' && canSee(viewer.role, 'decide') && (
        <Callout variant="compact" action={<Link href="/my/decisions">{t('To decide')}</Link>}>
          {t('Crucible’s decisions are taken on the « To decide » screen.')}
        </Callout>
      )}
      <TasksView items={items} today={today} view={view} scope={scope} mode={mode} date={date} unavailable={tasks.unavailable} />
    </>
  );
}
