// Projection of Crucible's open decisions for the suite (contract norma/contrats/taches-v1.md § 1, `taches_publiees`): one
// row per item of the "To decide" queue and per recipient, rewritten by src/server/tasks/projection.ts in the transaction of
// each write that opens or closes a decision and by the job `tasks-projection` every 15 minutes. A closed item stays 30 days
// in state `faite`. Read by the reference query `crucible.pub_taches` (src/server/publications/definitions.ts), applied by
// Matrix: no migration creates the view.
import { sql } from 'drizzle-orm';
import { date, index, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { crucible } from './_schema';
import { TASK_ACTIONS, TASK_NATURES, TASK_PRIORITIES, TASK_RESULTS, TASK_STATES, filled, oneOf, rule, shaped } from './_checks';
import { users } from './organisation';

export const publishedTasks = crucible.table('published_tasks', {
  /** "conflict:C-2026-0002", "scenario:S-2026-0001", "proposals:R-2026-0003", "unplaced:N-2026-0007". */
  taskId: text('task_id').notNull(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  /** Clavis person id (`oid`) of the recipient once they have signed in; only these rows are published. */
  personId: uuid('person_id'),
  nature: text('nature').notNull(),
  type: text('type').notNull(),
  typeLabel: text('type_label').notNull(),
  typeLabelEn: text('type_label_en').notNull(),
  objectRef: text('object_ref'),
  /** Neutral title: never the name or the code of a confidential project. */
  title: text('title').notNull(),
  state: text('state').notNull(),
  result: text('result'),
  dueOn: date('due_on', { mode: 'string' }),
  priority: text('priority').notNull(),
  actions: text('actions').array().notNull(),
  /** Keystone code of a project that is not confidential, else null. */
  projectCode: text('project_code'),
  link: text('link').notNull(),
  version: text('version').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.taskId, t.userId] }),
  index('published_tasks_user_idx').on(t.userId),
  shaped('published_tasks_task_id_shape', t.taskId, '^[a-z_]+:[A-Z]{1,2}-[0-9]{4}-[0-9]{4,}$'),
  oneOf('published_tasks_nature_domain', t.nature, TASK_NATURES),
  shaped('published_tasks_type_shape', t.type, '^[a-z][a-z_]{1,39}$'),
  filled('published_tasks_type_label_filled', t.typeLabel),
  filled('published_tasks_type_label_en_filled', t.typeLabelEn),
  filled('published_tasks_title_filled', t.title),
  oneOf('published_tasks_state_domain', t.state, TASK_STATES),
  oneOf('published_tasks_result_domain', t.result, TASK_RESULTS),
  rule('published_tasks_result_decided', sql`${t.result} is null or (${t.nature} = 'approbation' and ${t.state} = 'faite')`),
  oneOf('published_tasks_priority_domain', t.priority, TASK_PRIORITIES),
  rule('published_tasks_actions_known', sql`cardinality(${t.actions}) > 0 and ${t.actions} <@ array[${sql.raw(TASK_ACTIONS.map((a) => `'${a}'`).join(', '))}]::text[]`),
  shaped('published_tasks_link_shape', t.link, '^https?://'),
  filled('published_tasks_version_filled', t.version),
]);
