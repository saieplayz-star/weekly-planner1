import { getServerSession } from 'next-auth'
import { authOptions } from '../auth/[...nextauth]/route'

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session) return Response.json({ error: 'Not signed in' }, { status: 401 })

  try {
    const { imageB64, imageType } = await request.json()
    if (!imageB64 || !imageType) return Response.json({ error: 'Missing image data' }, { status: 400 })

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) return Response.json({ error: 'API key not configured' }, { status: 500 })

    const today = new Date().toDateString()
    const prompt = `Analyze this school assignment screenshot. Extract every assignment, quiz, test, project, or task visible. For each one find the due day of the week.

Rules:
- If a weekday name is shown, use it directly (e.g. "Monday").
- If only a date like "Mar 24" is shown, calculate the weekday. Today is ${today}.
- Include the class/subject name in the task description if visible (e.g. "Math - Chapter 5 Quiz").
- If the due day is completely unclear, use "Unknown".

Return ONLY a JSON array, no markdown, no explanation:
[{"task":"Math - Chapter 5 Quiz","day":"Wednesday"}]

If no assignments found, return: []`

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: imageType, data: imageB64 } },
          { type: 'text', text: prompt }
        ]}]
      })
    })

    const data = await resp.json()
    if (data.error) return Response.json({ error: data.error.message }, { status: 400 })

    const raw = (data.content || []).find(b => b.type === 'text')?.text || '[]'
    const assignments = JSON.parse(raw.replace(/```json|```/g, '').trim())
    return Response.json({ assignments })
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 })
  }
}
