import { App as NativeApp } from "@capacitor/app";
import { db } from "./db";
import {
  emitStorageWarning,
  isNativeApp,
  isQuotaExceededError,
  persistPersistentValue,
  readPersistentValue,
  removePersistentValue,
} from "./capacitor-shell";

const AUTO_BACKUP_KEY = "mn-auto-backup-v1";
const AUTO_BACKUP_META_KEY = "mn-auto-backup-meta-v1";

let hooksRegistered = false;
let backupTimer: number | null = null;

export interface BackupPayload {
  version: number;
  exportedAt: number;
  identity: Awaited<ReturnType<typeof db.identity.toArray>>;
  associations: Awaited<ReturnType<typeof db.associations.toArray>>;
  members: Awaited<ReturnType<typeof db.members.toArray>>;
  transactions: Awaited<ReturnType<typeof db.transactions.toArray>>;
  pendingOps: Awaited<ReturnType<typeof db.pendingOps.toArray>>;
  securityLogs: Awaited<ReturnType<typeof db.securityLogs.toArray>>;
}

async function buildBackupPayload(): Promise<BackupPayload> {
  const [identity, associations, members, transactions, pendingOps, securityLogs] = await Promise.all([
    db.identity.toArray(),
    db.associations.toArray(),
    db.members.toArray(),
    db.transactions.toArray(),
    db.pendingOps.toArray(),
    db.securityLogs.toArray(),
  ]);

  return {
    version: 3,
    exportedAt: Date.now(),
    identity,
    associations,
    members,
    transactions,
    pendingOps,
    securityLogs,
  };
}

async function writeBackupSnapshot(source: string) {
  try {
    const payload = await buildBackupPayload();
    const serialized = JSON.stringify(payload);

    const snapshotSaved = await persistPersistentValue(AUTO_BACKUP_KEY, serialized);
    const metaSaved = await persistPersistentValue(
      AUTO_BACKUP_META_KEY,
      JSON.stringify({ exportedAt: payload.exportedAt, source })
    );

    if (!snapshotSaved || !metaSaved) {
      emitStorageWarning({
        code: "quota",
        source,
        message: "تعذر إكمال النسخة الاحتياطية التلقائية بسبب مساحة التخزين.",
      });
    }
  } catch (error) {
    emitStorageWarning({
      code: isQuotaExceededError(error) ? "quota" : "write",
      source,
      message: "فشلت النسخة الاحتياطية التلقائية. تأكد من توفر مساحة كافية على الجهاز.",
    });
  }
}

export function scheduleAutoBackup(source = "db-change") {
  if (backupTimer !== null) {
    window.clearTimeout(backupTimer);
  }

  backupTimer = window.setTimeout(() => {
    backupTimer = null;
    void writeBackupSnapshot(source);
  }, 900);
}

export async function flushAutoBackup(source = "manual") {
  if (backupTimer !== null) {
    window.clearTimeout(backupTimer);
    backupTimer = null;
  }

  await writeBackupSnapshot(source);
}

export async function exportBackupPayload() {
  return buildBackupPayload();
}

export async function getBackupMeta() {
  const raw = await readPersistentValue(AUTO_BACKUP_META_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as { exportedAt: number; source: string };
  } catch {
    return null;
  }
}

export async function clearAutoBackup() {
  await removePersistentValue(AUTO_BACKUP_KEY);
  await removePersistentValue(AUTO_BACKUP_META_KEY);
}

export async function restoreAutoBackupIfNeeded() {
  const raw = await readPersistentValue(AUTO_BACKUP_KEY);
  if (!raw) return false;

  const [identityCount, associationCount, memberCount, transactionCount] = await Promise.all([
    db.identity.count(),
    db.associations.count(),
    db.members.count(),
    db.transactions.count(),
  ]);

  if (identityCount || associationCount || memberCount || transactionCount) {
    return false;
  }

  try {
    const payload = JSON.parse(raw) as BackupPayload;

    await db.transaction(
      "rw",
      [db.identity, db.associations, db.members, db.transactions, db.pendingOps, db.securityLogs],
      async () => {
        if (payload.identity.length) await db.identity.bulkPut(payload.identity);
        if (payload.associations.length) await db.associations.bulkPut(payload.associations);
        if (payload.members.length) await db.members.bulkPut(payload.members);
        if (payload.transactions.length) await db.transactions.bulkPut(payload.transactions);
        if (payload.pendingOps.length) await db.pendingOps.bulkPut(payload.pendingOps);
        if (payload.securityLogs?.length) await db.securityLogs.bulkPut(payload.securityLogs);
      }
    );

    return true;
  } catch (error) {
    emitStorageWarning({
      code: "read",
      source: "backup-restore",
      message: "تعذر استعادة النسخة الاحتياطية التلقائية المحفوظة على الجهاز.",
    });
    return false;
  }
}

export function registerAutoBackupHooks() {
  if (hooksRegistered) return;
  hooksRegistered = true;

  for (const table of [db.identity, db.associations, db.members, db.transactions, db.pendingOps, db.securityLogs]) {
    table.hook("creating", () => {
      scheduleAutoBackup("create");
    });
    table.hook("updating", () => {
      scheduleAutoBackup("update");
      return undefined;
    });
    table.hook("deleting", () => {
      scheduleAutoBackup("delete");
    });
  }

  window.addEventListener("beforeunload", () => {
    void flushAutoBackup("beforeunload");
  });

  if (isNativeApp()) {
    void NativeApp.addListener("pause", () => {
      void flushAutoBackup("pause");
    });

    void NativeApp.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) {
        void flushAutoBackup("background");
      }
    });
  }
}
