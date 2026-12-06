import { randomUUID } from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  catalogChangeRequests,
  type CatalogEntityKind,
} from "@/lib/db/schema";
import { isAdminUser } from "@/lib/admin";
import { updatePerson, ensurePersonByNameDetailed } from "@/lib/people";
import {
  updatePublisher,
  ensurePublisherByNameDetailed,
} from "@/lib/publishers";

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

export async function listPendingCatalogChanges() {
  return db
    .select()
    .from(catalogChangeRequests)
    .where(eq(catalogChangeRequests.Status, "pending"))
    .orderBy(asc(catalogChangeRequests.CreatedDateTime));
}

export async function reviewCatalogChange(params: {
  adminUserID: string;
  changeRequestID: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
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
  if (params.decision === "approved") {
    const payload = JSON.parse(row.PayloadJson || "{}") as Record<
      string,
      unknown
    >;
    if (row.EntityKind === "person") {
      if (row.Action === "create" || !row.EntityID) {
        const name = String(payload.name ?? payload.nameFa ?? "").trim();
        if (!name) throw new Error("invalid_payload");
        await ensurePersonByNameDetailed({
          actorUserID: params.adminUserID,
          name,
          core: payload as never,
        });
      } else {
        await updatePerson({
          ownerUserID: params.adminUserID,
          personID: row.EntityID,
          adminForce: true,
          name: typeof payload.name === "string" ? payload.name : undefined,
          nameFa: typeof payload.nameFa === "string" ? payload.nameFa : undefined,
          nameEn: typeof payload.nameEn === "string" ? payload.nameEn : undefined,
          roles: Array.isArray(payload.roles) ? (payload.roles as string[]) : undefined,
          nationality:
            typeof payload.nationality === "string"
              ? payload.nationality
              : undefined,
          birthYearGregorian:
            typeof payload.birthYearGregorian === "number" ||
            payload.birthYearGregorian === null
              ? (payload.birthYearGregorian as number | null)
              : undefined,
          birthYearJalali:
            typeof payload.birthYearJalali === "number" ||
            payload.birthYearJalali === null
              ? (payload.birthYearJalali as number | null)
              : undefined,
          birthYearHijri:
            typeof payload.birthYearHijri === "number" ||
            payload.birthYearHijri === null
              ? (payload.birthYearHijri as number | null)
              : undefined,
          birthIsBeforeChrist:
            typeof payload.birthIsBeforeChrist === "boolean"
              ? payload.birthIsBeforeChrist
              : undefined,
          deathYearHijri:
            typeof payload.deathYearHijri === "number" ||
            payload.deathYearHijri === null
              ? (payload.deathYearHijri as number | null)
              : undefined,
          deathIsBeforeChrist:
            typeof payload.deathIsBeforeChrist === "boolean"
              ? payload.deathIsBeforeChrist
              : undefined,
          birthPlace:
            typeof payload.birthPlace === "string"
              ? payload.birthPlace
              : undefined,
          deathDate:
            typeof payload.deathDate === "string" ? payload.deathDate : undefined,
          deathPlace:
            typeof payload.deathPlace === "string"
              ? payload.deathPlace
              : undefined,
          residenceCountry:
            typeof payload.residenceCountry === "string"
              ? payload.residenceCountry
              : undefined,
          residenceCity:
            typeof payload.residenceCity === "string"
              ? payload.residenceCity
              : undefined,
          awards: Array.isArray(payload.awards)
            ? (payload.awards as string[])
            : undefined,
          titles: Array.isArray(payload.titles)
            ? (payload.titles as string[])
            : undefined,
          works: Array.isArray(payload.works) ? payload.works : undefined,
          relatedLinksJson:
            typeof payload.relatedLinksJson === "string"
              ? payload.relatedLinksJson
              : undefined,
          mythicTier:
            typeof payload.mythicTier === "string"
              ? payload.mythicTier
              : undefined,
        });
      }
    } else if (row.EntityKind === "publisher") {
      const name = String(payload.name ?? "").trim();
      if (row.Action === "create" || !row.EntityID) {
        if (!name) throw new Error("invalid_payload");
        const created = await ensurePublisherByNameDetailed({
          actorUserID: params.adminUserID,
          name,
        });
        if (Array.isArray(payload.works)) {
          await updatePublisher({
            ownerUserID: params.adminUserID,
            publisherID: created.publisher.PublisherID,
            adminForce: true,
            works: payload.works,
          });
        }
      } else {
        await updatePublisher({
          ownerUserID: params.adminUserID,
          publisherID: row.EntityID,
          adminForce: true,
          name: name || undefined,
          works: Array.isArray(payload.works) ? payload.works : undefined,
          notes:
            typeof payload.notes === "string" ? payload.notes : undefined,
          userRating:
            typeof payload.userRating === "number" || payload.userRating === null
              ? (payload.userRating as number | null)
              : undefined,
        });
      }
    }
  }

  await db
    .update(catalogChangeRequests)
    .set({
      Status: params.decision,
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
