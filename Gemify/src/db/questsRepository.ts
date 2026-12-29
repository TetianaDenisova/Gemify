import { todayKey } from "@/utils/dates";

import { getDatabase } from "./database";
import type {
  Idea,
  Quest,
  QuestMiss,
  QuestPatch,
  QuestWithBreadcrumb,
} from "./types";

type QuestRow = {
  id: number;
  milestone_id: number;
  title: string;
  is_active: number;
  is_done: number;
  created_at: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  is_planned: number;
  completed_at: string | null;
};

type QuestBreadcrumbRow = QuestRow & {
  dream_title: string;
  milestone_title: string;
  progress_percent: number;
};

const SELECT_QUEST = `
  SELECT id, milestone_id, title, is_active, is_done, created_at,
         scheduled_date, scheduled_time, is_planned, completed_at
  FROM quests
`;

// progress_percent uses the getDreamSummaries weighting: every milestone an
// equal slice of the dream, every active quest an equal slice of its milestone.
const SELECT_QUEST_WITH_BREADCRUMB = `
  SELECT q.id, q.milestone_id, q.title, q.is_active, q.is_done, q.created_at,
         q.scheduled_date, q.scheduled_time, q.is_planned, q.completed_at,
         m.title AS milestone_title, d.title AS dream_title,
         100.0 / ((SELECT COUNT(*) FROM milestones m2
                   WHERE m2.dream_id = m.dream_id)
                  * MAX((SELECT COUNT(*) FROM quests q2
                         WHERE q2.milestone_id = q.milestone_id
                           AND q2.is_active = 1),
                        1)) AS progress_percent
  FROM quests q
  JOIN milestones m ON m.id = q.milestone_id
  JOIN dreams d ON d.id = m.dream_id AND d.is_archived = 0
`;

function toQuest(row: QuestRow): Quest {
  return {
    id: row.id,
    milestoneId: row.milestone_id,
    title: row.title,
    isActive: row.is_active === 1,
    isDone: row.is_done === 1,
    createdAt: row.created_at,
    scheduledDate: row.scheduled_date,
    scheduledTime: row.scheduled_time,
    isPlanned: row.is_planned === 1,
    completedAt: row.completed_at,
  };
}

function toQuestWithBreadcrumb(row: QuestBreadcrumbRow): QuestWithBreadcrumb {
  return {
    ...toQuest(row),
    dreamTitle: row.dream_title,
    milestoneTitle: row.milestone_title,
    progressPercent: row.progress_percent,
  };
}

export async function getQuests(milestoneId: number): Promise<Quest[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestRow>(
    `${SELECT_QUEST} WHERE milestone_id = ?
       AND milestone_id IN (SELECT m.id FROM milestones m
                            JOIN dreams d ON d.id = m.dream_id
                            WHERE d.is_archived = 0)
     ORDER BY id`,
    [milestoneId],
  );
  return rows.map(toQuest);
}

/** Every quest under the dream's milestones (progress charts). */
export async function getQuestsByDream(dreamId: number): Promise<Quest[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestRow>(
    `SELECT q.id, q.milestone_id, q.title, q.is_active, q.is_done, q.created_at,
            q.scheduled_date, q.scheduled_time, q.is_planned, q.completed_at
     FROM quests q
     JOIN milestones m ON m.id = q.milestone_id
     JOIN dreams d ON d.id = m.dream_id AND d.is_archived = 0
     WHERE m.dream_id = ?
     ORDER BY q.id`,
    [dreamId],
  );
  return rows.map(toQuest);
}

/** Every quest across active dreams, independent of the selected dream. */
export async function getQuestsForActiveDreams(): Promise<Quest[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestRow>(
    `SELECT q.id, q.milestone_id, q.title, q.is_active, q.is_done, q.created_at,
            q.scheduled_date, q.scheduled_time, q.is_planned, q.completed_at
     FROM quests q
     JOIN milestones m ON m.id = q.milestone_id
     JOIN dreams d ON d.id = m.dream_id
     WHERE d.is_archived = 0 AND d.is_completed = 0
     ORDER BY q.id`,
  );
  return rows.map(toQuest);
}

export async function getQuestById(id: number): Promise<Quest | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<QuestRow>(`${SELECT_QUEST} WHERE id = ?`, [
    id,
  ]);
  return row ? toQuest(row) : null;
}

/** Sprint board: quests scheduled on a day, timed ones first. */
export async function getScheduledQuests(
  date: string,
): Promise<QuestWithBreadcrumb[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestBreadcrumbRow>(
    `${SELECT_QUEST_WITH_BREADCRUMB}
     WHERE q.scheduled_date = ?
     ORDER BY q.scheduled_time IS NULL, q.scheduled_time, q.id`,
    [date],
  );
  return rows.map(toQuestWithBreadcrumb);
}

