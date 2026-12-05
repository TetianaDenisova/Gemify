import { getDatabase } from "./database";

/** Every step ever taken toward a dream: the input of the map's fog. */
export type DreamActivity = {
  /** Completion timestamps (ISO, UTC) of the dream's done quests. */
  questCompletedAt: string[];
  /** Days (YYYY-MM-DD) the dream's habits were marked done or partly done. */
  habitDays: string[];
};

/** The dream's step history: completed quests and kept habits. */
export async function getDreamActivity(dreamId: number): Promise<DreamActivity> {
  const db = await getDatabase();
  const [questRows, habitRows] = await Promise.all([
    db.getAllAsync<{ completed_at: string }>(
      `SELECT q.completed_at
       FROM quests q
       JOIN milestones m ON m.id = q.milestone_id
       WHERE m.dream_id = ? AND q.is_done = 1 AND q.completed_at IS NOT NULL`,
      [dreamId],
    ),
    db.getAllAsync<{ date: string }>(
      `SELECT hc.date
       FROM habit_completions hc
       JOIN habits h ON h.id = hc.habit_id
       WHERE h.dream_id = ? AND hc.status IN ('done', 'partial')`,
      [dreamId],
    ),
  ]);
  return {
    habitDays: habitRows.map((row) => row.date),
    questCompletedAt: questRows.map((row) => row.completed_at),
  };
}
