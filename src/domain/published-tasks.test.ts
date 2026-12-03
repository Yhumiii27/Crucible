import { describe, expect, it } from 'vitest';
import { rowProblems } from '@norma/charte/ds/task-rules';
import { clavisPersonId, closedResult, publishedProject, taskOfItem, tasksOfQueues, type QueueItem } from './published-tasks';

const conflict: QueueItem = { kind: 'conflict', ref: 'C-2026-0001', subject: 'PDE-ONE-ZONE', dueOn: '2026-10-26', vetoed: false, href: '/conflicts' };
const vetoed: QueueItem = { ...conflict, vetoed: true };
const scenario: QueueItem = { kind: 'scenario', ref: 'S-2026-0002', scenarioKind: 'urgency', incidentRef: 'AL-2026-0001', moves: 1, href: '/incidents' };
const props: QueueItem = { kind: 'proposals', ref: 'R-2026-0001', count: 4, late: 1, href: '/propose' };
const unplaced: QueueItem = { kind: 'unplaced', ref: 'N-2026-0001', projectCode: 'RD-ORION', href: '/propose' };

describe('published tasks of the decision queue', () => {
  it('each item: nature, type, neutral title, due date, priority; opened in Crucible only (phase 1)', () => {
    expect(taskOfItem(conflict)).toMatchObject({ taskId: 'conflict:C-2026-0001', nature: 'approbation', type: 'conflict', typeLabel: 'Conflit à arbitrer', title: 'C-2026-0001 — arbitrage attendu (PDE-ONE-ZONE)', dueOn: '2026-10-26', priority: 'normale', actions: ['ouvrir'], path: '/conflicts' });
    expect(taskOfItem(vetoed)).toMatchObject({ priority: 'haute', title: 'C-2026-0001 — veto sécurité, à réarbitrer (PDE-ONE-ZONE)' });
    expect(taskOfItem(vetoed).version).not.toBe(taskOfItem(conflict).version);
    expect(taskOfItem(scenario)).toMatchObject({ taskId: 'scenario:S-2026-0002', objectRef: 'AL-2026-0001', title: 'S-2026-0002 (AL-2026-0001) — urgence, 1 déplacement', priority: 'haute' });
    expect(taskOfItem(props)).toMatchObject({ nature: 'approbation', title: 'R-2026-0001 — 4 propositions à accepter, dont 1 en retard', priority: 'haute' });
    expect(taskOfItem(unplaced)).toMatchObject({ nature: 'tache', type: 'unplaced_need', title: 'N-2026-0001 — non placé par le moteur', projectCode: 'RD-ORION' });
  });

  it('a recipient holding several deciding roles gets each item once', () => {
    expect(tasksOfQueues([[conflict, props], [conflict]]).map((t) => t.taskId)).toEqual(['conflict:C-2026-0001', 'proposals:R-2026-0001']);
  });

  it('rows pass the common check of the contract', () => {
    for (const i of [conflict, vetoed, scenario, props, unplaced]) {
      const t = taskOfItem(i);
      expect(rowProblems({
        outil: 'crucible', tache_id: t.taskId, nature: t.nature, type: t.type, type_libelle: t.typeLabel, titre: t.title, personne_id: '00000000-0000-4000-8000-000000000001',
        etat: t.state, echeance: t.dueOn, priorite: t.priority, actions: t.actions, decision_a_distance: false, sensible: false, lien: `https://crucible.example${t.path}`, version: t.version, maj_le: '2026-10-22T09:00:00Z',
      })).toEqual([]);
    }
  });

  it('the project published is the Keystone code of a project that is not confidential, never a confidential one', () => {
    const projects = new Map([['RD-ORION', { confidential: false, keystoneCode: 'RDP-071' }], ['RD-VEGA', { confidential: true, keystoneCode: 'RDP-072' }], ['RD-NOVA', { confidential: false, keystoneCode: null }]]);
    expect(publishedProject('RD-ORION', projects)).toBe('RDP-071');
    expect(publishedProject('RD-VEGA', projects)).toBeNull();
    expect(publishedProject('RD-NOVA', projects)).toBeNull();
    expect(publishedProject(null, projects)).toBeNull();
  });

  it('the Clavis person id is a UUID; a closed scenario says its result', () => {
    expect(clavisPersonId('3F2504E0-4F89-41D3-9A0C-0305E82C3301')).toBe('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    expect(clavisPersonId('demo-user')).toBeNull();
    expect(clavisPersonId(null)).toBeNull();
    expect(closedResult('scenario', 'accepted')).toBe('approuvee');
    expect(closedResult('scenario', 'rejected')).toBe('refusee');
    expect(closedResult('conflict', 'decided')).toBeNull();
  });
});