/** Day-plan picker: every open quest not yet accepted into the plan. */
export async function getSchedulableQuests(): Promise<QuestWithBreadcrumb[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestBreadcrumbRow>(
    `${SELECT_QUEST_WITH_BREADCRUMB}
     WHERE q.is_done = 0 AND q.is_planned = 0 AND q.scheduled_date IS NULL
     ORDER BY d.id, m.sequence_number, q.id`,
  );
  return rows.map(toQuestWithBreadcrumb);
}

/** Sprint backlog: quests added to the weekly plan but not put on a day yet. */
export async function getUnscheduledQuests(): Promise<QuestWithBreadcrumb[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestBreadcrumbRow>(
    `${SELECT_QUEST_WITH_BREADCRUMB}
     WHERE q.scheduled_date IS NULL AND q.is_planned = 1
     ORDER BY d.id, m.sequence_number, q.id`,
  );
  return rows.map(toQuestWithBreadcrumb);
}

/** Week-strip counts: date → number of scheduled quests (missing date = 0). */
export async function getScheduledQuestCounts(
  fromDate: string,
  toDate: string,
): Promise<Map<string, number>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ count: number; date: string }>(
    `SELECT q.scheduled_date AS date, COUNT(*) AS count
     FROM quests q
     JOIN milestones m ON m.id = q.milestone_id
     JOIN dreams d ON d.id = m.dream_id
     WHERE q.scheduled_date BETWEEN ? AND ? AND d.is_archived = 0
     GROUP BY q.scheduled_date`,
    [fromDate, toDate],
  );
  return new Map(rows.map((row) => [row.date, row.count]));
}

export async function createQuest(
  milestoneId: number,
  title: string,
): Promise<Quest> {
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new Error("Quest title is required.");
  }

  const db = await getDatabase();
  const inserted = await db.runAsync(
    "INSERT INTO quests (milestone_id, title) VALUES (?, ?)",
    [milestoneId, cleanTitle],
  );

  const quest = await getQuestById(inserted.lastInsertRowId);
  if (!quest) {
    throw new Error("Failed to read back the created quest.");
  }
  return quest;
}

/** Updates only the fields present in `patch` and returns the stored row. */
export async function updateQuest(
  id: number,
  patch: QuestPatch,
): Promise<Quest | null> {
  const assignments: string[] = [];
  const params: (string | number | null)[] = [];

  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) {
      throw new Error("Quest title is required.");
    }
    assignments.push("title = ?");
    params.push(title);
  }
  if (patch.milestoneId !== undefined) {
    assignments.push("milestone_id = ?");
    params.push(patch.milestoneId);
  }
  if (patch.isActive !== undefined) {
    assignments.push("is_active = ?");
    params.push(patch.isActive ? 1 : 0);
  }
  if (patch.isDone !== undefined) {
    assignments.push("is_done = ?");
    params.push(patch.isDone ? 1 : 0);
  }
  if (patch.scheduledDate !== undefined) {
    assignments.push("scheduled_date = ?");
    params.push(patch.scheduledDate);
  }
  if (patch.scheduledTime !== undefined) {
    assignments.push("scheduled_time = ?");
    params.push(patch.scheduledTime);
  }
  if (patch.isPlanned !== undefined) {
    assignments.push("is_planned = ?");
    params.push(patch.isPlanned ? 1 : 0);
  }

  if (assignments.length > 0) {
    const db = await getDatabase();
    if (patch.scheduledDate !== undefined) {
      await recordMisses(
        db,
        "id = ? AND scheduled_date IS NOT ?",
        [id, patch.scheduledDate],
      );
    }
    await db.runAsync(
      `UPDATE quests SET ${assignments.join(", ")} WHERE id = ?`,
      [...params, id],
    );
  }

  return getQuestById(id);
}

