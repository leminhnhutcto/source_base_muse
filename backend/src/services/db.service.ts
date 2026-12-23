import fs from "fs";
import path from "path";
import initSqlJs, { Database, SqlJsStatic } from "sql.js";

export class DbService {
  private readonly dbFilePath: string;
  private sqlModule: SqlJsStatic | null = null;
  private db: Database | null = null;

  constructor(dataDir: string, dbFileName = "mega_tool_muse.db") {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbFilePath = path.join(dataDir, dbFileName);
  }

  async init(): Promise<void> {
    if (this.db) return;

    const wasmLocate = (file: string): string => {
      const candidates = [
        path.join(process.resourcesPath || "", "app.asar.unpacked", "node_modules", "sql.js", "dist", file),
        path.join(__dirname, "..", "..", "node_modules", "sql.js", "dist", file),
        path.join(process.cwd(), "node_modules", "sql.js", "dist", file),
      ];
      for (const candidate of candidates) {
        if (candidate && fs.existsSync(candidate)) {
          return candidate;
        }
      }
      return file;
    };

    this.sqlModule = await initSqlJs({ locateFile: wasmLocate });

    if (fs.existsSync(this.dbFilePath)) {
      const fileBuffer = fs.readFileSync(this.dbFilePath);
      this.db = new this.sqlModule.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new this.sqlModule.Database();
    }

    this.db.run(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    this.persist();
  }

  private ensureReady(): Database {
    if (!this.db) {
      throw new Error("DbService chưa được khởi tạo (init chưa chạy).");
    }
    return this.db;
  }

  private persist(): void {
    const db = this.ensureReady();
    const data = db.export();
    const tmpPath = `${this.dbFilePath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbFilePath);
  }

  getSetting(key: string): string | null {
    const db = this.ensureReady();
    const stmt = db.prepare("SELECT value FROM settings WHERE key = ? LIMIT 1");
    try {
      stmt.bind([key]);
      if (stmt.step()) {
        const row = stmt.getAsObject();
        return typeof row.value === "string" ? row.value : String(row.value ?? "");
      }
      return null;
    } finally {
      stmt.free();
    }
  }

  setSetting(key: string, value: string): void {
    const db = this.ensureReady();
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, now]
    );
    this.persist();
  }

  deleteSetting(key: string): void {
    const db = this.ensureReady();
    db.run("DELETE FROM settings WHERE key = ?", [key]);
    this.persist();
  }

  getAllSettings(): Record<string, string> {
    const db = this.ensureReady();
    const stmt = db.prepare("SELECT key, value FROM settings");
    const result: Record<string, string> = {};
    try {
      while (stmt.step()) {
        const row = stmt.getAsObject();
        if (typeof row.key === "string") {
          result[row.key] = typeof row.value === "string" ? row.value : String(row.value ?? "");
        }
      }
      return result;
    } finally {
      stmt.free();
    }
  }

  saveSettingsBatch(entries: Record<string, string>): void {
    const db = this.ensureReady();
    const now = new Date().toISOString();
    db.run("BEGIN TRANSACTION");
    try {
      for (const [k, v] of Object.entries(entries)) {
        // Never allow bulk UI settings save to overwrite lease_token
        if (k === "lease_token") continue;
        db.run(
          `INSERT INTO settings (key, value, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [k, String(v ?? ""), now]
        );
      }
      db.run("COMMIT");
      this.persist();
    } catch (err) {
      db.run("ROLLBACK");
      throw err;
    }
  }

  close(): void {
    if (this.db) {
      try {
        this.persist();
        this.db.close();
      } catch (_e) {
        // ignore close error
      }
      this.db = null;
    }
  }
}
