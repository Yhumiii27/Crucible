// Contract taches-v1 (Norma 2.4) on a fresh PostgreSQL database with the demo data set: the projection of the "To decide"
// queue per recipient, the reference query crucible.pub_taches (columns of the contract, in order; rows valid for the
// common check), a closed item kept in state `faite`, and the confidential project never published. The business clock
// follows the (fake) system time, Thu 22 Oct 2026.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { eq, sql } from 'drizzle-orm';
import { rowProblems, type TaskRow } from '@norma/charte/ds/task-rules';
import { REAL_CLOCK } from '@/domain/clock';
import { parisInstant } from '@/lib/dates';
import { setClockForTests } from '@/server/clock';
import { conflicts, publishedTasks, roleAssignments, users } from '@/server/db/schema';
import { PUB_TACHES, TACHES_COLUMNS } from '@/server/publications/definitions';
import { rebuildPublishedTasks } from '@/server/tasks/projection';
import { testDatabase, type TestDatabase } from '@/test/db';

let t: TestDatabase;
beforeAll(async () => {
  t = await testDatabase();
  setClockForTests(REAL_CLOCK);
});
afterAll(async () => {
  setClockForTests(null);
  await t.close();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(parisInstant('2026-10-22', '11:00'));
});
afterEach(() => vi.useRealTimers());

/** node-postgres reads a `date` as a local midnight. */
const dayOf = (d: unknown) => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : (d as string | null));
const rebuild = () => t.db.transaction((tx) => rebuildPublishedTasks(tx, new Date()));
const published = async () => (await t.handle.pool.query(PUB_TACHES)).rows as TaskRow[];
const emailsOf = async (role: string) =>
  (await t.db.select({ email: users.email }).from(users).innerJoin(roleAssignments, eq(roleAssignments.userId, users.id)).where(eq(roleAssignments.role, role as 'coordinator'))).map((u) => u.email);

describe('crucible.pub_taches', () => {
  it('publishes nothing for the people Clavis does not know yet (no oid)', async () => {
    expect(await rebuild()).toBeGreaterThan(0);
    expect(await published()).toEqual([]);
  });

  it('one row per item of "To decide" and per recipient, in the columns of the contract, each valid', async () => {
    await t.db.update(users).set({ entraObjectId: sql`gen_random_uuid()::text` });
    await rebuild();
    const { rows, fields } = await t.handle.pool.query(PUB_TACHES);
    expect(fields.map((f) => f.name)).toEqual([...TACHES_COLUMNS]);
    const tasks = rows as TaskRow[];
    for (const r of tasks) expect(rowProblems({ ...r, echeance: dayOf(r.echeance), maj_le: new Date(r.maj_le).toISOString() }), r.tache_id).toEqual([]);
    expect(tasks.every((r) => r.outil === 'crucible' && !r.decision_a_distance && !r.sensible && r.lien.startsWith('http'))).toBe(true);

    const coordinators = await emailsOf('coordinator');
    const coordinatorRows = await t.db.select({ taskId: publishedTasks.taskId }).from(publishedTasks).innerJoin(users, eq(users.id, publishedTasks.userId)).where(eq(users.email, coordinators[0]));
    expect(coordinatorRows.map((r) => r.taskId).sort()).toEqual(['conflict:C-2026-0001', 'proposals:R-2026-0001', 'unplaced:N-2026-0001']);
    const safety = await emailsOf('safety');
    const safetyRows = await t.db.select({ taskId: publishedTasks.taskId }).from(publishedTasks).innerJoin(users, eq(users.id, publishedTasks.userId)).where(eq(users.email, safety[0]));
    expect(safetyRows.map((r) => r.taskId)).toEqual(['conflict:C-2026-0001']);
  });

  it('never names the confidential project, in a title or in `projet`', async () => {
    const text = JSON.stringify(await published());
    expect(text).not.toMatch(/CASSIOPEE|Cassiopée/i);
  });

  it('a decided conflict stays 30 days as done, then leaves; an unchanged row keeps its date', async () => {
    const before = await published();
    await rebuild();
    expect((await published()).map((r) => String(r.maj_le))).toEqual(before.map((r) => String(r.maj_le)));
    await t.db.update(conflicts).set({ status: 'decided' }).where(eq(conflicts.ref, 'C-2026-0001'));
    await rebuild();
    const done = (await published()).filter((r) => r.tache_id === 'conflict:C-2026-0001');
    expect(done.length).toBeGreaterThan(0);
    expect(done.every((r) => r.etat === 'faite' && r.resultat === null && r.actions.join() === 'ouvrir')).toBe(true);
    vi.setSystemTime(parisInstant('2026-11-30', '11:00'));
    await rebuild();
    expect((await published()).some((r) => r.tache_id === 'conflict:C-2026-0001')).toBe(false);
  });
});
