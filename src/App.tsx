import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './supabase'
import './App.css'
import Auth from './Auth'

type Item = {
  id: string | number
  name: string
  description: string
  photo_url?: string | null
  location: string
  status: 'Lost' | 'Found' | 'Returned'
  reported_by?: string | null
  emoji: string
  category: string
  date: string
}

type ItemRow = {
  id: string | number
  title: string | null
  description: string | null
  photo_url: string | null
  location: string | null
  status: string | null
  category: string | null
  created_at: string | null
  reported_by?: string | null
}

type Claim = {
  id: string | number
  item_id: string | number
  status: string
  created_at: string
  claimant_name?: string | null
  claimant_contact?: string | null
  proof_description?: string | null
}

type IncomingClaim = Claim & {
  item_title: string
}

type ClaimReviewStatus = 'approved' | 'rejected'

type NotificationRecord = {
  id: string
  user_id: string
  claim_id: string | null
  item_id: string | null
  message: string
  notification_type: string
  is_read: boolean
  created_at: string
}

const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function mapItemRow(row: ItemRow): Item {
  const rawStatus = String(row.status ?? '').toLowerCase()
  const status: Item['status'] = rawStatus === 'lost'
    ? 'Lost'
    : rawStatus === 'returned'
      ? 'Returned'
      : 'Found'
  const parsedDate = row.created_at ? new Date(row.created_at) : null
  const date = parsedDate && !Number.isNaN(parsedDate.getTime())
    ? parsedDate.toLocaleDateString()
    : 'Recently'

  return {
    id: row.id,
    name: row.title ?? 'Unnamed item',
    description: row.description ?? '',
    photo_url: row.photo_url,
    location: row.location ?? 'Location not provided',
    status,
    reported_by: row.reported_by ?? null,
    emoji: status === 'Lost' ? '🔎' : '📦',
    category: row.category ?? 'Other',
    date,
  }
}

