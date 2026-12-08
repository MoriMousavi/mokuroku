import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  catalogChangeRequests,
  type CatalogEntityKind,
  type PersonKind,
} from "@/lib/db/schema";
import { isAdminUser } from "@/lib/admin";
import { normalizeNameKey } from "@/lib/name-key";
import { updatePerson, ensurePersonByNameDetailed } from "@/lib/people";
import {
  updatePublisher,
  ensurePublisherByNameDetailed,
} from "@/lib/publishers";

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asNumberOrNull(value: unknown): number | null | undefined {
  if (value === null) return null;
  return typeof value === "number" ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function asStringArray(value: unknown): string[] | undefined {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined;
}

function payloadName(payload: Record<string, unknown>): string {
  return String(payload.name ?? payload.nameFa ?? "").trim();
}

export async function submitCatalogChange(params: {
  actorUserID: string;
  entityKind: CatalogEntityKind;
  entityID?: string | null;
  action: "create" | "update";
  payload: Record<string, unknown>;
}): Promise<{ queued: true; ChangeRequestID: string } | { queued: false }> {
  if (await isAdminUser(params.actorUserID)) {
    return { queued: false };
  }
  const now = new Date().toISOString();
  const id = randomUUID();
  await db.insert(catalogChangeRequests).values({
    ChangeRequestID: id,
    EntityKind: params.entityKind,
    EntityID: params.entityID ?? null,
    Action: params.action,
    PayloadJson: JSON.stringify(params.payload),
    Status: "pending",
    SubmittedByUserID: params.actorUserID,
    ReviewedByUserID: null,
    ReviewNote: "",
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
  return { queued: true, ChangeRequestID: id };
}

/** Reuse a pending create for the same kind+normalized name, or queue a new one. */
export async function queueInlineCatalogCreate(params: {
  actorUserID: string;
  entityKind: "person" | "publisher";
  name: string;
  personKind?: PersonKind;
  source?: string;
}): Promise<{ queued: true; ChangeRequestID: string } | { queued: false }> {
  const name = params.name.trim().replace(/\s+/g, " ");
  if (!name) return { queued: false };
  if (await isAdminUser(params.actorUserID)) {
    return { queued: false };
  }

  const key = normalizeNameKey(name);
  const pending = await listPendingCatalogChanges();
  for (const row of pending) {
    if (row.EntityKind !== params.entityKind || row.Action !== "create") continue;
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.PayloadJson || "{}") as Record<string, unknown>;
    } catch {
      payload = {};
    }
    if (normalizeNameKey(payloadName(payload)) !== key) continue;
    return { queued: true, ChangeRequestID: row.ChangeRequestID };
  }

  const payload: Record<string, unknown> = {
    name,
    source: params.source ?? "book_form",
  };
  if (params.entityKind === "person") {
    payload.personKind = params.personKind ?? "author";
    payload.roles = [params.personKind ?? "author"];
    payload.nameFa = name;
  }

  return submitCatalogChange({
    actorUserID: params.actorUserID,
    entityKind: params.entityKind,
    action: "create",
    payload,
  });
}

export async function listPendingCatalogChanges() {
  return db
    .select()
    .from(catalogChangeRequests)
    .where(eq(catalogChangeRequests.Status, "pending"))
    .orderBy(asc(catalogChangeRequests.CreatedDateTime));
}

export async function updateCatalogChangePayload(params: {
  adminUserID: string;
  changeRequestID: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  if (!(await isAdminUser(params.adminUserID))) {
    throw new Error("forbidden");
  }
  const row = await db
    .select()
    .from(catalogChangeRequests)
    .where(eq(catalogChangeRequests.ChangeRequestID, params.changeRequestID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row || row.Status !== "pending") throw new Error("not_found");

  const now = new Date().toISOString();
  await db
    .update(catalogChangeRequests)
    .set({
      PayloadJson: JSON.stringify(params.payload),
      ModifiedBy: params.adminUserID,
      ModifiedDateTime: now,
    })
    .where(eq(catalogChangeRequests.ChangeRequestID, params.changeRequestID));
}

async function applyPersonPayload(
  adminUserID: string,
  entityID: string | null,
  action: string,
  payload: Record<string, unknown>,
) {
  const name = payloadName(payload);
  if (action === "create" || !entityID) {
    if (!name) throw new Error("invalid_payload");
    const { person } = await ensurePersonByNameDetailed({
      actorUserID: adminUserID,
      name,
      personKind:
        (asString(payload.personKind) as PersonKind | undefined) ??
        (asStringArray(payload.roles)?.[0] as PersonKind | undefined) ??
        "author",
      core: {
        nameFa: asString(payload.nameFa) ?? name,
        nameEn: asString(payload.nameEn),
        nameOriginal: asString(payload.nameOriginal),
        personKind: asString(payload.personKind) as PersonKind | undefined,
        roles: asStringArray(payload.roles),
        nationality: asString(payload.nationality),
        birthYearGregorian: asNumberOrNull(payload.birthYearGregorian),
        birthYearJalali: asNumberOrNull(payload.birthYearJalali),
        birthYearHijri: asNumberOrNull(payload.birthYearHijri),
        birthIsBeforeChrist: asBoolean(payload.birthIsBeforeChrist),
        birthPlace: asString(payload.birthPlace),
        deathDate: asString(payload.deathDate),
        deathYearHijri: asNumberOrNull(payload.deathYearHijri),
        deathIsBeforeChrist: asBoolean(payload.deathIsBeforeChrist),
        deathPlace: asString(payload.deathPlace),
        residenceCountry: asString(payload.residenceCountry),
        residenceCity: asString(payload.residenceCity),
        awards: asStringArray(payload.awards),
        titles: asStringArray(payload.titles),
        works: Array.isArray(payload.works) ? payload.works : undefined,
        relatedLinksJson: asString(payload.relatedLinksJson),
        mythicTier: asString(payload.mythicTier),
        photoPath: asString(payload.photoPath) ?? null,
      },
    });
    await updatePerson({
      ownerUserID: adminUserID,
      personID: person.PersonID,
      adminForce: true,
      name,
      nameFa: asString(payload.nameFa) ?? name,
      nameEn: asString(payload.nameEn),
      nameOriginal: asString(payload.nameOriginal),
      personKind: asString(payload.personKind) as PersonKind | undefined,
      roles: asStringArray(payload.roles),
      nationality: asString(payload.nationality),
      birthYearGregorian: asNumberOrNull(payload.birthYearGregorian),
      birthYearJalali: asNumberOrNull(payload.birthYearJalali),
      birthYearHijri: asNumberOrNull(payload.birthYearHijri),
      birthIsBeforeChrist: asBoolean(payload.birthIsBeforeChrist),
      birthPlace: asString(payload.birthPlace),
      deathDate: asString(payload.deathDate),
      deathYearHijri: asNumberOrNull(payload.deathYearHijri),
      deathIsBeforeChrist: asBoolean(payload.deathIsBeforeChrist),
      deathPlace: asString(payload.deathPlace),
      residenceCountry: asString(payload.residenceCountry),
      residenceCity: asString(payload.residenceCity),
      awards: asStringArray(payload.awards),
      titles: asStringArray(payload.titles),
      works: Array.isArray(payload.works) ? payload.works : undefined,
      relatedLinksJson: asString(payload.relatedLinksJson),
      mythicTier: asString(payload.mythicTier),
      photoPath:
        payload.photoPath === null
          ? null
          : asString(payload.photoPath),
    });
    return;
  }

  await updatePerson({
    ownerUserID: adminUserID,
    personID: entityID,
    adminForce: true,
    name: asString(payload.name),
    nameFa: asString(payload.nameFa),
    nameEn: asString(payload.nameEn),
    roles: asStringArray(payload.roles),
    nationality: asString(payload.nationality),
    birthYearGregorian: asNumberOrNull(payload.birthYearGregorian),
    birthYearJalali: asNumberOrNull(payload.birthYearJalali),
    birthYearHijri: asNumberOrNull(payload.birthYearHijri),
    birthIsBeforeChrist: asBoolean(payload.birthIsBeforeChrist),
    birthPlace: asString(payload.birthPlace),
    deathDate: asString(payload.deathDate),
    deathYearHijri: asNumberOrNull(payload.deathYearHijri),
    deathIsBeforeChrist: asBoolean(payload.deathIsBeforeChrist),
    deathPlace: asString(payload.deathPlace),
    residenceCountry: asString(payload.residenceCountry),
    residenceCity: asString(payload.residenceCity),
    awards: asStringArray(payload.awards),
    titles: asStringArray(payload.titles),
    works: Array.isArray(payload.works) ? payload.works : undefined,
    relatedLinksJson: asString(payload.relatedLinksJson),
    mythicTier: asString(payload.mythicTier),
    photoPath:
      payload.photoPath === null ? null : asString(payload.photoPath),
  });
}

async function applyPublisherPayload(
  adminUserID: string,
  entityID: string | null,
  action: string,
  payload: Record<string, unknown>,
) {
  const name = payloadName(payload);
  if (action === "create" || !entityID) {
    if (!name) throw new Error("invalid_payload");
    const created = await ensurePublisherByNameDetailed({
      actorUserID: adminUserID,
      name,
      nameEn: asString(payload.nameEn),
    });
    await updatePublisher({
      ownerUserID: adminUserID,
      publisherID: created.publisher.PublisherID,
      adminForce: true,
      name,
      nameEn: asString(payload.nameEn),
      works: Array.isArray(payload.works) ? payload.works : undefined,
      notes: asString(payload.notes),
      photoPath:
        payload.photoPath === null ? null : asString(payload.photoPath),
      userRating: asNumberOrNull(payload.userRating),
    });
    return;
  }

  await updatePublisher({
    ownerUserID: adminUserID,
    publisherID: entityID,
    adminForce: true,
    name: name || undefined,
    nameEn: asString(payload.nameEn),
    works: Array.isArray(payload.works) ? payload.works : undefined,
    notes: asString(payload.notes),
    photoPath:
      payload.photoPath === null ? null : asString(payload.photoPath),
    userRating: asNumberOrNull(payload.userRating),
  });
}

export async function reviewCatalogChange(params: {
  adminUserID: string;
  changeRequestID: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  if (!(await isAdminUser(params.adminUserID))) {
    throw new Error("forbidden");
  }
  const row = await db
    .select()
    .from(catalogChangeRequests)
    .where(eq(catalogChangeRequests.ChangeRequestID, params.changeRequestID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row || row.Status !== "pending") throw new Error("not_found");

  const now = new Date().toISOString();
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(row.PayloadJson || "{}") as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (params.payload) {
    payload = { ...payload, ...params.payload };
  }

  if (params.decision === "approved") {
    if (row.EntityKind === "person") {
      await applyPersonPayload(
        params.adminUserID,
        row.EntityID,
        row.Action,
        payload,
      );
    } else if (row.EntityKind === "publisher") {
      await applyPublisherPayload(
        params.adminUserID,
        row.EntityID,
        row.Action,
        payload,
      );
    }
  }

  await db
    .update(catalogChangeRequests)
    .set({
      Status: params.decision,
      PayloadJson: JSON.stringify(payload),
      ReviewedByUserID: params.adminUserID,
      ReviewNote: (params.reviewNote ?? "").trim(),
      ModifiedBy: params.adminUserID,
      ModifiedDateTime: now,
    })
    .where(eq(catalogChangeRequests.ChangeRequestID, params.changeRequestID));
}

export async function listRecentCatalogChanges(limit = 50) {
  return db
    .select()
    .from(catalogChangeRequests)
    .orderBy(desc(catalogChangeRequests.CreatedDateTime))
    .limit(limit);
}

/** Used by tests / diagnostics — pending create count for a name. */
export async function hasPendingCreateForName(
  entityKind: "person" | "publisher",
  name: string,
): Promise<boolean> {
  const key = normalizeNameKey(name);
  if (!key) return false;
  const rows = await db
    .select()
    .from(catalogChangeRequests)
    .where(
      and(
        eq(catalogChangeRequests.Status, "pending"),
        eq(catalogChangeRequests.EntityKind, entityKind),
        eq(catalogChangeRequests.Action, "create"),
      ),
    );
  return rows.some((row) => {
    try {
      const payload = JSON.parse(row.PayloadJson || "{}") as Record<
        string,
        unknown
      >;
      return normalizeNameKey(payloadName(payload)) === key;
    } catch {
      return false;
    }
  });
}
