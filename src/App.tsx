import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import './App.css'
import Auth from './Auth'

type Item = {
  id: string | number
  name: string
  description: string
  photo_url?: string | null
  location: string
  status: 'Lost' | 'Found'
  emoji: string
  category: string
  date: string
}

function App() {
  const [sessionChecked, setSessionChecked] = useState(false)
const [isLoggedIn, setIsLoggedIn] = useState(false)

useEffect(() => {
  supabase.auth.getSession().then(({ data }) => {
    setIsLoggedIn(!!data.session)
    setSessionChecked(true)
  })

  const { data: authListener } = supabase.auth.onAuthStateChange(
    (_event, session) => {
      setIsLoggedIn(!!session)
      setSessionChecked(true)
    },
  )

  return () => authListener.subscription.unsubscribe()
}, [])
  useEffect(() => {
    async function loadItems() {
      const { data, error } = await supabase
        .from('items')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Could not load items:', error.message)
        return
      }

      if (data) {
        setItems(
          data.map(item => ({
            id: item.id,
            name: item.title,
            description: item.description,
            photo_url: item.photo_url,
            location: item.location,
            status: item.status === 'lost' ? 'Lost' : 'Found',
            emoji: item.status === 'lost' ? '🔎' : '📦',
            category: item.category,
            date: new Date(item.created_at).toLocaleDateString(),
          }))
        )
      }
    }

    loadItems()
  }, [])
  const [saving, setSaving] = useState(false)
  const [items, setItems] = useState<Item[]>([
    { id: 1, name: 'Black Wallet', description: 'Black wallet with cards inside', location: 'College Canteen', status: 'Lost', emoji: '👛', category: 'Accessories', date: 'Today' },
    { id: 2, name: 'Scientific Calculator', description: 'Black scientific calculator left behind in the lab', location: 'CSE Lab', status: 'Found', emoji: '🧮', category: 'Electronics', date: 'Yesterday' },
    { id: 3, name: 'Blue Water Bottle', description: 'Blue reusable water bottle left in the classroom', location: 'Classroom 204', status: 'Found', emoji: '🧴', category: 'Personal items', date: 'Today' },
  ])

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<'Lost' | 'Found'>('Lost')
  const [category, setCategory] = useState('Electronics')
  const [notice, setNotice] = useState('')
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)

  const visibleItems = items.filter(item => {
    const matchesFilter = filter === 'All' || item.status === filter
    const matchesSearch = `${item.name} ${item.location} ${item.category}`
      .toLowerCase()
      .includes(search.toLowerCase())

    return matchesFilter && matchesSearch
  })

  async function addItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setNotice('')
    let photoUrl: string | null = null

    if (photo) {
      const filePath = `${crypto.randomUUID()}-${photo.name}`
    
      const { error: uploadError } = await supabase.storage
        .from('item-photos')
        .upload(filePath, photo)
    
      if (uploadError) {
        setSaving(false)
        setNotice(`Photo upload failed: ${uploadError.message}`)
        return
      }
    
      const { data: urlData } = supabase.storage
        .from('item-photos')
        .getPublicUrl(filePath)
    
      photoUrl = urlData.publicUrl
    }
    const { error } = await supabase
      .from('items')
      .insert({
        title: name,
        description: description,
        category: category,
        status: status.toLowerCase(),
        location,
        photo_url: photoUrl,
      })
  
    setSaving(false)
  
    if (error) {
      setNotice(`Could not save report: ${error.message}`)
      return
    }
  
    setName('')
    setLocation('')
    setShowForm(false)
    setNotice('Report saved successfully!')
  }
    

  if (!sessionChecked) {
    return <div className="app-shell">Loading RCET Lost &amp; Found...</div>
  }
  
  if (!isLoggedIn) {
    return <Auth onLogin={() => setIsLoggedIn(true)} />
  }
  
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={event => event.preventDefault()}>
        <img src="/rcet-logo.png" alt="RCET logo" className="brand-logo" />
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
  Description
  <textarea
    required
    value={description}
    onChange={event => setDescription(event.target.value)}
    placeholder="Describe the item, its colour, brand, or other details"
    rows={3}
  />
</label>
<label>
  Item photo
  <input
    type="file"
    accept="image/jpeg,image/png,image/webp"
    onChange={event =>
      setPhoto(event.target.files?.[0] ?? null)
    }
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
              <label>
  Category
  <select
    value={category}
    onChange={event => setCategory(event.target.value)}
  >
    <option value="Electronics">Electronics</option>
    <option value="Accessories">Accessories</option>
    <option value="Books">Books</option>
    <option value="Personal items">Personal items</option>
    <option value="Clothing">Clothing</option>
    <option value="Other">Other</option>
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
                {item.photo_url ? (
  <img
    src={item.photo_url}
    alt={item.name}
    className="item-photo"
  />
) : (
  <span className="item-emoji">{item.emoji}</span>
)}
                  <span className={`status-pill ${item.status.toLowerCase()}`}>
                    {item.status}
                  </span>
                </div>

                <div className="item-info">
                  <span className="item-category">{item.category}</span>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <p>📍 {item.location}</p>
                  <div className="item-footer">
                    <span>{item.date}</span>
                    <button
                     onClick={() => setSelectedItem(item)}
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
        {selectedItem && (
  <div className="modal-overlay" onClick={() => setSelectedItem(null)}>
    <div className="modal-card" onClick={(e) => e.stopPropagation()}>
      <button
        className="modal-close"
        onClick={() => setSelectedItem(null)}
      >
        ✕
      </button>

      {selectedItem.photo_url && (
        <img
          src={selectedItem.photo_url}
          alt={selectedItem.name}
          className="modal-photo"
        />
      )}

      <span className={`status ${selectedItem.status.toLowerCase()}`}>
        {selectedItem.status}
      </span>

      <h2>{selectedItem.name}</h2>
      <p>{selectedItem.description || 'No description provided.'}</p>
      <div className="modal-info-grid">
  <div className="modal-info-card">
    <span className="modal-info-icon">📍</span>
    <div>
      <span className="modal-info-label">LOCATION</span>
      <p>{selectedItem.location}</p>
    </div>
  </div>

  <div className="modal-info-card">
    <span className="modal-info-icon">📅</span>
    <div>
      <span className="modal-info-label">DATE REPORTED</span>
      <p>{selectedItem.date}</p>
    </div>
  </div>
</div>
      <p>Category: {selectedItem.category}</p>
    </div>
  </div>
)}
      </main>

      <footer>
        <a className="brand footer-brand" href="#" onClick={event => event.preventDefault()}>
        <img src="/rcet-logo.png" alt="RCET logo" className="brand-logo" />
          <span>RCET <span className="brand-accent">Lost &amp; Found</span></span>
        </a>
        <p>Made for the RCET community, with care. 💙</p>
        <span>Student project · Demo version</span>
      </footer>
    </div>
  )
}

export default App