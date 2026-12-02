import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSheet } from '../app/TaskSheetContext'
import type { TodoSnapshot } from '../app/useTodos'
import { isEmpty, parseQuery, search } from '../model/search'
import { CleanUpButton } from '../tasks/CleanUpButton'
import { TaskList } from '../tasks/TaskRow'

const EXAMPLES = ['p1', 'heute', 'diese woche', 'überfällig', 'ohne datum', 'erledigt', 'wiederkehrend']

export function SearchPage({ data }: { data: TodoSnapshot }) {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const { openTask } = useSheet()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  useEffect(() => {
    const timer = setTimeout(() => setParams(text ? { q: text } : {}, { replace: true }), 300)
    return () => clearTimeout(timer)
  }, [text, setParams])

  const query = parseQuery(text)
  const results = isEmpty(query) ? [] : search(data.tasks, data.categories, query)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Suche</h1>
        <CleanUpButton tasks={results} all={data.tasks} />
      </header>
      <input
        ref={input}
        type="search"
        aria-label="Suche"
        value={text}
        placeholder="z. B. trailer, p1 #gamedev diese woche"
        onChange={(event) => setText(event.target.value)}
      />
      <div className="chips search-examples">
        {[...EXAMPLES, ...data.categories.map((c) => `#${c.name.toLowerCase()}`)].map((example) => (
          <button key={example} type="button" className="chip chip-button" onClick={() => setText((current) => `${current.trim()} ${example}`.trim())}>
            {example}
          </button>
        ))}
      </div>
      {!isEmpty(query) && (
        <>
          <p className="muted small">{results.length === 1 ? '1 Treffer' : `${results.length} Treffer`}</p>
          <TaskList tasks={results} all={data.tasks} categories={data.categories} onOpen={(t) => openTask(t.id)} empty="Nichts gefunden." />
        </>
      )}
    </div>
  )
}
