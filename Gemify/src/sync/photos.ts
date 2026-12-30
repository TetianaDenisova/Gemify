import type { SQLiteDatabase } from "expo-sqlite";
import { Platform } from "react-native";

import { blobToDataUri } from "@/utils/memoryPhotos";

import { PHOTO_BUCKET, SYNC_TABLE } from "./config";
import { withSyncApply, type LocalRow } from "./localStore";
import { getSupabase } from "./supabase";
import { SYNC_TABLES, type SyncTableSpec } from "./tables";

/**
 * Photo files travel through Supabase Storage rather than the row store: the
 * row carries only the object key, because the file URI that goes with it is
 * meaningless on any other device.
 *
 * Native keeps photos as files; web keeps them as data URIs in the row, since
 * expo-file-system has no web implementation.
 */

/** Same directory the local photo helpers use, so both write one place. */
const PHOTO_DIR = "memories";

/** Keys per delete request; they travel in the URL of the lookup. */
const DELETE_CHUNK = 50;

const CONTENT_TYPES: Record<string, string> = {
  gif: "image/gif",
  heic: "image/heic",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function extensionOf(uri: string): string {
  const tail = uri.split("?")[0].split("/").pop() ?? "";
  const dot = tail.lastIndexOf(".");
  const extension = dot > 0 ? tail.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,5}$/.test(extension) ? extension : "jpg";
}

/** Object name; only has to be unique inside the signed-in user's folder. */
function uniqueName(extension: string): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;
}

/**
 * Uploads any photo on `row` that is not in the bucket yet and writes the
 * resulting object key back — into the database and into `row` itself, so the
 * key goes out with the same push that triggered the upload.
 *
 * A key alone does not prove the file is there: another device may have
 * replaced the photo and deleted the old file while this one was offline,
 * or the key may belong to a previously used account.
 *
 * Returns false when the photo was changed or deleted while it was uploading:
 * `row` is out of date then and must not be sent. Its newer version is still
 * marked unsent.
 */
export async function uploadRowPhotos(
  db: SQLiteDatabase,
  table: SyncTableSpec,
  row: LocalRow,
  userId: string,
): Promise<boolean> {
  if (!table.photos) return true;

  for (const photo of table.photos) {
    const uri = row[photo.uriColumn];
    if (typeof uri !== "string" || uri.length === 0) continue;
    const existingKey = row[photo.keyColumn];
    if (
      typeof existingKey === "string" &&
      (await isPhotoStored(existingKey, userId))
    ) {
      continue;
    }

    const key = await uploadPhoto(uri, userId);
    if (!key) continue;

    row[photo.keyColumn] = key;
    const saved = await writeSilently(
      db,
      table.name,
      row.uid,
      [photo.keyColumn, key],
      [photo.uriColumn, uri],
    );
    if (!saved) {
      await db.runAsync(
        "INSERT OR IGNORE INTO photo_deletions (key) VALUES (?)",
        [key],
      );
      return false;
    }
  }
  return true;
}

async function isPhotoStored(key: string, userId: string): Promise<boolean> {
  const folder = `${userId}/`;
  if (!key.startsWith(folder)) return false;

  const name = key.slice(folder.length);
  const { data, error } = await getSupabase()
    .storage.from(PHOTO_BUCKET)
    .list(userId, { search: name });
  if (error) throw error;
  return data.some((object) => object.name === name);
}

/**
 * Deletes the files of photos that were removed or replaced (queued by the
 * triggers of migration 27). Runs after the push, so the server already knows
 * the photo is gone; a file it still refers to, because a later edit from
 * another device won, is kept.
 */
export async function removeDeletedPhotos(
  db: SQLiteDatabase,
  userId: string,
): Promise<void> {
  const queued = await db.getAllAsync<{ key: string }>(
    "SELECT key FROM photo_deletions",
  );
  const supabase = getSupabase();

  for (let index = 0; index < queued.length; index += DELETE_CHUNK) {
    const chunk = queued.slice(index, index + DELETE_CHUNK).map((it) => it.key);
    // Files of a previously used account are not this one's to delete.
    const own = chunk.filter((key) => key.startsWith(`${userId}/`));

    if (own.length > 0) {
      const { data, error } = await supabase
        .from(SYNC_TABLE)
        .select("key:data->>photo_remote_key")
        .eq("user_id", userId)
        .eq("deleted", false)
        .in("data->>photo_remote_key", own);
      if (error) throw error;

      const used = new Set(
        (data as unknown as { key: string }[]).map((row) => row.key),
      );
      const unused = own.filter((key) => !used.has(key));
      if (unused.length > 0) {
        const { error: removeError } = await supabase.storage
          .from(PHOTO_BUCKET)
          .remove(unused);
        if (removeError) throw removeError;
      }
    }

    await db.runAsync(
      `DELETE FROM photo_deletions
       WHERE key IN (${chunk.map(() => "?").join(", ")})`,
      chunk,
    );
  }
}

