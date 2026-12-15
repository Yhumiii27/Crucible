// French dictionaries, one file per area of the application (English source string → French). One French translation per
// key across the files (src/i18n/completeness.test.ts checks it). The strings of Norma's common block, « My tasks » and « My
// approvals » come with their French from the charter (TACHES_FR of norma/charte/ds/taches-fr.ts, COQUE.md § 2 bis.1).
import { TACHES_FR } from '@norma/charte/ds/taches-fr';
import admin from './admin.json';
import assistant from './assistant.json';
import auth from './auth.json';
import demo from './demo.json';
import incidents from './incidents.json';
import measure from './measure.json';
import needs from './needs.json';
import pilot from './pilot.json';
import planning from './planning.json';
import resources from './resources.json';
import shell from './shell.json';
import tasks from './tasks.json';
import ui from './ui.json';

const FILES: Record<string, Record<string, string>> = { admin, assistant, auth, demo, incidents, measure, needs, pilot, planning, resources, shell, tasks, ui };

export const FR_FILES = FILES;
/** The charter's French entries that differ from their English (a word that reads the same is left to the identity). */
export const FR_CHARTER: Record<string, string> = Object.fromEntries(Object.entries(TACHES_FR).filter(([en, fr]) => en !== fr));
export const FR_DICT: Record<string, string> = Object.assign({}, FR_CHARTER, ...Object.values(FILES));
