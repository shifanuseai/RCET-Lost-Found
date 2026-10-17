import { useState } from 'react'
import './App.css'

type Item = {
  id: number
  name: string
  location: string
  status: 'Lost' | 'Found'
  emoji: string
  category: string
  date: string
}

function App() {
  const [items, setItems] = useState<Item[]>([
    { id: 1, name: 'Black Wallet', location: 'College Canteen', status: 'Lost', emoji: '👛', category: 'Accessories', date: 'Today' },
    { id: 2, name: 'Scientific Calculator', location: 'CSE Lab', status: 'Found', emoji: '🧮', category: 'Electronics', date: 'Yesterday' },
    { id: 3, name: 'Blue Water Bottle', location: 'Classroom 204', status: 'Found', emoji: '🧴', category: 'Personal items', date: 'Today' },
  ])

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<'Lost' | 'Found'>('Lost')
  const [notice, setNotice] = useState('')

  const visibleItems = items.filter(item => {
    const matchesFilter = filter === 'All' || item.status === filter
    const matchesSearch = `${item.name} ${item.location} ${item.category}`
      .toLowerCase()
      .includes(search.toLowerCase())

    return matchesFilter && matchesSearch
  })

  function addItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setItems(previous => [
      {
        id: Date.now(),
        name,
        location,
        status,
        emoji: status === 'Lost' ? '🔎' : '📦',
        category: 'Other',
        date: 'Just now',
      },
      ...previous,
    ])

    setName('')
    setLocation('')
    setShowForm(false)
    setNotice('Your demo report has been added.')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={event => event.preventDefault()}>
          <span className="brand-icon">⌕</span>
          <span>
            RCET <span className="brand-accent">Lost &amp; Found</span>
            <small>CAMPUS COMMUNITY</small>
          </span>
        </a>

        <button className="post-button" onClick={() => setShowForm(value => !value)}>
          {showForm ? 'Close form' : '+ Report an item'}
        </button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">YOUR CAMPUS. YOUR COMMUNITY.</span>
            <h1>Lost something?<br /><span>Let's find it.</span></h1>
            <p>
              Lost something on campus, or found an item that belongs to someone
              else? Let's help belongings find their way home.
            </p>
            <button
              className="hero-button"
              onClick={() => {
                setFilter('Found')
                document.getElementById('items')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              Explore found items →
            </button>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="art-circle" />
            <div className="art-card card-back">🎒</div>
            <div className="art-card card-front">
              <span>FOUND IT!</span>
              <strong>Someone's<br />missing this.</strong>
              <div className="art-object">🎧</div>
            </div>
            <div className="floating-tag">✦ Good things find their way back.</div>
          </div>
        </section>

        <section className="stats">
          <div>
            <strong>{items.length}</strong>
            <span>Total demo listings</span>
          </div>
          <div>
            <strong>{items.filter(item => item.status === 'Lost').length}</strong>
            <span>Items reported lost</span>
          </div>
          <div>
            <strong>{items.filter(item => item.status === 'Found').length}</strong>
            <span>Items found</span>
          </div>
        </section>

        {showForm && (
          <section className="report-panel">
            <div className="section-heading">
              <div>
                <span className="eyebrow">HELP THE COMMUNITY</span>
                <h2>Report an item</h2>
              </div>
              <button className="close-button" onClick={() => setShowForm(false)}>✕</button>
            </div>

            <form onSubmit={addItem}>
              <label>
                Item name
                <input
                  required
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="e.g. Black headphones"
                />
              </label>

              <label>
                Where was it lost or found?
                <input
                  required
                  value={location}
                  onChange={event => setLocation(event.target.value)}
                  placeholder="e.g. Library, ground floor"
                />
              </label>

              <label>
                Report type
                <select value={status} onChange={event => setStatus(event.target.value as 'Lost' | 'Found')}>
                  <option value="Lost">I lost this item</option>
                  <option value="Found">I found this item</option>
                </select>
              </label>

              <button className="post-button" type="submit">Submit report</button>
              <p className="form-note">Demo version: reports are not saved permanently yet.</p>
            </form>
          </section>
        )}

        {notice && (
          <div className="notice" role="status">
            {notice}
            <button onClick={() => setNotice('')}>Dismiss</button>
          </div>
        )}

        <section className="listings" id="items">
          <div className="section-heading">
            <div>
              <span className="eyebrow">THE COMMUNITY BOARD</span>
              <h2>Recent items</h2>
              <p>Every item is a chance to make someone's day.</p>
            </div>
            <span className="listing-count">{visibleItems.length} items</span>
          </div>

          <div className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Search items"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search items or locations..."
            />
          </div>

          <div className="filters">
            {['All', 'Lost', 'Found'].map(value => (
              <button
                key={value}
                className={filter === value ? 'filter active' : 'filter'}
                onClick={() => setFilter(value)}
              >
                {value === 'All' ? 'All items' : `${value} items`}
              </button>
            ))}
          </div>

          <div className="item-grid">
            {visibleItems.map(item => (
              <article className="item-card" key={item.id}>
                <div className={`item-visual visual-${item.id % 4}`}>
                  <span className="item-emoji">{item.emoji}</span>
                  <span className={`status-pill ${item.status.toLowerCase()}`}>
                    {item.status}
                  </span>
                </div>

                <div className="item-info">
                  <span className="item-category">{item.category}</span>
                  <h3>{item.name}</h3>
                  <p>📍 {item.location}</p>
                  <div className="item-footer">
                    <span>{item.date}</span>
                    <button
                      onClick={() => setNotice('Claim requests will be added when we connect the database.')}
                    >
                      View details ↗️
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {visibleItems.length === 0 && (
            <div className="empty-state">
              <span>🔎</span>
              <h3>No matching items</h3>
              <p>Try another search or category.</p>
            </div>
          )}
        </section>
      </main>

      <footer>
        <a className="brand footer-brand" href="#" onClick={event => event.preventDefault()}>
          <span className="brand-icon">⌕</span>
          <span>RCET <span className="brand-accent">Lost &amp; Found</span></span>
        </a>
        <p>Made for the RCET community, with care. 💙</p>
        <span>Student project · Demo version</span>
      </footer>
    </div>
  )
}

export default App