/** The file's bytes and type, or null when there is nothing to read. */
async function readPhoto(
  uri: string,
): Promise<{ body: ArrayBuffer; extension: string } | null> {
  if (Platform.OS === "web") {
    if (!uri.startsWith("data:")) return null;
    const subtype = /^data:image\/([a-z0-9]+)/i.exec(uri)?.[1].toLowerCase();
    const body = await (await fetch(uri)).arrayBuffer();
    return { body, extension: subtype ?? "jpg" };
  }

  const { File } = await import("expo-file-system");
  const file = new File(uri);
  if (!file.exists) return null;
  return { body: await file.arrayBuffer(), extension: extensionOf(uri) };
}

async function uploadPhoto(
  uri: string,
  userId: string,
): Promise<string | null> {
  const photo = await readPhoto(uri);
  if (!photo) return null;

  const { body, extension } = photo;
  const key = `${userId}/${uniqueName(extension)}`;
  const { error } = await getSupabase()
    .storage.from(PHOTO_BUCKET)
    .upload(key, body, {
      contentType: CONTENT_TYPES[extension] ?? "image/jpeg",
      upsert: true,
    });

  if (error) throw error;
  return key;
}

/**
 * Fetches the files behind photo keys this device does not have yet — the
 * other half of a pull. Returns how many files were downloaded.
 *
 * A failed download is swallowed: the row is already correct, and the next
 * sync tries again. Losing the whole sync over one unreachable image would be
 * a worse trade.
 */
export async function downloadMissingPhotos(
  db: SQLiteDatabase,
): Promise<number> {
  let downloaded = 0;
  for (const table of SYNC_TABLES) {
    for (const photo of table.photos ?? []) {
      const rows = await db.getAllAsync<{
        key: string;
        uid: string;
        uri: string | null;
      }>(
        `SELECT uid, ${photo.keyColumn} AS key, ${photo.uriColumn} AS uri
         FROM ${table.name}
         WHERE ${photo.keyColumn} IS NOT NULL`,
      );

      for (const row of rows) {
        try {
          if (await hasLocalFile(row.uri)) continue;
          const uri = await downloadPhoto(row.key);
          if (!uri) continue;
          const saved = await writeSilently(
            db,
            table.name,
            row.uid,
            [photo.uriColumn, uri],
            [photo.keyColumn, row.key],
          );
          if (saved) downloaded += 1;
        } catch {
          // Try again next sync rather than failing the whole run.
        }
      }
    }
  }

  return downloaded;
}

async function hasLocalFile(uri: string | null): Promise<boolean> {
  if (typeof uri !== "string" || uri.length === 0) return false;
  if (Platform.OS === "web") return uri.startsWith("data:");
  const { File } = await import("expo-file-system");
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

async function downloadPhoto(key: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .storage.from(PHOTO_BUCKET)
    .createSignedUrl(key, 600);
  if (error || !data) return null;

  if (Platform.OS === "web") {
    const response = await fetch(data.signedUrl);
    return response.ok ? blobToDataUri(await response.blob()) : null;
  }

  const { Directory, File, Paths } = await import("expo-file-system");
  const directory = new Directory(Paths.document, PHOTO_DIR);
  if (!directory.exists) directory.create();

  const destination = new File(directory, key.split("/").pop() ?? key);
  const file = await File.downloadFileAsync(data.signedUrl, destination, {
    idempotent: true,
  });
  return file.uri;
}

/**
 * Writes one photo column without disturbing the row's sync bookkeeping.
 * Storage keys and downloaded file paths are sync's own plumbing, not user
 * edits: moving the row's clock for them would let a photo download beat a
 * genuine edit made on the other device.
 *
 * Transfers take a while, so the write only happens if the photo is still the
 * one that was transferred (`expected`). Returns whether it was.
 */
async function writeSilently(
  db: SQLiteDatabase,
  tableName: string,
  uid: unknown,
  [column, value]: readonly [string, string],
  [expectedColumn, expected]: readonly [string, string],
): Promise<boolean> {
  if (typeof uid !== "string") return false;
  let changes = 0;
  await withSyncApply(db, async (txn) => {
    const result = await txn.runAsync(
      `UPDATE ${tableName} SET ${column} = ?
       WHERE uid = ? AND ${expectedColumn} IS ?`,
      [value, uid, expected],
    );
    changes = result.changes;
  });
  return changes > 0;
}
