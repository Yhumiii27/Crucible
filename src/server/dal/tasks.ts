import 'server-only';
// « My tasks » and « My approvals » (Norma 2.4, COQUE.md § 2 bis): the person's rows of the whole suite
// (src/server/integrations/matrix/tasks.ts) and Crucible's own rows — the projection of the "To decide" queue
// (`published_tasks`, src/server/tasks/projection.ts) — each counted once (`dedupe`). The own rows are read here directly, so
// they show even when matrix.pub_taches cannot be read (scope « This tool »). Memoised per request.
import { dedupe, type TaskAction, type TaskNature, type TaskPriority, type TaskResult, type TaskRow, type TaskState } from '@norma/charte/ds/task-rules';
import { eq } from 'drizzle-orm';
import { cache } from 'react';
import { clavisPersonId } from '@/domain/published-tasks';
import { getConfig } from '@/server/config';
import { getDb } from '@/server/db/client';
import { publishedTasks, users } from '@/server/db/schema';
import type { DB } from '@/server/db/types';
import { readSuiteTasks, type SuiteTasks } from '@/server/integrations/matrix/tasks';
import { linkBase } from '@/server/tasks/projection';
import type { Viewer } from '@/server/viewer';

/** The Clavis person id of a Crucible account (its Entra / Clavis `oid`), null for an account that never signed in. */
export async function personIdOf(db: DB, userId: string): Promise<string | null> {
  const [u] = await db.select({ oid: users.entraObjectId }).from(users).where(eq(users.id, userId));
  return clavisPersonId(u?.oid ?? null);
}

/** A published link of Crucible (absolute, for the other tools) as a path of this server, so it opens in the same tab. */
export function localLink(link: string, base: string): string {
  return link.startsWith(`${base}/`) ? link.slice(base.length) : link === base ? '/' : link;
}

/** Crucible's own rows of an account, shaped like the rows of matrix.pub_taches. */
export async function ownTaskRows(db: DB, userId: string): Promise<TaskRow[]> {
  const rows = await db.select().from(publishedTasks).where(eq(publishedTasks.userId, userId));
  const base = linkBase();
  return rows.map((r): TaskRow => ({
    outil: 'crucible', tache_id: r.taskId, nature: r.nature as TaskNature, type: r.type, type_libelle: r.typeLabel, type_libelle_en: r.typeLabelEn,
    objet_ref: r.objectRef, titre: r.title, personne_id: r.personId ?? r.userId, pour_le_compte_de: null, etat: r.state as TaskState,
    resultat: r.result as TaskResult, echeance: r.dueOn, priorite: r.priority as TaskPriority, actions: r.actions as TaskAction[],
    decision_a_distance: false, sensible: false, projet: r.projectCode, site: null, filiale: null, lien: localLink(r.link, base), version: r.version,
    cree_le: r.createdAt.toISOString(), maj_le: r.updatedAt.toISOString(),
  }));
}

/** Crucible's own rows and those of the whole suite: a row of Crucible read back from Matrix gives way to the own row. */
export function mergeTasks(suite: SuiteTasks, own: readonly TaskRow[]): SuiteTasks {
  const mine = new Set(own.map((o) => o.tache_id));
  return { ...suite, rows: dedupe([...suite.rows.filter((r) => r.outil !== 'crucible' || !mine.has(r.tache_id)), ...own]) };
}

/** Every task and approval of the viewer (the badges of the common block, My tasks, My approvals, the home's box). */
export const allTasksOf = cache(async (v: Viewer, today: string): Promise<SuiteTasks> => {
  const db = await getDb();
  const [personId, own] = await Promise.all([personIdOf(db, v.userId), ownTaskRows(db, v.userId)]);
  const suite = await readSuiteTasks(db, { mode: getConfig().suiteTasks, personId, today });
  return mergeTasks(suite, own);
});
