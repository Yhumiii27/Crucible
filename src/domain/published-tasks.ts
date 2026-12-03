// Crucible's tasks and approvals for the whole suite (contract norma/contrats/taches-v1.md, Norma 2.4): each item of the
// "To decide" queue (src/server/dal/decisions.ts `decisionQueue`, the routing rule of the screen) becomes one row per
// recipient of `crucible.pub_taches`. No new business rule here: who receives an item is who sees it in "To decide".
// Phase 1: nothing is decided from another tool — an arbitration with options and a recovery scenario are opened in
// Crucible only (contract § 3), so `actions` is ["ouvrir"] and `decision_a_distance` false. Titles are neutral: references,
// the rule or resource in competition, counts; never a project name, never the code of a confidential project. Pure module.
import type { TaskAction, TaskNature, TaskPriority, TaskState } from '@norma/charte/ds/task-rules';

/** The items of the decision queue, as decisionQueue returns them (structural: the domain imports nothing from the server). */
export type QueueItem =
  | { kind: 'conflict'; ref: string; subject: string; dueOn: string; vetoed: boolean; href: string }
  | { kind: 'scenario'; ref: string; scenarioKind: string; incidentRef: string | null; moves: number; href: string }
  | { kind: 'proposals'; ref: string; count: number; late: number; href: string }
  | { kind: 'unplaced'; ref: string; projectCode: string | null; href: string };

export type PublishedTaskType = 'conflict' | 'scenario' | 'proposals' | 'unplaced_need';

/** French and English labels of each type (`type_libelle`, `type_libelle_en`). */
export const TASK_TYPE_LABEL: Record<PublishedTaskType, { fr: string; en: string; nature: TaskNature }> = {
  conflict: { fr: 'Conflit à arbitrer', en: 'Conflict to arbitrate', nature: 'approbation' },
  scenario: { fr: 'Scénario de reprise à décider', en: 'Recovery scenario to decide', nature: 'approbation' },
  proposals: { fr: 'Propositions de créneaux', en: 'Slot proposals', nature: 'approbation' },
  unplaced_need: { fr: 'Besoin d’essai non placé', en: 'Test need not placed', nature: 'tache' },
};

/** What is published for one item (before the recipient, the link and the dates). */
export interface TaskContent {
  taskId: string;
  nature: TaskNature;
  type: PublishedTaskType;
  typeLabel: string;
  typeLabelEn: string;
  objectRef: string;
  title: string;
  state: TaskState;
  dueOn: string | null;
  priority: TaskPriority;
  actions: TaskAction[];
  /** Internal project code (Crucible) the item concerns, if any: replaced by its Keystone code, or dropped when confidential. */
  projectCode: string | null;
  /** Path of the page where it is decided. */
  path: string;
  /** Changes whenever what is expected changes (a decision on an older version is stale). */
  version: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** The published content of one item of the queue. */
export function taskOfItem(i: QueueItem): TaskContent {
  const base = (type: PublishedTaskType) => ({ type, nature: TASK_TYPE_LABEL[type].nature, typeLabel: TASK_TYPE_LABEL[type].fr, typeLabelEn: TASK_TYPE_LABEL[type].en, state: 'a_faire' as const, actions: ['ouvrir'] as TaskAction[], path: i.href });
  switch (i.kind) {
    case 'conflict':
      return {
        ...base('conflict'), taskId: `conflict:${i.ref}`, objectRef: i.ref,
        title: i.vetoed ? `${i.ref} — veto sécurité, à réarbitrer (${i.subject})` : `${i.ref} — arbitrage attendu (${i.subject})`,
        dueOn: i.dueOn, priority: i.vetoed ? 'haute' : 'normale', projectCode: null, version: `${i.vetoed ? 'vetoed' : 'open'}:${i.dueOn}`,
      };
    case 'scenario':
      return {
        ...base('scenario'), taskId: `scenario:${i.ref}`, objectRef: i.incidentRef ?? i.ref,
        title: `${i.ref}${i.incidentRef ? ` (${i.incidentRef})` : ''} — ${i.scenarioKind === 'urgency' ? 'urgence' : 'reprise'}, ${plural(i.moves, 'déplacement', 'déplacements')}`,
        dueOn: null, priority: i.scenarioKind === 'urgency' ? 'haute' : 'normale', projectCode: null, version: `submitted:${i.moves}`,
      };
    case 'proposals':
      return {
        ...base('proposals'), taskId: `proposals:${i.ref}`, objectRef: i.ref,
        title: `${i.ref} — ${plural(i.count, 'proposition à accepter', 'propositions à accepter')}${i.late ? `, dont ${i.late} en retard` : ''}`,
        dueOn: null, priority: i.late ? 'haute' : 'normale', projectCode: null, version: `${i.count}:${i.late}`,
      };
    case 'unplaced':
      return {
        ...base('unplaced_need'), taskId: `unplaced:${i.ref}`, objectRef: i.ref, title: `${i.ref} — non placé par le moteur`,
        dueOn: null, priority: 'normale', projectCode: i.projectCode, version: 'unplaced',
      };
  }
}

/** The tasks of one recipient: the union of the queues of the deciding roles they hold, each item once. */
export function tasksOfQueues(queues: readonly (readonly QueueItem[])[]): TaskContent[] {
  const seen = new Map<string, TaskContent>();
  for (const q of queues) for (const i of q) {
    const t = taskOfItem(i);
    if (!seen.has(t.taskId)) seen.set(t.taskId, t);
  }
  return [...seen.values()];
}

/**
 * `projet` of a row: the Keystone code of a project that is not confidential; never anything for a confidential one (the
 * publication is read by every tool of the suite).
 */
export function publishedProject(code: string | null, projects: ReadonlyMap<string, { confidential: boolean; keystoneCode: string | null }>): string | null {
  if (!code) return null;
  const p = projects.get(code);
  return p && !p.confidential ? p.keystoneCode : null;
}

/** A Clavis person id is a UUID; anything else (a demo account, an Entra id of another shape) is not published. */
export const clavisPersonId = (oid: string | null): string | null =>
  oid && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(oid) ? oid.toLowerCase() : null;

/** Closed rows stay published 30 days (« décidé cette semaine »), then are removed (contract § 1). */
export const CLOSED_KEPT_DAYS = 30;

/** Result of a closed approval: only a scenario says whether it was accepted or rejected. */
export function closedResult(type: string, scenarioStatus: string | null): 'approuvee' | 'refusee' | null {
  if (type !== 'scenario') return null;
  return scenarioStatus === 'accepted' ? 'approuvee' : scenarioStatus === 'rejected' ? 'refusee' : null;
}
