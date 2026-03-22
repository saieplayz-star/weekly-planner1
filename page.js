'use client'
import { useState, useRef, useCallback, useEffect } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']

function getISOWeek(date) {
  const d = new Date(date)
  d.setHours(0,0,0,0)
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7)
  const w1 = new Date(d.getFullYear(), 0, 4)
  return d.getFullYear() + '-W' + String(1 + Math.round(((d - w1) / 86400000 - 3 + (w1.getDay() + 6) % 7) / 7)).padStart(2,'0')
}

function getTodayName() {
  const map = {1:'Monday',2:'Tuesday',3:'Wednesday',4:'Thursday',5:'Friday',6:'Saturday',0:'Sunday'}
  return map[new Date().getDay()]
}

const currentWeek = getISOWeek(new Date())
const today = getTodayName()

export default function Home() {
  const { data: session, status } = useSession()
  const [tasks, setTasks] = useState({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedDays, setSelectedDays] = useState(new Set())
  const [globalInput, setGlobalInput] = useState('')
  const [imageB64, setImageB64] = useState(null)
  const [imageType, setImageType] = useState('image/png')
  const [previewUrl, setPreviewUrl] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [scanMsg, setScanMsg] = useState('')
  const [scanMsgType, setScanMsgType] = useState('idle')
  const [parsed, setParsed] = useState([])
  const [parsedChecked, setParsedChecked] = useState([])
  const [parsedDays, setParsedDays] = useState([])
  const fileRef = useRef()
  const saveTimer = useRef(null)

  // Load tasks from DB when signed in
  useEffect(() => {
    if (session) {
      setLoading(true)
      fetch('/api/tasks')
        .then(r => r.json())
        .then(data => { if (data.tasks) setTasks(data.tasks) })
        .finally(() => setLoading(false))
    }
  }, [session])

  // Auto-save to DB with debounce
  const persistTasks = useCallback((newTasks) => {
    if (!session) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      setSaving(true)
      await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: newTasks, week: currentWeek })
      })
      setSaving(false)
    }, 800)
  }, [session])

  const update = useCallback((fn) => {
    setTasks(prev => {
      const next = fn(prev)
      persistTasks(next)
      return next
    })
  }, [persistTasks])

  const toggleDay = (day) => setSelectedDays(prev => {
    const s = new Set(prev); s.has(day) ? s.delete(day) : s.add(day); return s
  })

  const selectPreset = (p) => {
    if (p === 'weekdays') setSelectedDays(new Set(['Monday','Tuesday','Wednesday','Thursday','Friday']))
    else if (p === 'weekend') setSelectedDays(new Set(['Saturday','Sunday']))
    else if (p === 'all') setSelectedDays(new Set(DAYS))
    else setSelectedDays(new Set())
  }

  const addMultiDayTask = () => {
    const text = globalInput.trim()
    if (!text) return
    if (selectedDays.size === 0) { alert('Pick at least one day first.'); return }
    update(prev => {
      const next = { ...prev }
      selectedDays.forEach(day => {
        next[day] = [...(prev[day] || []), { text, done: false, keep: false, id: Date.now() + '-' + Math.random() }]
      })
      return next
    })
    setGlobalInput('')
  }

  const handleFile = (file) => {
    if (!file?.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = (e) => {
      setPreviewUrl(e.target.result)
      setImageB64(e.target.result.split(',')[1])
      setImageType(file.type)
      setScanMsg('Image loaded! Click the button below to scan.')
      setScanMsgType('ready')
      setParsed([])
    }
    reader.readAsDataURL(file)
  }

  const scanImage = async () => {
    if (!imageB64) return
    setScanning(true)
    setScanMsg('Scanning your screenshot with AI...')
    setScanMsgType('loading')
    setParsed([])
    try {
      const resp = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageB64, imageType })
      })
      const data = await resp.json()
      if (data.error) throw new Error(data.error)
      const items = data.assignments
      if (!Array.isArray(items) || items.length === 0) {
        setScanMsg('No assignments found. Try a clearer screenshot.'); setScanMsgType('warn')
      } else {
        setParsed(items)
        setParsedChecked(items.map(() => true))
        setParsedDays(items.map(a => DAYS.includes(a.day) ? a.day : ''))
        setScanMsg(`Found ${items.length} assignment(s)! Check the ones you want below.`)
        setScanMsgType('success')
      }
    } catch (e) {
      setScanMsg('Error: ' + e.message); setScanMsgType('error')
    }
    setScanning(false)
  }

  const addParsedTasks = () => {
    let count = 0
    update(prev => {
      const next = { ...prev }
      parsed.forEach((a, i) => {
        if (!parsedChecked[i] || !parsedDays[i]) return
        next[parsedDays[i]] = [...(prev[parsedDays[i]] || []), { text: a.task, done: false, keep: false, fromScan: true, id: Date.now() + '-' + Math.random() }]
        count++
      })
      return next
    })
    setParsed([])
    setScanMsg(`✓ Added ${count} task(s) to your planner!`); setScanMsgType('success')
  }

  const msgColor = {
    idle: '#888', ready: '#2b4d8a', loading: '#888',
    success: '#2b6b4a', warn: '#a06000', error: '#c94a2b'
  }[scanMsgType] || '#888'

  // ── Sign in screen ──────────────────────────────────────────
  if (status === 'loading') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f0e8', fontFamily: "'DM Mono', monospace", color: '#8a7e6e' }}>
        Loading...
      </div>
    )
  }

  if (!session) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f0e8', backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 27px, #c8b99a 27px, #c8b99a 28px)' }}>
        <div style={{ background: 'rgba(245,240,232,0.97)', border: '1.5px solid #c8b99a', borderRadius: 12, boxShadow: '6px 6px 0 #c8b99a', padding: '3rem 2.5rem', maxWidth: 380, width: '90%', textAlign: 'center' }}>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 900, color: '#1a1108', lineHeight: 1.1, marginBottom: 8 }}>
            Weekly<br /><span style={{ color: '#c94a2b' }}>Planner</span>
          </div>
          <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, color: '#8a7e6e', marginBottom: 32, lineHeight: 1.7 }}>
            Your AI-powered assignment tracker.<br />Sign in to sync across all your devices.
          </div>
          <button
            onClick={() => signIn('google')}
            style={{ width: '100%', padding: '13px 24px', borderRadius: 8, border: '1.5px solid #c8b99a', background: '#1a1108', color: '#f5f0e8', fontFamily: "'DM Mono', monospace", fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Continue with Google
          </button>
        </div>
      </div>
    )
  }

  // ── Main app ────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', background: '#f5f0e8', backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 27px, #c8b99a 27px, #c8b99a 28px)', backgroundAttachment: 'fixed' }}>

      {/* Header */}
      <div style={{ background: '#1a1108', color: '#f5f0e8', padding: '1.25rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, boxShadow: '0 4px 24px rgba(26,17,8,0.2)', position: 'sticky', top: 0, zIndex: 100 }}>
        <div>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1 }}>
            Weekly <span style={{ color: '#c94a2b' }}>Planner</span>
          </div>
          <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, opacity: 0.45, marginTop: 3 }}>
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {saving && <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, opacity: 0.4 }}>saving...</span>}
          <img src={session.user.image} alt="" style={{ width: 30, height: 30, borderRadius: '50%', border: '2px solid #c8b99a' }} />
          <div>
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, opacity: 0.8 }}>{session.user.name}</div>
            <button onClick={() => signOut()} style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, opacity: 0.4, background: 'none', border: 'none', color: '#f5f0e8', cursor: 'pointer', padding: 0 }}>sign out</button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1.5rem 4rem' }}>

        {loading && (
          <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, color: '#8a7e6e', textAlign: 'center', padding: '1rem', marginBottom: '1rem' }}>Loading your tasks...</div>
        )}

        {/* Screenshot Scanner */}
        <Card title="📷 Scan Assignment Screenshot" badge="AI">
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]) }}
            onClick={() => fileRef.current?.click()}
            style={{ border: `2px dashed ${previewUrl ? '#2b6b4a' : '#c8b99a'}`, borderRadius: 8, padding: previewUrl ? 8 : '2rem 1rem', textAlign: 'center', cursor: 'pointer', background: 'rgba(245,240,232,0.5)' }}
          >
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
            {previewUrl
              ? <img src={previewUrl} alt="preview" style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 4, display: 'block', margin: '0 auto' }} />
              : <>
                  <div style={{ fontSize: 40, marginBottom: 8 }}>📷</div>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 14, fontWeight: 500, color: '#1a1108', marginBottom: 6 }}>Click here to upload a screenshot</div>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#8a7e6e' }}>Or drag and drop · PNG, JPG, WEBP</div>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, color: '#c8b99a', marginTop: 4 }}>Canvas, Google Classroom, syllabus, etc.</div>
                </>
            }
          </div>

          {previewUrl && (
            <button onClick={() => { setPreviewUrl(null); setImageB64(null); setParsed([]); setScanMsg(''); if(fileRef.current) fileRef.current.value = '' }}
              style={{ fontSize: 12, color: '#8a7e6e', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: "'DM Mono', monospace" }}>
              ✕ Remove image
            </button>
          )}

          <button onClick={scanImage} disabled={!imageB64 || scanning}
            style={{ width: '100%', padding: '14px 24px', borderRadius: 6, border: 'none', fontFamily: "'DM Mono', monospace", fontSize: 15, fontWeight: 500, cursor: imageB64 && !scanning ? 'pointer' : 'not-allowed', background: imageB64 && !scanning ? '#2b6b4a' : '#c8b99a', color: imageB64 && !scanning ? 'white' : '#8a7e6e', transition: 'background 0.2s', letterSpacing: '0.06em' }}>
            {scanning ? '⏳  Scanning...' : '🔍  Scan for Assignments'}
          </button>

          {scanMsg && (
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, color: msgColor, lineHeight: 1.6, padding: '8px 10px', background: 'rgba(245,240,232,0.8)', borderRadius: 6, border: `1px solid ${msgColor}33` }}>
              {scanMsg}
            </div>
          )}

          {parsed.length > 0 && (
            <div style={{ border: '1.5px solid #2b4d8a', borderRadius: 8, background: '#d0daf5', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, fontWeight: 500, color: '#2b4d8a' }}>
                Check which assignments to add, confirm the day:
              </div>
              {parsed.map((a, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'white', border: '1px solid rgba(43,77,138,0.2)', borderRadius: 6, padding: '10px 12px', flexWrap: 'wrap' }}>
                  <input type="checkbox" checked={parsedChecked[i]} onChange={e => setParsedChecked(p => p.map((v,j) => j===i ? e.target.checked : v))} style={{ cursor: 'pointer', width: 18, height: 18, flexShrink: 0, accentColor: '#2b4d8a' }} />
                  <span style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: 13, color: '#1a1108', minWidth: 120 }}>{a.task}</span>
                  <select value={parsedDays[i]} onChange={e => setParsedDays(p => p.map((v,j) => j===i ? e.target.value : v))}
                    style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, padding: '5px 8px', borderRadius: 5, border: '1px solid rgba(43,77,138,0.3)', background: 'white', color: '#1a1108', cursor: 'pointer' }}>
                    <option value="">-- Pick day --</option>
                    {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
              ))}
              <button onClick={addParsedTasks}
                style={{ width: '100%', padding: '14px', borderRadius: 6, border: 'none', background: '#1a6b3a', color: 'white', fontFamily: "'DM Mono', monospace", fontSize: 15, fontWeight: 500, cursor: 'pointer', letterSpacing: '0.06em' }}>
                ✅  Add These Tasks to My Planner
              </button>
            </div>
          )}
        </Card>

        {/* Multi-day add */}
        <Card title="✏️ Add Task to Multiple Days">
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={globalInput} onChange={e => setGlobalInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMultiDayTask()} placeholder="Type a task…"
              style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: 14, padding: '8px 12px', borderRadius: 6, border: '1.5px solid #c8b99a', background: 'rgba(245,240,232,0.8)', color: '#1a1108', outline: 'none' }} />
            <button onClick={addMultiDayTask} style={{ padding: '8px 18px', borderRadius: 6, border: 'none', background: '#1a1108', color: '#f5f0e8', fontFamily: "'DM Mono', monospace", fontSize: 13, cursor: 'pointer', flexShrink: 0 }}>Add</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#8a7e6e' }}>Days:</span>
            {DAYS.map(day => (
              <button key={day} onClick={() => toggleDay(day)} style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, padding: '4px 12px', borderRadius: 20, cursor: 'pointer', border: `1.5px solid ${selectedDays.has(day) ? '#1a1108' : '#c8b99a'}`, background: selectedDays.has(day) ? '#1a1108' : 'transparent', color: selectedDays.has(day) ? '#f5f0e8' : '#8a7e6e', transition: 'all 0.1s' }}>
                {day.slice(0,3)}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['weekdays','weekend','all','none'].map(p => (
              <button key={p} onClick={() => selectPreset(p)} style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, padding: '2px 10px', borderRadius: 20, cursor: 'pointer', border: '1px dashed #c8b99a', background: 'transparent', color: '#c8b99a' }}>{p}</button>
            ))}
          </div>
        </Card>

        {/* Day cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1.5rem' }}>
          {DAYS.map(day => {
            const dayTasks = tasks[day] || []
            const done = dayTasks.filter(t => t.done).length
            const isToday = day === today
            return (
              <div key={day} style={{ background: 'rgba(245,240,232,0.95)', border: `1.5px solid ${isToday ? '#1a1108' : '#c8b99a'}`, borderRadius: 8, overflow: 'hidden', boxShadow: isToday ? '4px 4px 0 #1a1108' : '3px 3px 0 #c8b99a' }}>
                <div style={{ background: isToday ? '#1a1108' : '#ede8d8', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #c8b99a' }}>
                  <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, fontWeight: 700, color: isToday ? '#c94a2b' : '#1a1108' }}>{day}</span>
                  <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, color: isToday ? 'rgba(245,240,232,0.5)' : '#c8b99a' }}>
                    {dayTasks.length === 0 ? 'empty' : `${done}/${dayTasks.length}`}
                  </span>
                </div>
                <div style={{ minHeight: 40 }}>
                  {dayTasks.length === 0
                    ? <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#c8b99a', textAlign: 'center', padding: '14px 8px', fontStyle: 'italic' }}>Nothing yet</div>
                    : dayTasks.map(task => (
                      <div key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px 8px 14px', borderBottom: '1px solid rgba(200,185,154,0.3)', background: task.keep ? 'rgba(201,232,216,0.3)' : 'transparent', position: 'relative' }}>
                        {task.keep && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: '#2b6b4a' }} />}
                        <input type="checkbox" checked={!!task.done} onChange={() => update(p => ({ ...p, [day]: p[day].map(t => t.id === task.id ? { ...t, done: !t.done } : t) }))} style={{ cursor: 'pointer', flexShrink: 0, accentColor: '#1a1108' }} />
                        <span style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#1a1108', textDecoration: task.done ? 'line-through' : 'none', opacity: task.done ? 0.4 : 1, wordBreak: 'break-word', lineHeight: 1.4 }}>{task.text}</span>
                        {task.fromScan && <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, background: '#d0daf5', color: '#2b4d8a', border: '1px solid #2b4d8a', borderRadius: 3, padding: '1px 4px', flexShrink: 0 }}>AI</span>}
                        <button onClick={() => update(p => ({ ...p, [day]: p[day].map(t => t.id === task.id ? { ...t, keep: !t.keep } : t) }))}
                          style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, padding: '2px 5px', borderRadius: 3, cursor: 'pointer', border: '1px solid #2b6b4a', background: task.keep ? '#c9e8d8' : 'transparent', color: '#2b6b4a', flexShrink: 0, fontWeight: 500 }}>
                          KEEP
                        </button>
                        <button onClick={() => update(p => ({ ...p, [day]: p[day].filter(t => t.id !== task.id) }))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#c8b99a', fontSize: 16, lineHeight: 1, padding: '0 2px', flexShrink: 0 }}>×</button>
                      </div>
                    ))
                  }
                </div>
              </div>
            )
          })}
        </div>

        <div style={{ marginTop: '2rem', padding: '0.75rem 1rem', border: '1.5px dashed #c8b99a', borderRadius: 8, fontFamily: "'DM Mono', monospace", fontSize: 11, color: '#8a7e6e', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <span><strong style={{ color: '#1a1108' }}>KEEP</strong> — survives Sunday reset</span>
          <span><strong style={{ color: '#1a1108' }}>AI</strong> — added from screenshot</span>
          <span><strong style={{ color: '#1a1108' }}>×</strong> — delete task</span>
          <span><strong style={{ color: '#1a1108' }}>Red name</strong> — today</span>
        </div>
      </div>
    </div>
  )
}

function Card({ title, badge, children }) {
  return (
    <div style={{ background: 'rgba(245,240,232,0.95)', border: '1.5px solid #c8b99a', borderRadius: 8, overflow: 'hidden', boxShadow: '3px 3px 0 #c8b99a', marginBottom: '1.5rem' }}>
      <div style={{ background: '#ede8d8', borderBottom: '1.5px solid #c8b99a', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, fontWeight: 500, color: '#1a1108' }}>{title}</span>
        {badge && <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 9, background: '#d0daf5', color: '#2b4d8a', border: '1px solid #2b4d8a', borderRadius: 3, padding: '1px 6px' }}>{badge}</span>}
      </div>
      <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  )
}