/** Checks a quest on or off; `completed_at` feeds the history charts. */
export async function setQuestDone(
  id: number,
  done: boolean,
): Promise<Quest | null> {
  const db = await getDatabase();
  await db.runAsync(
    done
      ? `UPDATE quests SET is_done = 1,
           completed_at = STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      : "UPDATE quests SET is_done = 0, completed_at = NULL WHERE id = ?",
    [id],
  );
  return getQuestById(id);
}

export async function deleteQuest(id: number): Promise<boolean> {
  const db = await getDatabase();
  const result = await db.runAsync("DELETE FROM quests WHERE id = ?", [id]);
  return result.changes > 0;
}

/** Undone quests still sitting on a day before `beforeDate`. */
export async function getOverdueQuests(
  beforeDate: string,
): Promise<QuestWithBreadcrumb[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QuestBreadcrumbRow>(
    `${SELECT_QUEST_WITH_BREADCRUMB}
     WHERE q.is_done = 0 AND q.scheduled_date IS NOT NULL
       AND q.scheduled_date < ?
     ORDER BY q.scheduled_date, d.id, m.sequence_number, q.id`,
    [beforeDate],
  );
  return rows.map(toQuestWithBreadcrumb);
}

/**
 * Rollover: undone quests still dated before `beforeDate` lose that date
 * *and* their acceptance — they are not "planned for this week, day to be
 * decided", they are quests the user walked past. They go back to their
 * milestone with the ACCEPT pill, where taking one on is a fresh decision
 * with a fresh date. Returns how many quests were released.
 */
export async function rolloverOverdueQuests(
  beforeDate: string,
): Promise<number> {
  const db = await getDatabase();
  const overdue = `is_done = 0 AND scheduled_date IS NOT NULL AND scheduled_date < ?
       AND milestone_id IN (SELECT m.id FROM milestones m
                            JOIN dreams d ON d.id = m.dream_id
                            WHERE d.is_archived = 0)`;
  await recordMisses(db, overdue, [beforeDate]);
  const result = await db.runAsync(
    `UPDATE quests SET scheduled_date = NULL, scheduled_time = NULL, is_planned = 0
     WHERE ${overdue}`,
    [beforeDate],
  );
  return result.changes;
}

/** Moves the given quests onto `date`, keeping them accepted. */
export async function rescheduleQuests(
  ids: readonly number[],
  date: string,
): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDatabase();
  const placeholders = ids.map(() => "?").join(", ");
  await recordMisses(
    db,
    `id IN (${placeholders}) AND scheduled_date IS NOT ?`,
    [...ids, date],
  );
  await db.runAsync(
    `UPDATE quests SET scheduled_date = ?, is_planned = 1
     WHERE id IN (${placeholders})`,
    [date, ...ids],
  );
}

type Db = Awaited<ReturnType<typeof getDatabase>>;

/**
 * Before quests leave their day, keeps a miss for every one still undone on a
 * day that is already over, so Progress keeps counting that day as an activity
 * not completed. `where` picks the quests about to move. Today is not over
 * yet, so moving a quest off today is not a miss.
 */
async function recordMisses(
  db: Db,
  where: string,
  params: (string | number | null)[],
): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO quest_misses (quest_id, date)
     SELECT id, scheduled_date FROM quests
     WHERE is_done = 0 AND scheduled_date IS NOT NULL AND scheduled_date < ?
       AND (${where})`,
    [todayKey(), ...params],
  );
}

/** Days quests were left undone and then moved, within an inclusive range. */
export async function getQuestMisses(
  start: string,
  end: string,
): Promise<QuestMiss[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ quest_id: number; date: string }>(
    `SELECT quest_id, date FROM quest_misses
     WHERE date >= ? AND date <= ?
     ORDER BY date`,
    [start, end],
  );
  return rows.map((row) => ({ questId: row.quest_id, date: row.date }));
}

// ---------------------------------------------------------------------------
// Ideas
// ---------------------------------------------------------------------------

type IdeaRow = {
  id: number;
  milestone_id: number;
  title: string;
  score: number;
};

function toIdea(row: IdeaRow): Idea {
  return {
    id: row.id,
    milestoneId: row.milestone_id,
    title: row.title,
    score: row.score,
  };
}

/** Ideas for a milestone, highest score first (matches the screen order). */
export async function getIdeas(milestoneId: number): Promise<Idea[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<IdeaRow>(
    "SELECT id, milestone_id, title, score FROM ideas WHERE milestone_id = ? ORDER BY score DESC, id",
    [milestoneId],
  );
  return rows.map(toIdea);
}

export async function createIdea(
  milestoneId: number,
  title: string,
  score = 0,
): Promise<Idea> {
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new Error("Idea title is required.");
  }

  const db = await getDatabase();
  const inserted = await db.runAsync(
    "INSERT INTO ideas (milestone_id, title, score) VALUES (?, ?, ?)",
    [milestoneId, cleanTitle, score],
  );
  const row = await db.getFirstAsync<IdeaRow>(
    "SELECT id, milestone_id, title, score FROM ideas WHERE id = ?",
    [inserted.lastInsertRowId],
  );
  if (!row) {
    throw new Error("Failed to read back the created idea.");
  }
  return toIdea(row);
}

export async function deleteIdea(id: number): Promise<boolean> {
  const db = await getDatabase();
  const result = await db.runAsync("DELETE FROM ideas WHERE id = ?", [id]);
  return result.changes > 0;
}

/**
 * "Approve" — the idea becomes a quest under the same milestone and the idea
 * row is removed, in one transaction. Returns the new quest, or null when the
 * idea no longer exists.
 */
export async function approveIdea(ideaId: number): Promise<Quest | null> {
  const db = await getDatabase();
  const idea = await db.getFirstAsync<IdeaRow>(
    "SELECT id, milestone_id, title, score FROM ideas WHERE id = ?",
    [ideaId],
  );
  if (!idea) {
    return null;
  }

  let questId = 0;
  await db.withTransactionAsync(async () => {
    const inserted = await db.runAsync(
      "INSERT INTO quests (milestone_id, title) VALUES (?, ?)",
      [idea.milestone_id, idea.title],
    );
    questId = inserted.lastInsertRowId;
    await db.runAsync("DELETE FROM ideas WHERE id = ?", [ideaId]);
  });

  return getQuestById(questId);
}
