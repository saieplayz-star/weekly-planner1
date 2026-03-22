import { getServerSession } from 'next-auth'
import { authOptions } from '../auth/[...nextauth]/route'
import { getTasksForUser, saveTasksForUser } from '../../../lib/db'

function getISOWeek(date) {
  const d = new Date(date)
  d.setHours(0,0,0,0)
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7)
  const w1 = new Date(d.getFullYear(), 0, 4)
  return d.getFullYear() + '-W' + String(1 + Math.round(((d - w1) / 86400000 - 3 + (w1.getDay() + 6) % 7) / 7)).padStart(2,'0')
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return Response.json({ error: 'Not signed in' }, { status: 401 })

  const week = getISOWeek(new Date())
  const rows = await getTasksForUser(session.user.id, week)

  // Group by day
  const tasks = {}
  for (const row of rows) {
    if (!tasks[row.day]) tasks[row.day] = []
    tasks[row.day].push({
      id: row.id,
      text: row.text,
      done: row.done,
      keep: row.keep_task,
      fromScan: row.from_scan,
      day: row.day,
    })
  }
  return Response.json({ tasks, week })
}

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session) return Response.json({ error: 'Not signed in' }, { status: 401 })

  const { tasks, week } = await request.json()

  // Flatten tasks to array with day included
  const flat = []
  for (const [day, dayTasks] of Object.entries(tasks)) {
    for (const task of dayTasks) {
      flat.push({ ...task, day })
    }
  }

  await saveTasksForUser(session.user.id, week, flat)
  return Response.json({ ok: true })
}
