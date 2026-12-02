import { Link } from 'react-router-dom'
import type { TodoSnapshot } from '../app/useTodos'
import { tasksInList } from '../model/views'
import { Icon } from '../ui/Icon'

/** The phone's overview of all lists; on a large screen they sit in the side bar. */
export function ListsPage({ data }: { data: TodoSnapshot }) {
  const count = (id: string) => tasksInList(data.tasks, id).filter((t) => t.status !== 'done').length
  const boards = data.tasks.filter((t) => t.board && !t.parentId && t.status !== 'done')
  return (
    <div className="page">
      <header className="page-head">
        <h1>Listen</h1>
      </header>
      <ul className="list-overview">
        <li>
          <Link to="/suche">
            <Icon name="search" size={20} />
            <span>Suche</span>
          </Link>
        </li>
        <li>
          <Link to="/rueckblick">
            <Icon name="chart" size={20} />
            <span>Rückblick</span>
          </Link>
        </li>
      </ul>
      <ul className="list-overview">
        <li>
          <Link to="/liste/eingang">
            <Icon name="inbox" size={20} />
            <span>Eingang</span>
            <span className="count">{count('eingang') || ''}</span>
          </Link>
        </li>
        {data.categories.map((c) => (
          <li key={c.id}>
            <Link to={`/liste/${c.id}`}>
              <span className="cat-dot big" style={{ background: c.color }} />
              <span>{c.name}</span>
              <span className="count">{count(c.id) || ''}</span>
            </Link>
          </li>
        ))}
      </ul>
      {boards.length > 0 && (
        <>
          <h2 className="section-title">Boards</h2>
          <ul className="list-overview">
            {boards.map((b) => (
              <li key={b.id}>
                <Link to={`/board/${b.id}`}>
                  <Icon name="board" size={20} />
                  <span>{b.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">Listen anlegen, umbenennen und sortieren kannst du in den Einstellungen.</p>
    </div>
  )
}
