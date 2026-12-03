import type { BackupFile } from '../types';
import { parseBackup } from '../lib/backupFormat';
import { checkRepo, getTextFile } from './github';
import { BACKUP_PATH } from './backup';

export interface ConnectResult {
  expires: string | null;
  remote: BackupFile | null;
}

/** Token prüfen und vorhandenes Backup laden. */
export async function connect(token: string, repo: string): Promise<ConnectResult> {
  const check = await checkRepo(token, repo);
  if (!check.canWrite) throw new Error('Kein Schreibzugriff auf das Repo');
  const file = await getTextFile(token, repo, BACKUP_PATH);
  return { expires: check.expires, remote: file ? parseBackup(file.text) : null };
}
