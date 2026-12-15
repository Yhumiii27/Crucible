import 'server-only';
// Tasks and approvals of the whole suite (Norma 2.4, contract norma/contrats/taches-v1.md § 4): read in matrix.pub_taches
// for the signed-in person (`personne_id` = the Clavis person id, and `pour_le_compte_de` for the stand-ins), with
// matrix.pub_taches_sources for the « source unavailable » banner (CRUCIBLE_SUITE_TASKS=views, link `lecture
// matrix.pub_taches` granted by Matrix). Mode `simulation`: fictitious rows of other tools dated from the business day, for the
// demonstration. Read at display time, never copied. Never throws: a view that cannot be read gives the banner « Matrix:
// source unavailable », and Crucible's own rows (src/server/dal/tasks.ts) are still shown.
import { sql } from 'drizzle-orm';
import { addDays, dedupe, PUB_TACHES_COLUMNS, rowProblems, type TaskRow } from '@norma/charte/ds/task-rules';
import type { SuiteTasksMode } from '@/server/config/parse';
import type { DB } from '@/server/db/types';
import { log } from '@/server/log';

export const SUITE_TASKS_VIEWS = { tasks: 'matrix.pub_taches', sources: 'matrix.pub_taches_sources' } as const;

export interface SuiteTasks {
  rows: TaskRow[];
  /** Tools whose publication could not be read (banner). */
  unavailable: string[];
  /** The rows of the other tools are the demonstration's simulation. */
  simulated: boolean;
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : null);
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' ? v.slice(0, 10) : null);

/** A row of matrix.pub_taches as the charter's components read it; null when it breaks the contract. */
export function taskRowOf(r: Record<string, unknown>): TaskRow | null {
  const row = {
    ...r,
    echeance: day(r.echeance),
    cree_le: iso(r.cree_le) ?? undefined,
    maj_le: iso(r.maj_le) ?? '',
    personne_id: r.personne_id == null ? '' : String(r.personne_id),
    pour_le_compte_de: r.pour_le_compte_de == null ? null : String(r.pour_le_compte_de),
    actions: Array.isArray(r.actions) ? r.actions : [],
    version: r.version == null ? '' : String(r.version),
  } as unknown as TaskRow;
  return rowProblems(row).length ? null : row;
}

const DEMO_PERSON = '00000000-0000-4000-8000-000000000001';

/** Fictitious rows of the other tools (simulation), dated from the business day `today`: never a real person or project. */
export function simulatedSuiteTasks(today: string, now = new Date()): TaskRow[] {
  const at = now.toISOString();
  const base = { personne_id: DEMO_PERSON, pour_le_compte_de: null, resultat: null, sensible: false, decision_a_distance: false, site: null, filiale: null, cree_le: at, maj_le: at } as const;
  return [
    { ...base, outil: 'keystone', tache_id: 'activity:HLT-026-TST-03', nature: 'tache', type: 'activity', type_libelle: 'Activité du planning', type_libelle_en: 'Planning activity', objet_ref: 'HLT-026', titre: 'Essais de qualification du prototype, campagne 2', etat: 'en_cours', echeance: addDays(today, 4), priorite: 'haute', actions: ['ouvrir', 'commenter'], projet: 'HLT-026', lien: 'https://keystone.example/projects/HLT-026/schedule', version: '3' },
    { ...base, outil: 'codex', tache_id: 'step:PRO-ESS-0012-A-1', nature: 'approbation', type: 'circuit_step', type_libelle: 'Étape de circuit', type_libelle_en: 'Approval step', objet_ref: 'PRO-ESS-0012', titre: 'Protocole d’essai de tenue en température, révision A — vérification', etat: 'a_faire', echeance: addDays(today, 2), priorite: 'normale', actions: ['ouvrir', 'approuver', 'refuser'], projet: null, lien: 'https://codex.example/documents/PRO-ESS-0012', version: '5' },
    { ...base, outil: 'codex', tache_id: 'review:NOT-ESS-0004', nature: 'tache', type: 'review', type_libelle: 'Revue de document', type_libelle_en: 'Document review', objet_ref: 'NOT-ESS-0004', titre: 'Revue périodique de la consigne du laboratoire', etat: 'en_attente', echeance: addDays(today, 15), priorite: 'normale', actions: ['ouvrir'], projet: null, lien: 'https://codex.example/documents/NOT-ESS-0004', version: '2' },
    { ...base, outil: 'vigie', tache_id: 'action:AC-260211', nature: 'tache', type: 'action', type_libelle: 'Action QSE', type_libelle_en: 'QHSE action', objet_ref: 'AC-260211', titre: 'Remplacer le capteur de la cellule d’essai après le contrôle périodique', etat: 'a_faire', echeance: addDays(today, -1), priorite: 'haute', actions: ['ouvrir'], projet: null, lien: 'https://vigie.example/actions?sel=AC-260211', version: '4' },
    { ...base, outil: 'cursus', tache_id: 'training:FOR-2026-0318', nature: 'tache', type: 'training', type_libelle: 'Formation à suivre', type_libelle_en: 'Training to attend', objet_ref: 'FOR-2026-0318', titre: 'Recyclage de l’habilitation électrique', etat: 'faite', echeance: addDays(today, -5), priorite: 'normale', actions: ['ouvrir'], projet: null, lien: 'https://cursus.example/formations', version: '6' },
  ];
}

/** The person's tasks and approvals of the whole suite (deduplicated). `personId` is the Clavis person id (null without one). */
export async function readSuiteTasks(db: DB, opts: { mode: SuiteTasksMode; personId: string | null; today: string }): Promise<SuiteTasks> {
  if (opts.mode === 'off') return { rows: [], unavailable: [], simulated: false };
  if (opts.mode === 'simulation') return { rows: dedupe(simulatedSuiteTasks(opts.today)), unavailable: [], simulated: true };
  if (!opts.personId) return { rows: [], unavailable: [], simulated: false };
  try {
    const r = await db.execute(sql`select ${sql.raw(PUB_TACHES_COLUMNS.join(', '))} from ${sql.raw(SUITE_TASKS_VIEWS.tasks)}
      where personne_id::text = ${opts.personId} or pour_le_compte_de::text = ${opts.personId}`);
    const rows = dedupe((r.rows as Record<string, unknown>[]).map(taskRowOf).filter((x): x is TaskRow => !!x));
    let unavailable: string[] = [];
    try {
      const s = await db.execute(sql`select outil from ${sql.raw(SUITE_TASKS_VIEWS.sources)} where etat <> 'ok' order by outil`);
      unavailable = (s.rows as { outil: string }[]).map((x) => x.outil);
    } catch {
      unavailable = [];
    }
    return { rows, unavailable, simulated: false };
  } catch (e) {
    log.warn('matrix.pub_taches not read', { component: 'matrix', error: e instanceof Error ? e.message : String(e) });
    return { rows: [], unavailable: ['matrix'], simulated: false };
  }
}
