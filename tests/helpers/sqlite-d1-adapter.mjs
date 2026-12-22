import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

function normalizeBindings(params) {
  return params.map((value, idx) => {
    if (value === undefined) {
      throw new TypeError(`D1_TYPE_ERROR: Bind parameter at index ${idx} is undefined.`);
    }
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    return value;
  });
}

function createPreparedStatement(rawDb, sql, boundValues = []) {
  return {
    sql,
    boundValues,
    bind(...params) {
      return createPreparedStatement(rawDb, sql, normalizeBindings(params));
    },
    async first(colName) {
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...boundValues);
      if (!row) return null;
      if (colName !== undefined) {
        return row[colName] ?? null;
      }
      return { ...row };
    },
    async all() {
      const stmt = rawDb.prepare(sql);
      const rows = stmt.all(...boundValues).map((r) => ({ ...r }));
      return {
        results: rows,
        success: true,
        meta: { changes: 0, last_row_id: 0 }
      };
    },
    async run() {
      const stmt = rawDb.prepare(sql);
      const info = stmt.run(...boundValues);
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes || 0),
          last_row_id: Number(info.lastInsertRowid || 0)
        }
      };
    }
  };
}

export function createSqliteD1Database(options = {}) {
  const filename = options.filename || ':memory:';
  const rawDb = new DatabaseSync(filename);
  rawDb.exec('PRAGMA foreign_keys = ON;');

  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  if (options.applyMigrations !== false && fs.existsSync(migrationsDir)) {
    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      rawDb.exec(sql);
    }
  }

  return {
    raw: rawDb,
    prepare(sql) {
      return createPreparedStatement(rawDb, sql);
    },
    async exec(sql) {
      rawDb.exec(sql);
      return { count: 1, duration: 0 };
    },
    async batch(statements) {
      const results = [];
      rawDb.exec('BEGIN IMMEDIATE;');
      try {
        for (const stmt of statements) {
          const compiled = rawDb.prepare(stmt.sql);
          const trimmed = stmt.sql.trim().toUpperCase();
          if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
            const rows = compiled.all(...stmt.boundValues).map((r) => ({ ...r }));
            results.push({ results: rows, success: true, meta: { changes: 0, last_row_id: 0 } });
          } else {
            const info = compiled.run(...stmt.boundValues);
            results.push({
              results: [],
              success: true,
              meta: {
                changes: Number(info.changes || 0),
                last_row_id: Number(info.lastInsertRowid || 0)
              }
            });
          }
        }
        rawDb.exec('COMMIT;');
        return results;
      } catch (err) {
        try {
          rawDb.exec('ROLLBACK;');
        } catch {}
        throw err;
      }
    },
    close() {
      rawDb.close();
    }
  };
}