function App() {
  // Authentication
  const [sessionChecked, setSessionChecked] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [returningItemId, setReturningItemId] = useState<string | number | null>(null)
  const [showAuthScreen, setShowAuthScreen] = useState(false)

  // Item board
  const [items, setItems] = useState<Item[]>([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'All' | 'Lost' | 'Found' | 'Returned'>('All')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [location, setLocation] = useState('')
  const [status, setStatus] = useState<'Lost' | 'Found'>('Lost')
  const [category, setCategory] = useState('Electronics')
  const [notice, setNotice] = useState('')
  const photoInputRef = useRef<HTMLInputElement | null>(null)

  // Claims and item-detail modal
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [showClaimForm, setShowClaimForm] = useState(false)
  const [claimName, setClaimName] = useState('')
  const [claimContact, setClaimContact] = useState('')
  const [claimProof, setClaimProof] = useState('')
  const [submittingClaim, setSubmittingClaim] = useState(false)
  const [myClaims, setMyClaims] = useState<Claim[]>([])
  const [incomingClaims, setIncomingClaims] = useState<IncomingClaim[]>([])
  const [loadingIncomingClaims, setLoadingIncomingClaims] = useState(false)
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [reviewingClaimId, setReviewingClaimId] = useState<string | number | null>(null)
  const [currentPage, setCurrentPage] = useState<'home' | 'claims' | 'received-claims'>('home')

  // Profile menu, settings, and appearance
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem('rcet-dark-mode') === 'true'
    } catch {
      return false
    }
  })
  const profileButtonRef = useRef<HTMLButtonElement | null>(null)
  const profileMenuRef = useRef<HTMLDivElement | null>(null)
  const notificationButtonRef = useRef<HTMLButtonElement | null>(null)
  const notificationPanelRef = useRef<HTMLDivElement | null>(null)

  // Restore authentication state and keep it in sync with Supabase.
  useEffect(() => {
    let cancelled = false

    async function checkSession() {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (!cancelled) {
          setIsLoggedIn(Boolean(data.session))
          setCurrentUserId(data.session?.user.id ?? null)
        }
      } catch (error) {
        console.error('Could not check authentication session:', error)
        if (!cancelled) setIsLoggedIn(false)
      } finally {
        if (!cancelled) setSessionChecked(true)
      }
    }

    void checkSession()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const signedIn = Boolean(session)
      setIsLoggedIn(signedIn)
      setCurrentUserId(session?.user.id ?? null)
      setSessionChecked(true)

      if (!signedIn) {
        setCurrentPage('home')
        setSelectedItem(null)
        setShowClaimForm(false)
        setShowForm(false)
        setShowAuthScreen(false)
        setShowNotifications(false)
        setNotifications([])
      }
    })

    return () => authListener.subscription.unsubscribe()
  }, [])

  // Item listings are public, so guests can browse the board without signing in.
  useEffect(() => {
    if (!sessionChecked) return

    let cancelled = false

    async function loadItems() {
      // Guests receive only the fields used for public listing cards.
      // Signed-in users can load the full record after authentication.
      const { data, error } = await supabase
        .from('items')
        .select(isLoggedIn ? '*' : 'id, title, category, status, created_at, photo_url')
        .order('created_at', { ascending: false })

      if (cancelled) return
      if (error) {
        console.error('Could not load items:', error.message)
        setNotice('Could not load recent items. Please refresh and try again.')
        return
      }

      const mappedItems = (data ?? []).map((row) => mapItemRow(row as ItemRow))
      setItems(mappedItems)
      // If a guest signs in while an item gate is open, upgrade that selection
      // to the full authenticated record after the fresh items query completes.
      setSelectedItem((currentItem) =>
        currentItem
          ? mappedItems.find((item) => String(item.id) === String(currentItem.id)) ?? currentItem
          : null,
      )
    }

    void loadItems()
    return () => {
      cancelled = true
    }
  }, [sessionChecked, isLoggedIn])

  useEffect(() => {
    if (!sessionChecked) return
    if (!isLoggedIn) {
      setMyClaims([])
      return
    }

    let cancelled = false

    async function loadMyClaims() {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (cancelled) return
      if (userError || !userData.user) {
        console.error('Could not identify the signed-in user for claims:', userError)
        setMyClaims([])
        return
      }

      const { data, error } = await supabase
        .from('claims')
        .select('id, item_id, status, created_at')
        .eq('user_id', userData.user.id)
        .order('created_at', { ascending: false })

      if (cancelled) return
      if (error) {
        console.error('Could not load claims:', error.message)
        setNotice('Could not load your claims. Please refresh and try again.')
        return
      }

      setMyClaims((data ?? []) as Claim[])
    }

    void loadMyClaims()
    return () => {
      cancelled = true
    }
  }, [sessionChecked, isLoggedIn])

  // Keep the notification list current while this user is signed in.
  // Realtime events are filtered to the active user's rows; RLS remains the
  // actual security boundary in Supabase.
  useEffect(() => {
    if (!sessionChecked) return
    if (!isLoggedIn) {
      setNotifications([])
      setShowNotifications(false)
      return
    }

    let cancelled = false
    let notificationChannel: ReturnType<typeof supabase.channel> | null = null

    async function subscribeToNotifications() {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (cancelled) return

      if (userError || !userData.user) {
        console.error('Could not identify the signed-in user for realtime notifications:', userError)
        setNotifications([])
        return
      }

      const userId = userData.user.id
      notificationChannel = supabase
        .channel(`notifications-for-${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const incoming = payload.new as NotificationRecord
            if (!incoming?.id || incoming.user_id !== userId) return

            setNotifications((current) => {
              if (current.some((notification) => notification.id === incoming.id)) {
                return current
              }
              return [incoming, ...current]
                .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                .slice(0, 50)
            })
          },
        )
        .subscribe((status, error) => {
          if (cancelled) return
          if (status === 'SUBSCRIBED') {
            // Load after the subscription connects so a notification created
            // during page startup is not missed.
            void loadNotifications()
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.error('Realtime notifications subscription failed:', error ?? status)
            // Existing notifications should still be visible if Realtime is unavailable.
            void loadNotifications()
          }
        })

      // Also load existing notifications immediately while Realtime connects.
      void loadNotifications()
    }

    void subscribeToNotifications()

    return () => {
      cancelled = true
      if (notificationChannel) {
        void supabase.removeChannel(notificationChannel)
      }
    }
  }, [sessionChecked, isLoggedIn])

  useEffect(() => {
    try {
      window.localStorage.setItem('rcet-dark-mode', String(darkMode))
    } catch (error) {
      console.warn('Could not save the appearance preference:', error)
    }
  }, [darkMode])

  useEffect(() => {
    if (!showProfileMenu && !showNotifications) return

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node
      const insideProfile = Boolean(
        profileButtonRef.current?.contains(target) ||
        profileMenuRef.current?.contains(target)
      )
      const insideNotifications = Boolean(
        notificationButtonRef.current?.contains(target) ||
        notificationPanelRef.current?.contains(target)
      )

      if (!insideProfile && !insideNotifications) {
        setShowProfileMenu(false)
        setShowNotifications(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowProfileMenu(false)
        setShowNotifications(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [showProfileMenu, showNotifications])

  function resetReportForm() {
    setName('')
    setDescription('')
    setPhoto(null)
    setLocation('')
    setStatus('Lost')
    setCategory('Electronics')
    if (photoInputRef.current) photoInputRef.current.value = ''
  }

  function closeReportForm() {
    resetReportForm()
    setShowForm(false)
  }

  function resetClaimForm() {
    setClaimName('')
    setClaimContact('')
    setClaimProof('')
  }

  function closeClaimForm() {
    resetClaimForm()
    setShowClaimForm(false)
  }

  function closeItemModal() {
    setSelectedItem(null)
    closeClaimForm()
  }

  function openSignInScreen() {
    setShowProfileMenu(false)
    setShowNotifications(false)
    setShowSettings(false)
    setShowAuthScreen(true)
  }

  async function loadNotifications() {
    if (!isLoggedIn) return
    setNotificationsLoading(true)

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) {
        throw new Error('Please sign in again to view notifications.')
      }

      const { data, error } = await supabase
        .from('notifications')
        .select('id, user_id, claim_id, item_id, message, notification_type, is_read, created_at')
        .eq('user_id', userData.user.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) throw new Error(error.message)
      const fetchedNotifications = (data ?? []) as NotificationRecord[]
      setNotifications((current) => {
        const merged = new Map<string, NotificationRecord>()
        for (const notification of current) merged.set(notification.id, notification)
        for (const notification of fetchedNotifications) merged.set(notification.id, notification)
        return Array.from(merged.values())
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 50)
      })
    } catch (error) {
      console.error('Could not load notifications:', error)
      setNotice(error instanceof Error ? `Could not load notifications: ${error.message}` : 'Could not load notifications.')
    } finally {
      setNotificationsLoading(false)
    }
  }

  async function markNotificationRead(notificationId: string) {
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) throw new Error('Please sign in again.')

      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notificationId)
        .eq('user_id', userData.user.id)

      if (error) throw new Error(error.message)
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? { ...notification, is_read: true }
            : notification,
        ),
      )
    } catch (error) {
      console.error('Could not mark notification as read:', error)
      setNotice(error instanceof Error ? `Could not mark notification as read: ${error.message}` : 'Could not mark notification as read.')
    }
  }

  async function markAllNotificationsRead() {
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) throw new Error('Please sign in again.')

      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userData.user.id)
        .eq('is_read', false)

      if (error) throw new Error(error.message)
      setNotifications((current) => current.map((notification) => ({ ...notification, is_read: true })))
    } catch (error) {
      console.error('Could not mark all notifications as read:', error)
      setNotice(error instanceof Error ? `Could not update notifications: ${error.message}` : 'Could not update notifications.')
    }
  }

  async function loadIncomingClaims() {
    setLoadingIncomingClaims(true)
    setNotice('')

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) {
        throw new Error('Please sign in again to review claims.')
      }

      // Only retrieve found items reported by the current signed-in user.
      const { data: ownedItems, error: itemsError } = await supabase
        .from('items')
        .select('id, title')
        .eq('reported_by', userData.user.id)
        .in('status', ['found', 'returned'])

      if (itemsError) throw new Error(`Could not load your found items: ${itemsError.message}`)

      const itemRows = (ownedItems ?? []) as Array<{
        id: string | number
        title: string | null
      }>
      const itemIds = itemRows.map((item) => item.id)
      const titleByItemId = new Map<string, string>(
        itemRows.map((item) => [String(item.id), item.title ?? 'Unnamed item'] as const),
      )

      if (itemIds.length === 0) {
        setIncomingClaims([])
        return
      }

      const { data, error } = await supabase
        .from('claims')
        .select('id, item_id, status, created_at, claimant_name, claimant_contact, proof_description')
        .in('item_id', itemIds)
        .order('created_at', { ascending: false })

      if (error) throw new Error(`Could not load incoming claims: ${error.message}`)

      const claims = (data ?? []) as Claim[]
      setIncomingClaims(
        claims.map((claim) => ({
          ...claim,
          item_title: titleByItemId.get(String(claim.item_id)) ?? 'Your found item',
        })),
      )
    } catch (error) {
      console.error('Could not load incoming claims:', error)
      setNotice(error instanceof Error ? error.message : 'Could not load incoming claims. Please try again.')
    } finally {
      setLoadingIncomingClaims(false)
    }
  }

  function openIncomingClaimsPage() {
    setShowProfileMenu(false)
    closeReportForm()
    setCurrentPage('received-claims')
    void loadIncomingClaims()
  }

  async function reviewClaimStatus(claim: IncomingClaim, nextStatus: ClaimReviewStatus) {
    if (reviewingClaimId !== null) return

    setReviewingClaimId(claim.id)
    setNotice('')

    try {
      // Update only the status column; the SQL permissions restrict updates to it.
      const { data, error } = await supabase
        .from('claims')
        .update({ status: nextStatus })
        .eq('id', claim.id)
        .eq('item_id', claim.item_id)
        .select('id, status')
        .maybeSingle()

      if (error) throw new Error(error.message)
      if (!data) {
        throw new Error('The claim was not updated. Check the claim policies in Supabase and refresh.')
      }

      setIncomingClaims((currentClaims) =>
        currentClaims.map((currentClaim) =>
          String(currentClaim.id) === String(claim.id)
            ? { ...currentClaim, status: nextStatus }
            : currentClaim,
        ),
      )
      setNotice(`Claim ${nextStatus} successfully.`)
    } catch (error) {
      console.error('Could not review claim:', error)
      setNotice(error instanceof Error ? `Could not update the claim: ${error.message}` : 'Could not update the claim. Please try again.')
    } finally {
      setReviewingClaimId(null)
    }
  }

  async function markItemReturned(item: Item) {
    if (returningItemId !== null) return

    if (!isLoggedIn || !currentUserId) {
      setNotice('Please sign in to update your item.')
      openSignInScreen()
      return
    }

    if (item.status !== 'Found' || item.reported_by !== currentUserId) {
      setNotice('Only the person who reported this found item can mark it returned.')
      return
    }

    const confirmed = window.confirm(
      `Mark “${item.name}” as returned? This will close any pending claims for this item.`,
    )
    if (!confirmed) return

    setReturningItemId(item.id)
    setNotice('')

    try {
      const { data, error } = await supabase
        .from('items')
        .update({ status: 'returned' })
        .eq('id', item.id)
        .eq('reported_by', currentUserId)
        .eq('status', 'found')
        .select('*')
        .maybeSingle()

      if (error) throw new Error(error.message)
      if (!data) {
        throw new Error('The item was not updated. Refresh the page and confirm you reported this found item.')
      }

      const updatedItem = mapItemRow(data as ItemRow)
      setItems((currentItems) => currentItems.map((currentItem) =>
        String(currentItem.id) === String(updatedItem.id) ? updatedItem : currentItem,
      ))
      setSelectedItem((currentItem) =>
        currentItem && String(currentItem.id) === String(updatedItem.id)
          ? updatedItem
          : currentItem,
      )
      setIncomingClaims((currentClaims) => currentClaims.map((claim) =>
        String(claim.item_id) === String(updatedItem.id) && claim.status.toLowerCase() === 'pending'
          ? { ...claim, status: 'rejected' }
          : claim,
      ))
      setNotice('Item marked as returned. Pending claims have been closed.')
    } catch (error) {
      console.error('Could not mark item as returned:', error)
      setNotice(error instanceof Error ? error.message : 'Could not mark the item as returned. Please try again.')
    } finally {
      setReturningItemId(null)
    }
  }

  async function submitClaim() {
    if (submittingClaim) return
    if (!selectedItem || selectedItem.status !== 'Found') {
      setNotice('Only found items can be claimed.')
      return
    }

    if (!claimName.trim() || !claimContact.trim() || !claimProof.trim()) {
      setNotice('Please complete all claim fields.')
      return
    }

    setSubmittingClaim(true)
    setNotice('')

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) {
        setNotice('Please sign in again before submitting a claim.')
        return
      }

      const { error } = await supabase.from('claims').insert({
        item_id: selectedItem.id,
        user_id: userData.user.id,
        claimant_name: claimName.trim(),
        claimant_contact: claimContact.trim(),
        proof_description: claimProof.trim(),
        status: 'pending',
      })

      if (error) throw new Error(error.message)

      const { data: refreshedClaims, error: refreshError } = await supabase
        .from('claims')
        .select('id, item_id, status, created_at')
        .eq('user_id', userData.user.id)
        .order('created_at', { ascending: false })

      if (refreshError) {
        console.error('Claim was submitted, but the claim list could not refresh:', refreshError.message)
      } else {
        setMyClaims((refreshedClaims ?? []) as Claim[])
      }

      resetClaimForm()
      setShowClaimForm(false)
      setSelectedItem(null)
      setNotice('Claim submitted successfully!')
    } catch (error) {
      console.error('Claim submission failed:', error)
      setNotice(error instanceof Error ? `Could not submit your claim: ${error.message}` : 'Could not submit your claim. Please try again.')
    } finally {
      setSubmittingClaim(false)
    }
  }

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const itemName = name.trim()
    const itemDescription = description.trim()
    const itemLocation = location.trim()

    if (!itemName || !itemDescription || !itemLocation) {
      setNotice('Please complete the item name, description, and location.')
      return
    }

    setSaving(true)
    setNotice('')
    let uploadedPhotoPath: string | null = null
    let photoWasUploaded = false

    try {
      let photoUrl: string | null = null

      if (photo) {
        if (!ALLOWED_PHOTO_TYPES.has(photo.type)) {
          setNotice('Please choose a JPG, PNG, or WEBP image.')
          return
        }
        if (photo.size > MAX_PHOTO_SIZE_BYTES) {
          setNotice('Please choose an image smaller than 5 MB.')
          return
        }

        const safeFileName = photo.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        uploadedPhotoPath = `${crypto.randomUUID()}-${safeFileName}`

        const { error: uploadError } = await supabase.storage
          .from('item-photos')
          .upload(uploadedPhotoPath, photo)

        if (uploadError) throw new Error(`Photo upload failed: ${uploadError.message}`)
        photoWasUploaded = true

        const { data: urlData } = supabase.storage
          .from('item-photos')
          .getPublicUrl(uploadedPhotoPath)
        photoUrl = urlData.publicUrl
      }

      const { data, error } = await supabase
        .from('items')
        .insert({
          title: itemName,
          description: itemDescription,
          category,
          status: status.toLowerCase(),
          location: itemLocation,
          photo_url: photoUrl,
        })
        .select('*')
        .single()

      if (error) throw new Error(`Could not save report: ${error.message}`)
      if (!data) throw new Error('The report was submitted, but no item details were returned. Refresh the page to check it.')

      const newItem = mapItemRow(data as ItemRow)
      setItems((currentItems) => [
        newItem,
        ...currentItems.filter((item) => String(item.id) !== String(newItem.id)),
      ])
      resetReportForm()
      setShowForm(false)
      setNotice('Report saved successfully!')
    } catch (error) {
      console.error('Item report failed:', error)

      // If the database insert failed after the upload, remove the unused file.
      if (uploadedPhotoPath && photoWasUploaded) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from('item-photos')
            .remove([uploadedPhotoPath])
          if (cleanupError) {
            console.error('Could not remove the unused uploaded photo:', cleanupError.message)
          }
        } catch (cleanupError) {
          console.error('Could not remove the unused uploaded photo:', cleanupError)
        }
      }

      setNotice(error instanceof Error ? error.message : 'Could not save the report. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const unreadNotificationCount = notifications.filter((notification) => !notification.is_read).length

  const visibleItems = items.filter((item) => {
    const matchesFilter = filter === 'All' || item.status === filter
    const searchableText = `${item.name} ${item.description} ${item.location} ${item.category}`
      .toLowerCase()
    const matchesSearch = searchableText.includes(search.trim().toLowerCase())
    return matchesFilter && matchesSearch
  })

  if (!sessionChecked) {
    return <div className="app-shell">Loading RCET Lost &amp; Found...</div>
  }

  if (showAuthScreen && !isLoggedIn) {
    return (
      <div className={`app-shell ${darkMode ? 'dark-mode' : ''}`}>
        <div style={{ padding: '18px 24px' }}>
          <button
            type="button"
            className="activity-back"
            onClick={() => {
              setShowAuthScreen(false)
              closeItemModal()
            }}
          >
            ← Back to listings
          </button>
        </div>
        <Auth
          onLogin={() => {
            setIsLoggedIn(true)
            setShowAuthScreen(false)
          }}
        />
      </div>
    )
  }

  return (
    <div className={`app-shell ${darkMode ? 'dark-mode' : ''}`}>
      {currentPage === 'home' && (
  <header className="topbar">
        <a className="brand" href="#" onClick={event => event.preventDefault()}>
        <img src="/rcet-logo.png" alt="RCET logo" className="brand-logo" />
          <span>
            RCET <span className="brand-accent">Lost &amp; Found</span>
            <small>CAMPUS COMMUNITY</small>
          </span>
        </a>

        <button
  className="post-button report-header-button"
  onClick={() => {
    if (!isLoggedIn) {
      openSignInScreen()
      return
    }
    if (showForm) {
      closeReportForm()
    } else {
      setShowForm(true)
    }
  }}
>
  {!isLoggedIn ? 'Sign in to report' : showForm ? 'Close form' : '+ Report an item'}
</button>

{isLoggedIn && (
  <button
    type="button"
    className="notification-bell"
    ref={notificationButtonRef}
    aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`}
    title="Notifications"
    aria-expanded={showNotifications}
    onClick={() => {
      setShowProfileMenu(false)
      setShowNotifications((open) => !open)
      void loadNotifications()
    }}
  >
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
    {unreadNotificationCount > 0 && (
      <span className="notification-badge">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>
    )}
  </button>
)}

<button
  className="activity-profile"
  ref={profileButtonRef}
  aria-label="Account menu"
  title="Account menu"
  onClick={() => {
    setShowNotifications(false)
    setShowProfileMenu(value => !value)
  }}
>
  
<svg
  width="22"
  height="22"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="1.8"
  strokeLinecap="round"
  strokeLinejoin="round"
  aria-hidden="true"
>
  <circle cx="12" cy="8" r="4" />
  <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
</svg>

</button>
{showProfileMenu && (
  <div className="profile-menu" ref={profileMenuRef}>
    <div className="profile-menu-header">
  <div className="profile-avatar">
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </svg>
  </div>
  <div className="profile-account-text">
    <strong>{isLoggedIn ? 'Your account' : 'Browsing as guest'}</strong>
    <span>{isLoggedIn ? 'RCET Lost & Found' : 'Sign in to claim items'}</span>
  </div>
</div>

    {isLoggedIn ? (
      <>
        <button
          onClick={() => {
            setShowProfileMenu(false)
            closeReportForm()
            setNotice('')
            setCurrentPage('claims')
          }}
        >
          My Claims
        </button>

        <button type="button" onClick={openIncomingClaimsPage}>
          Claims on My Items
        </button>

        <a
          className="profile-menu-link"
          href="https://royalcet.ac.in/"
          target="_blank"
          rel="noreferrer"
        >
          Official RCET Website ↗
        </a>

        <button
          onClick={() => {
            setShowProfileMenu(false)
            setShowSettings(true)
          }}
        >
          Settings
        </button>

        <button
          onClick={async () => {
            setShowProfileMenu(false)
            const { error } = await supabase.auth.signOut()
            if (error) {
              setNotice('Could not sign out. Please try again.')
            }
          }}
        >
          Sign out
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => {
            setShowProfileMenu(false)
            openSignInScreen()
          }}
        >
          Sign in / Create account
        </button>
        <a
          className="profile-menu-link"
          href="https://royalcet.ac.in/"
          target="_blank"
          rel="noreferrer"
        >
          Official RCET Website ↗
        </a>
      </>
    )}
  </div>
)}

