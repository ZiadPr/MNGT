import { App as NativeApp } from "@capacitor/app";
import { LocalNotifications, type LocalNotificationSchema } from "@capacitor/local-notifications";
import { db } from "./db";
import { isNativeApp, persistPersistentValue, readPersistentValue } from "./capacitor-shell";
import { getIdentity } from "./identity";

const DAY_MS = 24 * 60 * 60 * 1000;
const CHANNEL_ID = "moneynote-reminders";
const NOTIFICATION_IDS_KEY = "mn-notification-ids-v1";

let hooksRegistered = false;
let syncTimer: number | null = null;

function cycleDurationMs(cycleType: "monthly" | "weekly" | "custom") {
  if (cycleType === "weekly") return 7 * DAY_MS;
  return 30 * DAY_MS;
}

function positiveHash(input: string) {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) || 1;
}

async function loadPreviousNotificationIds() {
  const raw = await readPersistentValue(NOTIFICATION_IDS_KEY);
  if (!raw) return [];

  try {
    const ids = JSON.parse(raw) as number[];
    return Array.isArray(ids) ? ids.filter((value) => Number.isInteger(value)) : [];
  } catch {
    return [];
  }
}

async function saveNotificationIds(ids: number[]) {
  await persistPersistentValue(NOTIFICATION_IDS_KEY, JSON.stringify(ids));
}

export async function ensureNotificationPermissions() {
  if (!isNativeApp()) return false;

  const permission = await LocalNotifications.checkPermissions();
  if (permission.display === "granted") {
    return true;
  }

  const requested = await LocalNotifications.requestPermissions();
  return requested.display === "granted";
}

async function ensureNotificationChannel() {
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: "MoneyNote Reminders",
    description: "تنبيهات مواعيد الدفع وقبض الدور",
    importance: 5,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: "#5B63FF",
  });
}

async function buildReminderNotifications() {
  const identity = await getIdentity();
  if (!identity) return [];

  const [associations, members, transactions] = await Promise.all([
    db.associations.toArray(),
    db.members.toArray(),
    db.transactions.toArray(),
  ]);

  const now = Date.now();
  const reminders: LocalNotificationSchema[] = [];

  for (const association of associations) {
    const membership = members.find(
      (member) => member.associationId === association.id && member.publicId === identity.publicId
    );

    if (!membership) continue;

    const payoutReminderAt = membership.payoutDate - DAY_MS;
    if (!membership.payoutCollected && payoutReminderAt > now + 60_000) {
      reminders.push({
        id: positiveHash(`payout:${association.id}:${membership.turn}`),
        title: "تذكير بموعد قبض الدور",
        body: `يتبقى يوم واحد على قبض دورك في ${association.name}.`,
        largeBody: `موعد قبض الدور في ${association.name} غدًا. افتح التطبيق لمراجعة تفاصيل القبض والتأكيد.`,
        channelId: CHANNEL_ID,
        schedule: {
          at: new Date(payoutReminderAt),
          allowWhileIdle: true,
        },
        autoCancel: true,
        extra: {
          type: "payout-reminder",
          associationId: association.id,
        },
      });
    }

    const confirmedInstallments = transactions.filter(
      (transaction) =>
        transaction.associationId === association.id &&
        transaction.memberPublicId === identity.publicId &&
        transaction.kind === "installment" &&
        transaction.status === "confirmed"
    ).length;

    if (confirmedInstallments >= association.membersCount) continue;

    const nextDueAt = association.startDate + confirmedInstallments * cycleDurationMs(association.cycleType);
    const installmentReminderAt = nextDueAt - DAY_MS;

    if (installmentReminderAt > now + 60_000) {
      reminders.push({
        id: positiveHash(`installment:${association.id}:${confirmedInstallments + 1}`),
        title: "تذكير بموعد سداد القسط",
        body: `القسط التالي في ${association.name} موعده غدًا.`,
        largeBody: `يتبقى يوم واحد على سداد القسط التالي في ${association.name}. افتح التطبيق وجهّز عملية الدفع قبل الموعد.`,
        channelId: CHANNEL_ID,
        schedule: {
          at: new Date(installmentReminderAt),
          allowWhileIdle: true,
        },
        autoCancel: true,
        extra: {
          type: "installment-reminder",
          associationId: association.id,
          dueAt: nextDueAt,
        },
      });
    }
  }

  return reminders;
}

export async function syncAssociationReminders() {
  if (!isNativeApp()) return;

  try {
    const granted = await ensureNotificationPermissions();
    if (!granted) return;

    await ensureNotificationChannel();

    const previousIds = await loadPreviousNotificationIds();
    if (previousIds.length) {
      await LocalNotifications.cancel({
        notifications: previousIds.map((id) => ({ id })),
      });
    }

    const notifications = await buildReminderNotifications();
    if (notifications.length) {
      await LocalNotifications.schedule({ notifications });
    }

    await saveNotificationIds(notifications.map((notification) => notification.id));
  } catch {
    // Native notification scheduling should never block app startup.
  }
}

export function scheduleReminderSync() {
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
  }

  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    void syncAssociationReminders();
  }, 800);
}

export function registerReminderHooks() {
  if (hooksRegistered) return;
  hooksRegistered = true;

  for (const table of [db.associations, db.members, db.transactions]) {
    table.hook("creating", () => {
      scheduleReminderSync();
    });
    table.hook("updating", () => {
      scheduleReminderSync();
      return undefined;
    });
    table.hook("deleting", () => {
      scheduleReminderSync();
    });
  }

  if (isNativeApp()) {
    void NativeApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) {
        scheduleReminderSync();
      }
    });
  }
}
