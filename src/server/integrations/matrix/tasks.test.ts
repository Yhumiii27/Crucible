// Tasks of the whole suite (Norma 2.4, contract taches-v1 § 4): the simulation follows the contract; the views give the rows of
// the signed-in person only (and those they hold as a stand-in); a view that cannot be read is the banner « Matrix: source
// unavailable », never an error, and Crucible's own rows still show; matrix.pub_taches empty (today on the server) is an empty
// list.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { rowProblems, type TaskRow } from '@norma/charte/ds/task-rules';
import { localLink, mergeTasks } from '@/server/dal/tasks';
import { testDatabase, type TestDatabase } from '@/test/db';
import { readSuiteTasks, simulatedSuiteTasks, taskRowOf } from './tasks';

let t: TestDatabase;
beforeAll(async () => {
  t = await testDatabase({ seed: null });
});
afterAll(() => t.close());

const admin = async (q: string) => {
  const c = new pg.Client({ connectionString: t.url });
  await c.connect();
  try {
    await c.query(q);
  } finally {
    await c.end();
  }
};

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const TODAY = '2026-12-15';

const row = (id: string, person: string, standIn: string | null, nature = 'tache') =>
  `('keystone', '${id}', '${nature}', 'activity', 'Activité du planning', 'Planning activity', 'HLT-026', 'Titre ${id}', '${person}'::uuid, ${standIn ? `'${standIn}'::uuid` : 'null::uuid'},
    'a_faire', null, date '2026-12-20', 'normale', array['ouvrir']::text[], false, false, 'HLT-026', null, null, 'https://keystone.example/x', '1', now(), now())`;

describe('suite tasks (matrix.pub_taches)', () => {
  it('the simulated rows follow the contract, are dated from the business day and come from the other tools', () => {
    const rows = simulatedSuiteTasks(TODAY);
    for (const r of rows) expect(rowProblems(r), r.tache_id).toEqual([]);
    expect(rows.some((r) => r.echeance! < TODAY && r.etat !== 'faite')).toBe(true);
    expect(rows.every((r) => r.outil !== 'crucible')).toBe(true);
  });

  it('a row breaking the contract is left out', () => {
    expect(taskRowOf({ outil: 'x' })).toBeNull();
  });

  it('off: nothing; simulation: flagged; views without a person: nothing read', async () => {
    expect(await readSuiteTasks(t.db, { mode: 'off', personId: ME, today: TODAY })).toEqual({ rows: [], unavailable: [], simulated: false });
    expect((await readSuiteTasks(t.db, { mode: 'simulation', personId: null, today: TODAY })).simulated).toBe(true);
    expect(await readSuiteTasks(t.db, { mode: 'views', personId: null, today: TODAY })).toEqual({ rows: [], unavailable: [], simulated: false });
  });

  it('views: the view missing or not granted is the banner « matrix », never an error', async () => {
    expect(await readSuiteTasks(t.db, { mode: 'views', personId: ME, today: TODAY })).toEqual({ rows: [], unavailable: ['matrix'], simulated: false });
  });

  it('views: an empty publication is an empty list', async () => {
    await admin(`create schema matrix;
      create table matrix.taches (outil text, tache_id text, nature text, type text, type_libelle text, type_libelle_en text, objet_ref text, titre text,
        personne_id uuid, pour_le_compte_de uuid, etat text, resultat text, echeance date, priorite text, actions text[], decision_a_distance boolean,
        sensible boolean, projet text, site text, filiale text, lien text, version text, cree_le timestamptz, maj_le timestamptz);
      create view matrix.pub_taches as select * from matrix.taches;
      create table matrix.sources (outil text, etat text, verifie_le timestamptz, message text);
      create view matrix.pub_taches_sources as select * from matrix.sources;
      grant usage on schema matrix to ${t.role}; grant select on matrix.pub_taches, matrix.pub_taches_sources to ${t.role};`);
    expect(await readSuiteTasks(t.db, { mode: 'views', personId: ME, today: TODAY })).toEqual({ rows: [], unavailable: [], simulated: false });
  });

  it('views: only the person’s rows (and those held as a stand-in), with the sources that cannot be read', async () => {
    await admin(`insert into matrix.taches values ${row('activity:A-1', ME, null)}, ${row('activity:A-2', OTHER, null)}, ${row('step:S-1', OTHER, ME, 'approbation')};
      insert into matrix.sources values ('keystone', 'ok', now(), null), ('vigie', 'illisible', now(), 'permission denied'), ('codex', 'absente', now(), null);`);
    const r = await readSuiteTasks(t.db, { mode: 'views', personId: ME, today: TODAY });
    expect(r.rows.map((x) => x.tache_id).sort()).toEqual(['activity:A-1', 'step:S-1']);
    for (const x of r.rows) expect(rowProblems(x)).toEqual([]);
    expect(r.rows.find((x) => x.tache_id === 'activity:A-1')!.echeance).toBe('2026-12-20');
    expect(r.unavailable).toEqual(['codex', 'vigie']);
    const other = await readSuiteTasks(t.db, { mode: 'views', personId: OTHER, today: TODAY });
    expect(other.rows.map((x) => x.tache_id).sort()).toEqual(['activity:A-2', 'step:S-1']);
  });

  it('Crucible’s own rows show even when Matrix cannot be read, once, in place of their copy read back from Matrix', () => {
    const own: TaskRow = { ...simulatedSuiteTasks(TODAY)[0], outil: 'crucible', tache_id: 'conflict:C-2026-0002', titre: 'own', lien: '/conflicts?sheet=C-2026-0002', maj_le: '2026-12-15T10:00:00.000Z' };
    expect(mergeTasks({ rows: [], unavailable: ['matrix'], simulated: false }, [own])).toEqual({ rows: [own], unavailable: ['matrix'], simulated: false });
    const copy = { ...own, titre: 'copy', maj_le: '2026-12-15T11:00:00.000Z' };
    const merged = mergeTasks({ rows: [copy, simulatedSuiteTasks(TODAY)[1]], unavailable: [], simulated: false }, [own]);
    expect(merged.rows.filter((x) => x.outil === 'crucible').map((x) => x.titre)).toEqual(['own']);
    expect(merged.rows).toHaveLength(2);
  });

  it('a published link of Crucible opens in the same tab', () => {
    expect(localLink('https://crucible.example/conflicts?sheet=C-1', 'https://crucible.example')).toBe('/conflicts?sheet=C-1');
    expect(localLink('https://crucible.example', 'https://crucible.example')).toBe('/');
    expect(localLink('https://keystone.example/x', 'https://crucible.example')).toBe('https://keystone.example/x');
  });
});
