/* All settings as one file (backup/settings-restore.js). */
import { LARGEST_FILE } from '../../../shared/settings-file.js';
import { byItself } from '../schema-validation.js';
import { openSettingsFile } from '../../backup/settings-restore.js';

export async function settingsFile(app, about) {
  const file = openSettingsFile(about), itself = { ...byItself, bodyLimit: LARGEST_FILE };
  app.get('/settings-backup', async () => file.save());
  app.post('/settings-backup/check', itself, async ({ body }) => file.look(body));
  app.post('/settings-backup/restore', itself, async ({ body }) => file.restore(body));
  app.get('/settings-backup/before', async () => file.before());
  app.post('/settings-backup/undo', async ({ body }) => file.undo(body));
}