{isLoggedIn && showNotifications && (
  <section className="notifications-panel" ref={notificationPanelRef} aria-label="Notifications">
    <div className="notifications-panel-header">
      <div>
        <span className="eyebrow">CAMPUS UPDATES</span>
        <h3>Notifications</h3>
        <p>{unreadNotificationCount === 0 ? 'You are all caught up.' : `${unreadNotificationCount} unread notification${unreadNotificationCount === 1 ? '' : 's'}`}</p>
      </div>
      <div className="notifications-panel-actions">
        <button type="button" title="Refresh notifications" aria-label="Refresh notifications" onClick={() => void loadNotifications()} disabled={notificationsLoading}>↻</button>
        <button type="button" title="Close notifications" aria-label="Close notifications" onClick={() => setShowNotifications(false)}>✕</button>
      </div>
    </div>

    {unreadNotificationCount > 0 && (
      <button type="button" className="notifications-mark-all" onClick={() => void markAllNotificationsRead()}>Mark all as read</button>
    )}

    {notificationsLoading ? (
      <div className="notifications-empty">Loading notifications…</div>
    ) : notifications.length === 0 ? (
      <div className="notifications-empty">
        <span>🔔</span>
        <strong>No notifications yet</strong>
        <p>Claim updates will show up here.</p>
      </div>
    ) : (
      <div className="notifications-list">
        {notifications.map((notification) => (
          <article className={`notification-row ${notification.is_read ? '' : 'unread'}`} key={notification.id}>
            <span className="notification-dot" aria-hidden="true" />
            <div className="notification-row-content">
              <p>{notification.message}</p>
              <time dateTime={notification.created_at}>{new Date(notification.created_at).toLocaleString()}</time>
              {!notification.is_read && (
                <button type="button" className="notification-mark-one" onClick={() => void markNotificationRead(notification.id)}>Mark as read</button>
              )}
            </div>
          </article>
        ))}
      </div>
    )}
  </section>
)}
   
      
      </header>
      )}

      <main>

