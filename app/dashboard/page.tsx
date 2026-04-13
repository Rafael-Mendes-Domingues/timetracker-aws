'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import type { Project, Task, TimeEntry } from '@/lib/types'

export default function Dashboard() {
  const router = useRouter()
  const [userId, setUserId] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null)
  const [newProjectName, setNewProjectName] = useState('')
  const [newTaskName, setNewTaskName] = useState('')
  const [selectedProject, setSelectedProject] = useState<string>('')
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.push('/login'); return }
      setUserId(data.user.id); loadData(data.user.id)
    })
  }, [router])

  useEffect(() => {
    if (!activeEntry) { setElapsed(0); return }
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - new Date(activeEntry.started_at).getTime()) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [activeEntry])

  async function loadData(uid: string) {
    const [{ data: p }, { data: t }, { data: e }] = await Promise.all([
      supabase.from('projects').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('tasks').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('time_entries').select('*').eq('user_id', uid).order('started_at', { ascending: false }).limit(100),
    ])
    setProjects(p ?? []); setTasks(t ?? []); setEntries(e ?? [])
    setActiveEntry((e ?? []).find((en: TimeEntry) => !en.ended_at) ?? null)
  }

  async function addProject() {
    if (!newProjectName.trim() || !userId) return
    const colors = ['#6366f1', '#f43f5e', '#10b981', '#f59e0b', '#3b82f6']
    await supabase.from('projects').insert({ name: newProjectName.trim(), color: colors[0], user_id: userId })
    setNewProjectName(''); loadData(userId)
  }

  async function addTask() {
    if (!newTaskName.trim() || !selectedProject || !userId) return
    await supabase.from('tasks').insert({ name: newTaskName.trim(), project_id: selectedProject, user_id: userId })
    setNewTaskName(''); loadData(userId)
  }

  async function startTimer(taskId: string) {
    if (!userId || activeEntry) return
    const { data } = await supabase.from('time_entries').insert({ task_id: taskId, user_id: userId, started_at: new Date().toISOString() }).select().single()
    setActiveEntry(data)
  }

  async function stopTimer() {
    if (!activeEntry || !userId) return
    const ended = new Date().toISOString()
    const dur = Math.floor((new Date(ended).getTime() - new Date(activeEntry.started_at).getTime()) / 1000)
    await supabase.from('time_entries').update({ ended_at: ended, duration: dur }).eq('id', activeEntry.id)
    setActiveEntry(null); loadData(userId)
  }

  if (!userId) return <div style={{ padding: '2rem' }}>Chargement...</div>

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>⏱ TimeTracker</h1>
        <button onClick={async () => { await supabase.auth.signOut(); router.push('/login') }}>Déconnexion</button>
      </div>

      {activeEntry && (
        <div style={{ background: '#6366f1', color: '#fff', padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><div>Minuteur en cours</div><div style={{ fontSize: '2rem', fontWeight: 700 }}>{new Date(elapsed * 1000).toISOString().substr(11, 8)}</div></div>
          <button onClick={stopTimer} style={{ padding: '0.75rem 1.5rem', background: '#fff', color: '#6366f1', border: 'none', borderRadius: '8px' }}>Arrêter</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
        <div>
          <h2>Projets</h2>
          <input value={newProjectName} onChange={e => setNewProjectName(e.target.value)} placeholder="Nouveau projet..." />
          <button onClick={addProject}>+</button>
          {projects.map(p => <div key={p.id} style={{ padding: '1rem', borderLeft: `4px solid ${p.color}`, background: '#fff', margin: '0.5rem 0' }}>{p.name}</div>)}
        </div>
        <div>
          <h2>Tâches</h2>
          <select value={selectedProject} onChange={e => setSelectedProject(e.target.value)}>
            <option value="">-- Projet --</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input value={newTaskName} onChange={e => setNewTaskName(e.target.value)} placeholder="Tâche..." />
          <button onClick={addTask}>+</button>
          {tasks.map(t => <div key={t.id} style={{ background: '#fff', padding: '0.5rem', margin: '0.5rem 0' }}>{t.name} <button onClick={() => startTimer(t.id)}>▶</button></div>)}
        </div>
      </div>
    </div>
  )
}