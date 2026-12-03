import 'server-only';
// Projection of Crucible's decisions for the suite (contract norma/contrats/taches-v1.md § 1, `taches_publiees`): for every
// active account and every deciding role it holds (R&D director, coordinator, safety officer), the items of its "To decide"
// queue (decisionQueue: the routing rule of the screen, nothing new) become rows of `published_tasks`. Rewritten in the
// transaction of each write that opens or closes a decision (engine run, proposals accepted or rejected, conflict decided or
// vetoed, scenario submitted or decided, need withdrawn) and by the job `tasks-projection` every 15 minutes (role changes,
// expiry of the closed rows). An item no longer in any queue stays 30 days in state `faite`; a recipient who lost the item
// while it is still open elsewhere (role withdrawn) loses the row. `maj_le` moves only when the content changes.
import { and, eq, inArray, lt } from 'drizzle-orm';
import { CLOSED_KEPT_DAYS, clavisPersonId, closedResult, publishedProject, tasksOfQueues, type QueueItem } from '@/domain/published-tasks';
import type { RoleKey } from '@/config/roles';
import { getConfig } from '@/server/config';
import { decisionQueue } from '@/server/dal/decisions';
import { activeAccounts, viewerOfAccount } from '@/server/dal/users';
import { projects, publishedTasks, scenarios, testNeeds, users } from '@/server/db/schema';
import type { Tx } from '@/server/db/types';
import { businessToday } from '@/server/clock';

/** The roles whose "To decide" queue is not empty by construction (decisionQueue returns nothing for the others). */
const DECIDING_ROLES: readonly RoleKey[] = ['rd_director', 'coordinator', 'safety'];

/** Base of the deep links: CRUCIBLE_PUBLIC_URL, else the local address of the development server (port 3500). */
export function linkBase(): string {
  return (getConfig().publicUrl || 'http://localhost:3500').replace(/\/+$/, '');
}

type Row = typeof publishedTasks.$inferSelect;

/** Rewrites the projection in the caller's transaction. Returns the number of open rows. */
export async function rebuildPublishedTasks(tx: Tx, now: Date = new Date()): Promise<number> {
  const today = await businessToday(tx);
  const base = linkBase();
  const accounts = await activeAccounts(tx, today);
  const oids = new Map((await tx.select({ id: users.id, oid: users.entraObjectId }).from(users)).map((u) => [u.id, clavisPersonId(u.oid)]));
  // Internal project code of each unplaced need, then its published Keystone code (never a confidential project's).
  const projectRows = new Map((await tx.select({ code: projects.code, confidential: projects.confidential, keystoneCode: projects.keystoneCode }).from(projects)).map((p) => [p.code, p]));
  const needProject = new Map<string, string>();

  const wanted = new Map<string, Omit<Row, 'createdAt' | 'updatedAt'>>();
  for (const a of accounts) {
    const roles = a.roles.filter((r) => DECIDING_ROLES.includes(r));
    if (!roles.length) continue;
    const queues: QueueItem[][] = [];
    for (const role of roles) {
      const q = await decisionQueue(viewerOfAccount(a, role, false), tx);
      queues.push(q.items.map((i) => (i.kind === 'unplaced' ? { kind: 'unplaced', ref: i.ref, projectCode: null, href: i.href } : i)));
    }
    for (const t of tasksOfQueues(queues)) {
      let projectCode: string | null = null;
      if (t.type === 'unplaced_need') {
        if (!needProject.has(t.objectRef)) {
          const [n] = await tx.select({ p: testNeeds.projectCode }).from(testNeeds).where(eq(testNeeds.ref, t.objectRef));
          if (n) needProject.set(t.objectRef, n.p);
        }
        projectCode = publishedProject(needProject.get(t.objectRef) ?? null, projectRows);
      }
      wanted.set(`${t.taskId}\u0000${a.userId}`, {
        taskId: t.taskId, userId: a.userId, personId: oids.get(a.userId) ?? null, nature: t.nature, type: t.type, typeLabel: t.typeLabel,
        typeLabelEn: t.typeLabelEn, objectRef: t.objectRef, title: t.title, state: t.state, result: null, dueOn: t.dueOn, priority: t.priority,
        actions: t.actions, projectCode, link: `${base}${t.path}`, version: t.version,
      });
    }
  }

  const current = await tx.select().from(publishedTasks);
  const openTaskIds = new Set([...wanted.values()].map((w) => w.taskId));
  for (const w of wanted.values()) {
    const prev = current.find((r) => r.taskId === w.taskId && r.userId === w.userId);
    if (!prev) await tx.insert(publishedTasks).values({ ...w, createdAt: now, updatedAt: now });
    else if (!same(prev, w)) await tx.update(publishedTasks).set({ ...w, updatedAt: now }).where(and(eq(publishedTasks.taskId, w.taskId), eq(publishedTasks.userId, w.userId)));
  }

  // Rows no longer wanted: closed when the item left every queue, dropped when only this recipient lost it.
  const gone = current.filter((r) => !wanted.has(`${r.taskId}\u0000${r.userId}`));
  const scenarioRefs = gone.filter((r) => r.type === 'scenario' && r.state !== 'faite').map((r) => r.taskId.slice('scenario:'.length));
  const scenarioStatus = new Map(scenarioRefs.length
    ? (await tx.select({ ref: scenarios.ref, status: scenarios.status }).from(scenarios).where(inArray(scenarios.ref, scenarioRefs))).map((s) => [s.ref, s.status])
    : []);
  for (const r of gone) {
    const key = and(eq(publishedTasks.taskId, r.taskId), eq(publishedTasks.userId, r.userId));
    if (openTaskIds.has(r.taskId)) await tx.delete(publishedTasks).where(key);
    else if (r.state !== 'faite') {
      const result = r.nature === 'approbation' ? closedResult(r.type, scenarioStatus.get(r.taskId.slice('scenario:'.length)) ?? null) : null;
      await tx.update(publishedTasks).set({ state: 'faite', result, actions: ['ouvrir'], version: `closed:${r.version}`, updatedAt: now }).where(key);
    }
  }
  await tx.delete(publishedTasks).where(and(eq(publishedTasks.state, 'faite'), lt(publishedTasks.updatedAt, new Date(now.getTime() - CLOSED_KEPT_DAYS * 86_400_000))));
  return wanted.size;
}

function same(a: Row, b: Omit<Row, 'createdAt' | 'updatedAt'>): boolean {
  return a.personId === b.personId && a.nature === b.nature && a.type === b.type && a.title === b.title && a.state === b.state && a.result === b.result &&
    a.dueOn === b.dueOn && a.priority === b.priority && a.actions.join() === b.actions.join() && a.projectCode === b.projectCode && a.link === b.link &&
    a.version === b.version && a.objectRef === b.objectRef && a.typeLabel === b.typeLabel && a.typeLabelEn === b.typeLabelEn;
}