{showSettings && (
  <div className="settings-overlay" onClick={() => setShowSettings(false)}>
    <section
      className="settings-panel"
      onClick={event => event.stopPropagation()}
    >
      <div className="settings-heading">
        <div>
          <span>YOUR PREFERENCES</span>
          <h2>Settings</h2>
        </div>
        <button
          className="close-button"
          onClick={() => setShowSettings(false)}
          aria-label="Close settings"
        >
          ✕
        </button>
      </div>

      <div className="settings-option">
        <div>
          <strong>Appearance</strong>
          
<p>Customize how RCET Lost &amp; Found looks.</p>

<label className="dark-mode-toggle">
  <span>Dark Mode 🌙</span>
  <input
    type="checkbox"
    checked={darkMode}
    onChange={event => setDarkMode(event.target.checked)}
  />
</label>

        </div>
      </div>

      <p className="settings-note">
        More preferences coming soon.
      </p>
    </section>
  </div>
)}

      {currentPage === 'home' && (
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
  <img
    src="/hero-objects.svg"
    alt=""
    className="hero-object-composition"
  />
</div>

        </section>
      )}

{currentPage === 'home' && (
  <section className="stats">
          <div>
            <strong>{items.length}</strong>
            <span>Total listings</span>
          </div>
          <div>
            <strong>{items.filter(item => item.status === 'Lost').length}</strong>
            <span>Items reported lost</span>
          </div>
          <div>
            <strong>{items.filter(item => item.status === 'Found').length}</strong>
            <span>Active found items</span>
          </div>
        </section>
)}
        {currentPage === 'claims' && (
  <section className="activity-content">
  <div className="activity-topbar">
  <button
    className="activity-back"
    onClick={() => setCurrentPage('home')}
  >
    ← Back to Home
  </button>

 
</div>
    <div className="activity-heading">
      <div>
      <span className="activity-kicker">YOUR ACTIVITY</span>
        <h2>My Claims</h2>
        <p>Track the status of items you've tried to claim.</p>
      </div>
      <button
        type="button"
        className="close-button"
        onClick={() => setCurrentPage('home')}
      >
        ✕
      </button>
    </div>

    {myClaims.length === 0 ? (
      <div className="empty-state">
        <span>📋</span>
        <h3>No claims yet</h3>
        <p>Claims you submit will appear here.</p>
      </div>
    ) : (
      <div className="my-claims-list">
        {myClaims.map(claim => {
          const item = items.find(
            item => String(item.id) === String(claim.item_id)
          )

          return (
            <article className="activity-card" key={claim.id}>
              <div>
                <h3>{item?.name ?? 'Item details unavailable'}</h3>
                <p>
                  Submitted {new Date(claim.created_at).toLocaleDateString()}
                </p>
              </div>
              <span className={`claim-status ${claim.status}`}>
                {claim.status}
              </span>
            </article>
          )
        })}
      </div>
    )}
  </section>
)}

