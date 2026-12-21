import type { Department, NotificationRecord, UserRole } from "@futeone/contracts";
import type pg from "pg";
import { getDatabasePool } from "../../infrastructure/database/pool.js";

type Queryable = Pick<pg.Pool, "query"> | Pick<pg.PoolClient, "query">;

interface NotificationRow {
  id: string;
  change_id: string;
  type: "CHANGE_APPROVED" | "CHANGE_REJECTED";
  title: string;
  body: string;
  read_at: Date | null;
  created_at: Date;
}

function mapRow(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    changeId: row.change_id,
    type: row.type,
    title: row.title,
    body: row.body,
    readAt: row.read_at ? row.read_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  };
}

function departmentsToRoles(departments: Department[]): UserRole[] {
  const roles = new Set<UserRole>();
  for (const dept of departments) {
    if (dept === "DESIGN") roles.add("DESIGNER");
    if (dept === "MARKETING") roles.add("MARKETING");
    if (dept === "SALES") roles.add("SALES");
  }
  return Array.from(roles);
}

export async function createApprovalNotifications(
  db: Queryable,
  params: {
    organisationId: string;
    changeId: string;
    projectName: string;
    field: string;
    oldValue: string | null;
    newValue: string | null;
    affectedDepartments: Department[];
    comment?: string | null;
  },
): Promise<number> {
  const targetRoles = departmentsToRoles(params.affectedDepartments);
  if (targetRoles.length === 0) {
    return 0;
  }

  const title = `Approved: ${params.field} (${params.projectName})`;
  const transition =
    params.oldValue && params.newValue
      ? `"${params.oldValue}" → "${params.newValue}"`
      : params.newValue
        ? `Added "${params.newValue}"`
        : params.oldValue
          ? `Removed "${params.oldValue}"`
          : "Updated in the latest brief";
  const body = params.comment
    ? `${transition}. Reviewer note: ${params.comment}`
    : `${transition}. Review the approved details and suggested action.`;

  const result = await db.query(
    `INSERT INTO notifications (organisation_id, user_id, change_id, type, title, body)
     SELECT $1, u.id, $2, 'CHANGE_APPROVED', $3, $4
     FROM users u
     WHERE u.organisation_id = $1
       AND u.role = ANY($5::text[])
     ON CONFLICT (user_id, change_id, type) DO NOTHING`,
    [params.organisationId, params.changeId, title, body, targetRoles],
  );

  return result.rowCount ?? 0;
}

export async function createRejectionNotifications(
  db: Queryable,
  params: {
    organisationId: string;
    changeId: string;
    projectName: string;
    field: string;
    comment: string;
  },
): Promise<number> {
  const title = `Rejected: ${params.field} (${params.projectName})`;
  const body = `Reviewer feedback: ${params.comment}`;

  const result = await db.query(
    `INSERT INTO notifications (organisation_id, user_id, change_id, type, title, body)
     SELECT $1, u.id, $2, 'CHANGE_REJECTED', $3, $4
     FROM users u
     WHERE u.organisation_id = $1
       AND u.role = 'DESIGNER'
     ON CONFLICT (user_id, change_id, type) DO NOTHING`,
    [params.organisationId, params.changeId, title, body],
  );

  return result.rowCount ?? 0;
}

export async function listNotificationsForUser(
  organisationId: string,
  userId: string,
  options: { q?: string; limit?: number; offset?: number } | number = 50,
): Promise<NotificationRecord[]> {
  const opts = typeof options === "number" ? { limit: options } : options;
  const safeLimit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const safeOffset = Math.max(opts.offset ?? 0, 0);
  const search = opts.q?.trim() ? `%${opts.q.trim()}%` : null;

  const result = await getDatabasePool().query<NotificationRow>(
    `SELECT id, change_id, type, title, body, read_at, created_at
     FROM notifications
     WHERE organisation_id = $1
       AND user_id = $2
       AND ($3::text IS NULL OR title ILIKE $3 OR body ILIKE $3)
     ORDER BY created_at DESC
     LIMIT $4 OFFSET $5`,
    [organisationId, userId, search, safeLimit, safeOffset],
  );
  return result.rows.map(mapRow);
}

export async function countNotificationsForUser(
  organisationId: string,
  userId: string,
  q?: string,
): Promise<number> {
  const search = q?.trim() ? `%${q.trim()}%` : null;
  const result = await getDatabasePool().query<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM notifications
     WHERE organisation_id = $1
       AND user_id = $2
       AND ($3::text IS NULL OR title ILIKE $3 OR body ILIKE $3)`,
    [organisationId, userId, search],
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function getUnreadNotificationCount(
  organisationId: string,
  userId: string,
): Promise<number> {
  const result = await getDatabasePool().query<{ unread: string }>(
    `SELECT COUNT(*)::text AS unread
     FROM notifications
     WHERE organisation_id = $1
       AND user_id = $2
       AND read_at IS NULL`,
    [organisationId, userId],
  );
  return Number(result.rows[0]?.unread ?? 0);
}

export async function setNotificationReadState(params: {
  organisationId: string;
  userId: string;
  notificationId: string;
  read: boolean;
}): Promise<NotificationRecord | null> {
  const result = await getDatabasePool().query<NotificationRow>(
    `UPDATE notifications
     SET read_at = CASE WHEN $4::boolean THEN COALESCE(read_at, NOW()) ELSE NULL END
     WHERE organisation_id = $1
       AND user_id = $2
       AND id = $3
     RETURNING id, change_id, type, title, body, read_at, created_at`,
    [params.organisationId, params.userId, params.notificationId, params.read],
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function markAllNotificationsRead(
  organisationId: string,
  userId: string,
): Promise<number> {
  const result = await getDatabasePool().query(
    `UPDATE notifications
     SET read_at = NOW()
     WHERE organisation_id = $1
       AND user_id = $2
       AND read_at IS NULL`,
    [organisationId, userId],
  );
  return result.rowCount ?? 0;
}
