import { sql } from '@vercel/postgres'

export async function initDb() {
  await sql`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      day TEXT NOT NULL,
      text TEXT NOT NULL,
      done BOOLEAN DEFAULT FALSE,
      keep_task BOOLEAN DEFAULT FALSE,
      from_scan BOOLEAN DEFAULT FALSE,
      week TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (id, user_id)
    )
  `
}

export async function getTasksForUser(userId, week) {
  await initDb()
  const { rows } = await sql`
    SELECT * FROM tasks WHERE user_id = ${userId} AND week = ${week} ORDER BY created_at ASC
  `
  return rows
}

export async function saveTasksForUser(userId, week, tasks) {
  await initDb()
  // Delete all tasks for this user/week and reinsert
  await sql`DELETE FROM tasks WHERE user_id = ${userId} AND week = ${week}`
  for (const task of tasks) {
    await sql`
      INSERT INTO tasks (id, user_id, day, text, done, keep_task, from_scan, week)
      VALUES (${task.id}, ${userId}, ${task.day}, ${task.text}, ${task.done}, ${task.keep}, ${task.fromScan || false}, ${week})
    `
  }
}

export async function getKeptTasksForUser(userId) {
  await initDb()
  const { rows } = await sql`
    SELECT DISTINCT ON (text, day) * FROM tasks
    WHERE user_id = ${userId} AND keep_task = TRUE
    ORDER BY text, day, created_at DESC
  `
  return rows
}
