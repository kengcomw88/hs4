import { getPool } from './db';
import { getFirstEnv } from './env';
import type { InstitutionSettings } from './types';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';

const DEFAULT_SETTINGS: InstitutionSettings = {
  hospital_name: 'โรงพยาบาลโขงเจียม',
  hospital_location: 'อำเภอโขงเจียม จังหวัดอุบลราชธานี',
  system_title: 'ระบบประเมินมาตรฐานระบบบริการสุขภาพ (HS4)',
  system_short_title: 'ระบบประเมินมาตรฐาน HS4',
};

export function getDefaultInstitutionSettings(): InstitutionSettings {
  return {
    hospital_name: getFirstEnv(['HOSPITAL_NAME'], DEFAULT_SETTINGS.hospital_name),
    hospital_location: getFirstEnv(['HOSPITAL_LOCATION'], DEFAULT_SETTINGS.hospital_location),
    system_title: getFirstEnv(['SYSTEM_TITLE'], DEFAULT_SETTINGS.system_title),
    system_short_title: getFirstEnv(['SYSTEM_SHORT_TITLE'], DEFAULT_SETTINGS.system_short_title),
  };
}

async function ensureSettingsTable(): Promise<void> {
  await getPool().execute(
    `CREATE TABLE IF NOT EXISTS system_settings (
      setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
      setting_value TEXT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
}

export async function getInstitutionSettings(): Promise<InstitutionSettings> {
  const settings = getDefaultInstitutionSettings();
  try {
    await ensureSettingsTable();
    const [rows] = await getPool().query<RowDataPacket[]>(
      'SELECT setting_key, setting_value FROM system_settings'
    );
    for (const row of rows) {
      const key = String(row.setting_key);
      if (key in settings) {
        const value = String(row.setting_value ?? '').trim();
        if (value) {
          (settings as Record<string, string>)[key] = value;
        }
      }
    }
  } catch (err) {
    console.error('[SETTINGS] Failed to load institution settings:', err instanceof Error ? err.message : err);
  }
  return settings;
}

export async function updateInstitutionSettings(input: InstitutionSettings): Promise<InstitutionSettings> {
  await ensureSettingsTable();
  const normalized: InstitutionSettings = {
    hospital_name: input.hospital_name.trim(),
    hospital_location: input.hospital_location.trim(),
    system_title: input.system_title.trim(),
    system_short_title: input.system_short_title.trim(),
  };

  for (const [key, value] of Object.entries(normalized)) {
    await getPool().execute<ResultSetHeader>(
      `INSERT INTO system_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value]
    );
  }
  return getInstitutionSettings();
}
