// Reference queries of the publications Crucible asks Matrix to apply (M-18: Matrix defines and owns the pub_ views; no
// migration of Crucible creates one). Each query is tested against a migrated database (definitions.test.ts); Matrix copies
// it into its publications. A published column is never removed or renamed; a new one goes at the end.
import { PUB_TACHES_COLUMNS } from '@norma/charte/ds/task-rules';

/** Columns of crucible.pub_taches v1, in order (norma/contrats/taches-v1.md § 2). */
export const TACHES_COLUMNS = PUB_TACHES_COLUMNS;

/**
 * crucible.pub_taches — contract taches-v1 (Norma 2.4): the open items of Crucible's "To decide" queue (conflicts to arbitrate
 * or to veto, recovery and urgency scenarios submitted, slot proposals of the latest run, needs the engine could not place)
 * and those closed in the last 30 days, one row per recipient, from the projection `published_tasks`
 * (src/server/tasks/projection.ts). Only the recipients known to Clavis are published (`personne_id` = their `oid`, set at
 * their first sign-in). Phase 1, and the contract excludes the arbitrations with options and the scenarios of Crucible from
 * any remote decision: `decision_a_distance` is false. Titles never name a project; `projet` is the Keystone code of a
 * project that is not confidential.
 */
export const PUB_TACHES = `SELECT 'crucible'::text           AS outil,
       t.task_id                  AS tache_id,
       t.nature                   AS nature,
       t.type                     AS type,
       t.type_label               AS type_libelle,
       t.type_label_en            AS type_libelle_en,
       t.object_ref               AS objet_ref,
       t.title                    AS titre,
       t.person_id                AS personne_id,
       NULL::uuid                 AS pour_le_compte_de,
       t.state                    AS etat,
       t.result                   AS resultat,
       t.due_on                   AS echeance,
       t.priority                 AS priorite,
       t.actions                  AS actions,
       false                      AS decision_a_distance,
       false                      AS sensible,
       t.project_code             AS projet,
       NULL::text                 AS site,
       NULL::text                 AS filiale,
       t.link                     AS lien,
       t.version                  AS version,
       t.created_at               AS cree_le,
       t.updated_at               AS maj_le
FROM crucible.published_tasks t
WHERE t.person_id IS NOT NULL`;
