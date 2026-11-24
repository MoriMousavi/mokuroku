import { randomUUID } from "node:crypto";
import { and, asc, eq, like } from "drizzle-orm";
import { db } from "@/lib/db";
import { publishers, type Publisher } from "@/lib/db/schema";

export async function listPublishersForUser(
  ownerUserID: string,
  query?: string,
): Promise<Publisher[]> {
  const clauses = [
    eq(publishers.OwnerUserID, ownerUserID),
    eq(publishers.IsActive, true),
  ];
  if (query?.trim()) {
    clauses.push(like(publishers.Name, `%${query.trim()}%`));
  }
  return db
    .select()
    .from(publishers)
    .where(and(...clauses))
    .orderBy(asc(publishers.Name));
}

export async function createPublisher(params: {
  ownerUserID: string;
  name: string;
  notes?: string;
}): Promise<Publisher> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const row: Publisher = {
    PublisherID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Name: name,
    Notes: (params.notes ?? "").trim(),
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(publishers).values(row);
  return row;
}

export async function updatePublisher(params: {
  ownerUserID: string;
  publisherID: string;
  name?: string;
  notes?: string;
}): Promise<Publisher> {
  const existing = await db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.PublisherID, params.publisherID),
        eq(publishers.OwnerUserID, params.ownerUserID),
        eq(publishers.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");
  const name =
    params.name !== undefined ? params.name.trim() : existing.Name;
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const next = {
    Name: name,
    Notes:
      params.notes !== undefined ? params.notes.trim() : existing.Notes,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db
    .update(publishers)
    .set(next)
    .where(eq(publishers.PublisherID, params.publisherID));
  return { ...existing, ...next };
}

export async function softDeletePublisher(
  ownerUserID: string,
  publisherID: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(publishers)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(publishers.PublisherID, publisherID),
        eq(publishers.OwnerUserID, ownerUserID),
        eq(publishers.IsActive, true),
      ),
    );
}