{currentPage === 'received-claims' && (
  <section className="activity-content received-claims-page">
    <div className="activity-topbar">
      <button className="activity-back" type="button" onClick={() => setCurrentPage('home')}>
        ← Back to Home
      </button>
      <button
        className="activity-back"
        type="button"
        onClick={() => void loadIncomingClaims()}
        disabled={loadingIncomingClaims}
      >
        {loadingIncomingClaims ? 'Refreshing…' : '↻ Refresh'}
      </button>
    </div>

    <div className="activity-heading">
      <div>
        <span className="activity-kicker">REPORTER TOOLS</span>
        <h2>Claims on My Items</h2>
        <p>Review claims for found items you reported, including closed claims on returned items.</p>
      </div>
      <button type="button" className="close-button" onClick={() => setCurrentPage('home')} aria-label="Close claims review">
        ✕
      </button>
    </div>

    {loadingIncomingClaims ? (
      <div className="activity-empty">
        <h3>Loading incoming claims…</h3>
        <p>Checking claims on your found items.</p>
      </div>
    ) : incomingClaims.length === 0 ? (
      <div className="activity-empty">
        <span>📬</span>
        <h3>No incoming claims yet</h3>
        <p>Claims submitted for found items you report will appear here.</p>
      </div>
    ) : (
      <div className="received-claims-list">
        {incomingClaims.map((claim) => (
          <article className="activity-card received-claim-card" key={claim.id}>
            <div className="received-claim-details">
              <span className="eyebrow">ITEM CLAIMED</span>
              <h3>{claim.item_title}</h3>
              <p><strong>Claimant:</strong> {claim.claimant_name || 'Not provided'}</p>
              <p><strong>Contact:</strong> {claim.claimant_contact || 'Not provided'}</p>
              <p><strong>Proof of ownership:</strong> {claim.proof_description || 'Not provided'}</p>
              <p><strong>Submitted:</strong> {new Date(claim.created_at).toLocaleString()}</p>
            </div>
            <div className="received-claim-actions">
              <span className={`claim-status ${claim.status.toLowerCase()}`}>
                {claim.status}
              </span>
              {claim.status.toLowerCase() === 'pending' && (
                <div className="review-buttons">
                  <button
                    type="button"
                    className="review-approve"
                    onClick={() => void reviewClaimStatus(claim, 'approved')}
                    disabled={reviewingClaimId !== null}
                  >
                    {String(reviewingClaimId) === String(claim.id) ? 'Saving…' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    className="review-reject"
                    onClick={() => void reviewClaimStatus(claim, 'rejected')}
                    disabled={reviewingClaimId !== null}
                  >
                    {String(reviewingClaimId) === String(claim.id) ? 'Saving…' : 'Reject'}
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    )}
  </section>
)}

{currentPage === 'home' && showForm && (
          <section className="report-panel">
            <div className="section-heading">
              <div>
                <span className="eyebrow">HELP THE COMMUNITY</span>
                <h2>Report an item</h2>
              </div>
              <button className="close-button" onClick={closeReportForm} type="button" aria-label="Close report form">✕</button>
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
    ref={photoInputRef}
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

              <button className="post-button" type="submit" disabled={saving}>
                {saving ? 'Saving report…' : 'Submit report'}
              </button>
              <p className="form-note">Reports are saved to the community board.</p>
            </form>
          </section>
        )}

        {notice && (
          <div className="notice" role="status">
            {notice}
            <button onClick={() => setNotice('')}>Dismiss</button>
          </div>
        )}

        {currentPage === 'home' && (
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
            {(['All', 'Lost', 'Found', 'Returned'] as const).map(value => (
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
            {visibleItems.map((item, index) => (
              <article className="item-card" key={item.id}>
                <div className={`item-visual visual-${index % 4}`}>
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
                  {isLoggedIn ? (
                    <>
                      <p>{item.description}</p>
                      <p>📍 {item.location}</p>
                    </>
                  ) : (
                    <p className="item-access-note">Sign in to view description and location.</p>
                  )}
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
        )}
        {currentPage === 'home' && selectedItem && (
  <div className="modal-overlay" onClick={closeItemModal}>
    <div className="modal-card" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="modal-close"
        onClick={closeItemModal}
      >
        ✕
      </button>

      {!isLoggedIn ? (
        <div className="signin-gate">
          <span className="eyebrow">MEMBER ACCESS</span>
          <h2>Sign in to view item details</h2>
          <p>
            Sign in or create a free account to view the full description and location,
            and to claim found items.
          </p>
          <button
            type="button"
            className="post-button"
            onClick={openSignInScreen}
          >
            Sign in / Create account →
          </button>
          <button
            type="button"
            className="filter"
            onClick={closeItemModal}
          >
            Maybe later
          </button>
        </div>
      ) : (
        <>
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

{isLoggedIn && selectedItem.status === 'Found' && selectedItem.reported_by === currentUserId && (
  <button
    type="button"
    className="return-item-button"
    onClick={() => void markItemReturned(selectedItem)}
    disabled={returningItemId !== null}
  >
    {String(returningItemId) === String(selectedItem.id) ? 'Updating item…' : '✓ Mark as Returned'}
  </button>
)}

{selectedItem.status === 'Returned' && (
  <p className="returned-notice">✓ This item has been marked as returned. New claims are closed.</p>
)}

{selectedItem.status === 'Found' && !showClaimForm && (
  <button
    className="claim-button"
    onClick={() => {
      resetClaimForm()
      setNotice('')
      setShowClaimForm(true)
    }}
  >
    Claim this item →
  </button>
)}
{showClaimForm && (
  <form
    className="claim-form"
    onSubmit={(event) => {
      event.preventDefault()
      void submitClaim()
    }}
  >
    <h3>Claim this item</h3>
    <p>Tell us how we can verify this item belongs to you.</p>

    <label htmlFor="claim-name">Your name</label>
    <input
      id="claim-name"
      value={claimName}
      onChange={(e) => setClaimName(e.target.value)}
      placeholder="Enter your full name"
      required
    />

    <label htmlFor="claim-contact">Contact details</label>
    <input
      id="claim-contact"
      value={claimContact}
      onChange={(e) => setClaimContact(e.target.value)}
      placeholder="Email or phone number"
      required
    />

    <label htmlFor="claim-proof">Proof of ownership</label>
    <textarea
      id="claim-proof"
      value={claimProof}
      onChange={(e) => setClaimProof(e.target.value)}
      placeholder="Describe a detail that helps verify it's yours"
      required
    />

    <button type="submit" disabled={submittingClaim}>
      {submittingClaim ? 'Submitting…' : 'Continue →'}
    </button>

    <button type="button" onClick={closeClaimForm} disabled={submittingClaim}>
      Cancel
    </button>
  </form>
)}

<p>Category: {selectedItem.category}</p>
        </>
      )}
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
        <span>Student project · RCET Lost &amp; Found</span>
      </footer>
    </div>
  )
}


export default App