import { useState } from 'react'
import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { formatDayLong, today, WEEKDAY_LONG, weekdayOf } from '../lib/dates'
import { doneDay, review } from '../model/review'
import { purgeArchive } from '../storage/records'
import { TaskList } from '../tasks/TaskRow'
import { ConfirmDialog } from '../ui/Dialogs'
import './review.css'

const KEEP_DAYS = 90

/** What got done: this week by day, compared with last week, by list. Cleaned-up tasks count too. */
export function ReviewPage({ data }: { data: TodoSnapshot }) {
  const { openTask } = useSheet()
  const [purging, setPurging] = useState(false)
  const now = today()
  const all = [...data.tasks, ...data.archived]
  const r = review(all, now)
  const max = Math.max(1, ...r.days.map((d) => d.count))
  const diff = r.thisWeek - r.lastWeek
  const old = data.archived.filter((t) => (t.doneAt ?? t.createdAt) < new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString())
  const name = (id: string) => data.categories.find((c) => c.id === id)
  const groups = new Map<string, typeof r.recent>()
  for (const task of r.recent) groups.set(doneDay(task)!, [...(groups.get(doneDay(task)!) ?? []), task])

  return (
    <div className="page review-page">
      <header className="page-head">
        <h1>Rückblick</h1>
      </header>
      <div className="stat-row">
        <div className="stat">
          <span className="stat-value">{r.thisWeek}</span>
          <span className="stat-label">diese Woche erledigt</span>
        </div>
        <div className="stat">
          <span className="stat-value">{r.lastWeek}</span>
          <span className="stat-label">letzte Woche{r.thisWeek + r.lastWeek > 0 ? ` (${diff >= 0 ? '+' : '−'}${Math.abs(diff)})` : ''}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{r.streak}</span>
          <span className="stat-label">{r.streak === 1 ? 'Tag in Folge' : 'Tage in Folge'}</span>
        </div>
      </div>

      <section aria-labelledby="week-chart">
        <h2 id="week-chart" className="section-title">
          Erledigt pro Tag
        </h2>
        <div className="week-chart" role="table" aria-label="Erledigte Aufgaben pro Tag dieser Woche">
          {r.days.map(({ day, count }) => (
            <div key={day} className={`week-bar${day === now ? ' today' : ''}${day > now ? ' future' : ''}`} role="row" title={`${formatDayLong(day)}: ${count} erledigt`}>
              <span className="week-count" role="cell">
                {day <= now ? count : ''}
              </span>
              <span className="week-track" aria-hidden="true">
                <span className="week-fill" style={{ height: `${(count / max) * 100}%` }} />
              </span>
              <span className="week-day" role="rowheader">
                {WEEKDAY_LONG[weekdayOf(day)].slice(0, 2)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {r.byCategory.length > 0 && (
        <section aria-labelledby="by-list">
          <h2 id="by-list" className="section-title">
            Nach Liste
          </h2>
          <ul className="by-list">
            {r.byCategory.map(({ categoryId, count }) => (
              <li key={categoryId || 'eingang'}>
                <span className="cat-dot big" style={{ background: name(categoryId)?.color ?? 'var(--text-muted)' }} />
                <span className="by-list-name">{name(categoryId)?.name ?? 'Eingang'}</span>
                <span className="by-list-bar" aria-hidden="true">
                  <span style={{ width: `${(count / r.thisWeek) * 100}%` }} />
                </span>
                <span className="by-list-count">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.recent.length === 0 ? (
        <p className="muted empty">Diese Woche ist noch nichts abgehakt. Das kommt noch!</p>
      ) : (
        [...groups].map(([day, tasks]) => (
          <section key={day}>
            <h2 className="section-title">{formatDayLong(day)}</h2>
            <TaskList tasks={tasks} all={all} categories={data.categories} showDate={false} onOpen={(t) => !t.archived && openTask(t.id)} />
          </section>
        ))
      )}

      {old.length > 0 && (
        <p className="muted small archive-note">
          {old.length} aufgeräumte Aufgaben sind älter als drei Monate.{' '}
          <button type="button" className="ghost add-link" onClick={() => setPurging(true)}>
            Endgültig löschen
          </button>
        </p>
      )}
      {purging && (
        <ConfirmDialog
          message={`${old.length} alte Aufgaben endgültig löschen?`}
          detail="Sie zählen dann auch im Rückblick nicht mehr mit."
          confirmLabel="Löschen"
          onCancel={() => setPurging(false)}
          onConfirm={() => {
            setPurging(false)
            void purgeArchive(data.archived, KEEP_DAYS)
          }}
        />
      )}
    </div>
  )
}
