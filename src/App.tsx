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
  createdAt?: string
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
    createdAt: row.created_at ?? '',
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
  const [showFilters, setShowFilters] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [locationFilter, setLocationFilter] = useState('')
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest')
const [defaultFilter, setDefaultFilter] = useState<
'All' | 'Lost' | 'Found' | 'Returned'
>(() => {
try {
  const saved = window.localStorage.getItem('rcet-default-filter')
  if (
    saved === 'All' ||
    saved === 'Lost' ||
    saved === 'Found' ||
    saved === 'Returned'
  ) {
    return saved
  }
 } catch {
  // Use the default if local storage is unavailable.
}

return 'All'
})

const [filter, setFilter] = useState<
'All' | 'Lost' | 'Found' | 'Returned'
>(defaultFilter)

const [reduceAnimations, setReduceAnimations] = useState(() => {
try {
  return window.localStorage.getItem('rcet-reduce-animations') === 'true'
} catch {
  return false
}
})

const [showFeedbackForm, setShowFeedbackForm] = useState(false)
const [feedbackType, setFeedbackType] = useState<
  'Suggestion' | 'Bug report' | 'Other'
>('Suggestion')
const [feedbackMessage, setFeedbackMessage] = useState('')
const [feedbackSubmitting, setFeedbackSubmitting] = useState(false)
const [feedbackStatus, setFeedbackStatus] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [location, setLocation] = useState('')
  const [reportContact, setReportContact] = useState('')
  const [status, setStatus] = useState<'Lost' | 'Found'>('Lost')
  const [category, setCategory] = useState('Electronics')
  const [notice, setNotice] = useState('')
  const photoInputRef = useRef<HTMLInputElement | null>(null)

  // Claims and item-detail modal
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)

const [reporterContact, setReporterContact] = useState<{
  itemId: string
  value: string
} | null>(null)

const [loadingReporterContactItemId, setLoadingReporterContactItemId] =
  useState<string | null>(null)

const [contactLookupMessage, setContactLookupMessage] = useState('')

  const [fullScreenPhoto, setFullScreenPhoto] = useState<{
    url: string
    alt: string
  } | null>(null)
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
     
      // Guests receive only public listing fields.
      // Signed-in users can load the full record.
      const result = isLoggedIn
        ? await supabase
            .from('items')
            .select('*')
            .order('created_at', { ascending: false })
        : await supabase
            .from('items')
            .select('id, title, category, status, created_at, photo_url')
            .order('created_at', { ascending: false})

      const { data, error } = result

      if (cancelled) return
      if (error) {
        console.error('Could not load items:', error.message)
        setNotice('Could not load recent items. Please refresh and try again.')
        return
      }

      const mappedItems = (data ?? []).map((row) => mapItemRow(row as unknown as ItemRow))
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
    if (!showForm) return

    document.getElementById('report-panel')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [showForm])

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

  useEffect(() => {
    if (!fullScreenPhoto) return

    const handlePhotoEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFullScreenPhoto(null)
      }
    }

    window.addEventListener('keydown', handlePhotoEscape)

    return () => {
      window.removeEventListener('keydown', handlePhotoEscape)
    }
  }, [fullScreenPhoto])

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
  const modalIsOpen = Boolean(selectedItem || fullScreenPhoto)

  if (!modalIsOpen) return

  const previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'

  return () => {
    document.body.style.overflow = previousOverflow
  }
}, [selectedItem, fullScreenPhoto])


  // Save the preferred item filter.
  useEffect(() => {
    try {
      window.localStorage.setItem('rcet-default-filter', defaultFilter)
    } catch {
      console.warn('Could not save the default item filter.')
    }
  }, [defaultFilter])

  // Save the reduced-animation preference.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        'rcet-reduce-animations',
        String(reduceAnimations),
      )
    } catch {
      console.warn('Could not save the animation preference.')
    }
  }, [reduceAnimations])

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
    setReportContact('')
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

  async function handleSubmitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
  
    if (feedbackSubmitting) return
  
    const message = feedbackMessage.trim()
  
    if (message.length < 5 || message.length > 2000) {
      setFeedbackStatus('Feedback must be between 5 and 2000 characters.')
      return
    }
  
    setFeedbackSubmitting(true)
    setFeedbackStatus('')
  
    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser()
  
      if (userError || !userData.user) {
        setFeedbackStatus('Please sign in before submitting feedback.')
        return
      }
  
      const { error } = await supabase
        .from('feedback')
        .insert({
          user_id: userData.user.id,
          feedback_type: feedbackType,
          message,
        })
  
      if (error) throw error
  
      setFeedbackMessage('')
      setFeedbackType('Suggestion')
      setShowFeedbackForm(false)
      setFeedbackStatus('Thanks! Your feedback was submitted successfully.')
    } catch (error) {
      console.error('Feedback submission failed:', error)
      setFeedbackStatus('Could not submit feedback. Please try again.')
    } finally {
      setFeedbackSubmitting(false)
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
    
      const message = error instanceof Error ? error.message : ''
    
      if (message.includes('one_approved_claim_per_item_idx')) {
        setNotice('This item already has an approved claim. Only one claimant can be approved per item.')
      } else {
        setNotice('We couldn’t update this claim. Please refresh and try again.')
      }
    } finally {
      setReviewingClaimId(null)
    }
  }

  async function loadReporterContact(item: Item) {
    if (!isLoggedIn) {
      openSignInScreen()
      return
    }
  
    const itemId = String(item.id)
  
    setLoadingReporterContactItemId(itemId)
    setContactLookupMessage('')
    setReporterContact(null)
  
    try {
      const { data, error } = await supabase
        .from('item_contacts')
        .select('contact_value')
        .eq('item_id', item.id)
        .maybeSingle()
  
      if (error) throw error
  
      if (!data?.contact_value) {
        setContactLookupMessage(
          'The reporter has not added contact details for this listing yet.',
        )
        return
      }
  
      setReporterContact({
        itemId,
        value: data.contact_value,
      })
    } catch (error) {
      console.error('Could not load reporter contact:', error)
      setContactLookupMessage(
        'Could not load contact details. Please try again.',
      )
    } finally {
      setLoadingReporterContactItemId(null)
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

      
      
let contactSaved = true

if (status === 'Lost') {
  const contactValue = reportContact.trim()

  const { data: userData, error: userError } =
    await supabase.auth.getUser()

  if (userError || !userData.user) {
    contactSaved = false
    console.error('Could not identify reporter:', userError)
  } else {
    const { error: contactError } = await supabase
      .from('item_contacts')
      .insert({
        item_id: data.id,
        user_id: userData.user.id,
        contact_value: contactValue,
      })

    if (contactError) {
      contactSaved = false
      console.error('Could not save reporter contact:', contactError.message)
    }
  }
}

      const newItem = mapItemRow(data as ItemRow)
      setItems((currentItems) => [
        newItem,
        ...currentItems.filter((item) => String(item.id) !== String(newItem.id)),
      ])
      resetReportForm()
      setShowForm(false)
      
setNotice(
  status === 'Lost' && !contactSaved
    ? 'Report saved, but contact details could not be saved. Please ask the campus team to help add them.'
    : 'Report saved successfully!'
)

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

  const availableCategories = Array.from(
    new Set(
      items
        .map((item) => item.category.trim())
        .filter((value) => value.length > 0),
    ),
  ).sort((a, b) => a.localeCompare(b))

  const activeFilterCount = [
    categoryFilter !== 'All',
    locationFilter.trim().length > 0,
    sortOrder !== 'newest',
  ].filter(Boolean).length

  const visibleItems = items
    .filter((item) => {
      const matchesStatus = filter === 'All' || item.status === filter
      const searchableText = `${item.name} ${item.description} ${item.location} ${item.category}`
        .toLowerCase()
      const matchesSearch = searchableText.includes(search.trim().toLowerCase())
      const matchesCategory =
        categoryFilter === 'All' || item.category.toLowerCase() === categoryFilter.toLowerCase()
      const matchesLocation = item.location
        .toLowerCase()
        .includes(locationFilter.trim().toLowerCase())

      return matchesStatus && matchesSearch && matchesCategory && matchesLocation
    })
    .sort((a, b) => {
      const parsedA = Date.parse(a.createdAt ?? '')
      const parsedB = Date.parse(b.createdAt ?? '')
      const timeA = Number.isFinite(parsedA) ? parsedA : 0
      const timeB = Number.isFinite(parsedB) ? parsedB : 0
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB
    })

  if (!sessionChecked) {
    return <div className="app-shell">Loading RCET Lost &amp; Found...</div>
  }

  if (showAuthScreen && !isLoggedIn) {
    return (
      <div className={`app-shell ${darkMode ? 'dark-mode' : ''} ${reduceAnimations ? 'reduce-animations' : ''}`}>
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
    <div className={`app-shell ${darkMode ? 'dark-mode' : ''} ${reduceAnimations ? 'reduce-animations' : ''}`}>
      {currentPage === 'home' && (
  <header className="topbar">
        <a className="brand" href="#" onClick={event => event.preventDefault()}>
        <img src="/rcet-logo.png" alt="RCET logo" className="brand-logo" />
          <span>
            RCET <span className="brand-accent">Lost &amp; Found</span>
            <small>CAMPUS COMMUNITY</small>
          </span>
        </a>

        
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

      

      <div className="settings-option appearance-setting">
  <span className="appearance-section-title">Appearance</span>

  <div className="appearance-setting-row">
    <strong className="appearance-title">Dark mode</strong>

    <label className="dark-mode-toggle">
      <input
        type="checkbox"
        role="switch"
        aria-label="Dark mode"
        checked={darkMode}
        onChange={event => setDarkMode(event.target.checked)}
      />

      <span className="appearance-switch-track" aria-hidden="true">
        <span className="appearance-switch-thumb" />
      </span>
    </label>
  </div>
</div>

<div className="settings-option experience-setting">
  <span className="appearance-section-title">Experience</span>

  <div className="experience-setting-row">
    <div className="experience-setting-copy">
      <strong>Reduce animations</strong>
    </div>

    <label className="dark-mode-toggle">
      <input
        type="checkbox"
        role="switch"
        aria-label="Reduce animations"
        checked={reduceAnimations}
        onChange={event => setReduceAnimations(event.target.checked)}
      />
      <span className="appearance-switch-track" aria-hidden="true">
        <span className="appearance-switch-thumb" />
      </span>
    </label>
  </div>

  <div className="experience-setting-row filter-setting-row">
    <label className="experience-setting-copy" htmlFor="default-item-filter">
      <strong>Default item filter</strong>
    </label>

    <select
      id="default-item-filter"
      className="default-filter-select"
      value={defaultFilter}
      onChange={event => {
        const nextFilter = event.target.value as
          'All' | 'Lost' | 'Found' | 'Returned'

        setDefaultFilter(nextFilter)
        setFilter(nextFilter)
      }}
    >
      <option value="All">All items</option>
      <option value="Lost">Lost</option>
      <option value="Found">Found</option>
      <option value="Returned">Returned</option>
    </select>
  </div>
</div>

<div className="settings-option feedback-setting">
  <div className="feedback-heading-row">
    <div>
      <span className="appearance-section-title">Feedback</span>
      <p>Help us improve RCET Lost &amp; Found.</p>
    </div>

    <button
      type="button"
      className="feedback-open-button"
      onClick={() => {
        setShowFeedbackForm(current => !current)
        setFeedbackStatus('')
      }}
    >
      {showFeedbackForm ? 'Cancel' : 'Send feedback'}
    </button>
  </div>

  {feedbackStatus && (
    <p className="feedback-status" role="status">
      {feedbackStatus}
    </p>
  )}

  {showFeedbackForm && (
    <form
      className="feedback-form"
      onSubmit={handleSubmitFeedback}
    >
      <label htmlFor="feedback-type">Feedback type</label>

      <select
        id="feedback-type"
        value={feedbackType}
        onChange={event =>
          setFeedbackType(
            event.target.value as 'Suggestion' | 'Bug report' | 'Other'
          )
        }
      >
        <option value="Suggestion">Suggestion</option>
        <option value="Bug report">Bug report</option>
        <option value="Other">Other</option>
      </select>

      <label htmlFor="feedback-message">Your feedback</label>

      <textarea
        id="feedback-message"
        value={feedbackMessage}
        onChange={event => setFeedbackMessage(event.target.value)}
        placeholder="Tell us what we could improve..."
        minLength={5}
        maxLength={2000}
        rows={4}
        required
      />

      <div className="feedback-form-footer">
        <span>{feedbackMessage.length}/2000</span>

        <button
          type="submit"
          className="feedback-submit-button"
          disabled={feedbackSubmitting}
        >
          {feedbackSubmitting ? 'Submitting…' : 'Submit feedback'}
        </button>
      </div>
    </form>
  )}
</div>



     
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
            
<div className="hero-actions">
  <button
    type="button"
    className="hero-button hero-report-button"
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
    {!isLoggedIn
      ? 'Sign in to report'
      : showForm
        ? 'Close report form'
        : '+ Report an item'}
  </button>

  <button
    type="button"
    className="hero-button hero-explore-button"
    onClick={() => {
      setFilter('Found')
      document.getElementById('items')?.scrollIntoView({
        behavior: 'smooth',
      })
    }}
  >
    Explore found items →
  </button>
</div>
</div>

          

         

         
<div className="hero-art" aria-hidden="true">
  <div className="hero-orbit hero-orbit-one" />

  {/* 1. Floating keys */}
  <div className="hero-symbol hero-keys">
    <svg viewBox="0 0 100 100" width="100%" fill="none">
      <defs>
        <linearGradient id="keyMetal" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F8FAFF" />
          <stop offset="1" stopColor="#91A5C8" />
        </linearGradient>
        <linearGradient id="keyGold" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFE9A0" />
          <stop offset="1" stopColor="#C18B28" />
        </linearGradient>
      </defs>
      <g transform="rotate(-25 50 50)">
        <circle cx="35" cy="25" r="16" stroke="url(#keyMetal)" strokeWidth="9" />
        <circle cx="35" cy="25" r="7" stroke="#D6E1F3" strokeWidth="3" />
        <path d="M44 36 L72 65 L64 73 L57 66 L50 73 L43 66 L51 57 L39 45"
          stroke="url(#keyMetal)" strokeWidth="9" strokeLinecap="round"
          strokeLinejoin="round" />
        <circle cx="45" cy="34" r="4" fill="#FFFFFF" />
        <circle cx="23" cy="14" r="3" fill="#FFFFFF" opacity=".9" />
        <path d="M55 46 L63 38 L69 44 L61 52"
          fill="url(#keyGold)" />
        <path d="M69 60 L78 69 L70 77 L62 69 Z"
          fill="url(#keyGold)" />
      </g>
    </svg>
  </div>

  {/* 2. Glossy campus backpack */}
  <div className="hero-symbol hero-backpack">
    <svg viewBox="0 0 120 130" width="100%" fill="none">
      <defs>
        <linearGradient id="bagBody" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#C8BCFF" />
          <stop offset=".5" stopColor="#7868D7" />
          <stop offset="1" stopColor="#493B9D" />
        </linearGradient>
        <linearGradient id="bagPocket" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#F0ECFF" />
          <stop offset="1" stopColor="#AAA0EF" />
        </linearGradient>
      </defs>
      <path d="M36 34 C25 38 19 50 18 66 L14 98
        Q13 109 24 112 L88 117 Q101 116 102 103
        L101 57 Q99 35 79 28 L36 34Z"
        fill="#403484" opacity=".65" />
      <path d="M43 30 C43 9 82 8 82 33"
        stroke="#9F91EB" strokeWidth="10" strokeLinecap="round" />
      <path d="M34 39 C39 27 79 23 88 40
        L100 86 Q103 105 88 109 L28 103
        Q15 101 20 84 L25 54 Q27 44 34 39Z"
        fill="url(#bagBody)" stroke="#D8D0FF" strokeWidth="2.5" />
      <path d="M34 45 Q56 34 82 44 L88 67
        Q60 78 29 65Z" fill="#A89BEF" />
      <path d="M31 69 Q58 80 88 70 L91 91
        Q90 100 80 101 L35 97 Q27 96 29 86Z"
        fill="url(#bagPocket)" stroke="#D4CDFF" strokeWidth="2" />
      <path d="M35 76 Q59 83 85 77"
        stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <path d="M48 82 L48 91" stroke="#6353B6" strokeWidth="4"
        strokeLinecap="round" />
      <rect x="22" y="49" width="7" height="25" rx="3.5"
        fill="#E2DDFF" />
      <path d="M41 42 L47 39" stroke="#FFFFFF" strokeWidth="3"
        strokeLinecap="round" opacity=".8" />
    </svg>
  </div>

  {/* 3. Floating headphones */}
  <div className="hero-symbol hero-headphones">
    <svg viewBox="0 0 110 100" width="100%" fill="none">
      <defs>
        <linearGradient id="headband" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F7FAFF" />
          <stop offset=".55" stopColor="#B9C8E5" />
          <stop offset="1" stopColor="#647CA9" />
        </linearGradient>
        <linearGradient id="earCup" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#9EAFE0" />
        </linearGradient>
      </defs>
      <path d="M20 56 V44 C20 4 90 4 90 44 V56"
        stroke="url(#headband)" strokeWidth="13" strokeLinecap="round" />
      <path d="M27 34 C38 11 72 11 83 34"
        stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round"
        opacity=".8" />
      <rect x="12" y="43" width="27" height="43" rx="12"
        fill="url(#earCup)" stroke="#E8EEFF" strokeWidth="2" />
      <rect x="71" y="43" width="27" height="43" rx="12"
        fill="url(#earCup)" stroke="#E8EEFF" strokeWidth="2" />
      <rect x="20" y="51" width="12" height="27" rx="6"
        fill="#566FAE" />
      <rect x="79" y="51" width="12" height="27" rx="6"
        fill="#566FAE" />
      <path d="M18 49 L18 65" stroke="#FFFFFF" strokeWidth="2"
        strokeLinecap="round" opacity=".8" />
      <path d="M78 49 L78 65" stroke="#FFFFFF" strokeWidth="2"
        strokeLinecap="round" opacity=".8" />
    </svg>
  </div>

  {/* 4. Angled smartphone */}
  <div className="hero-symbol hero-phone">
    <svg viewBox="0 0 100 130" width="100%" fill="none">
      <defs>
        <linearGradient id="phoneFrame" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#EAF1FF" />
          <stop offset=".5" stopColor="#697CA6" />
          <stop offset="1" stopColor="#343F5C" />
        </linearGradient>
        <linearGradient id="phoneScreen" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#303C57" />
          <stop offset="1" stopColor="#111827" />
        </linearGradient>
      </defs>
      <g transform="rotate(23 50 65)">
        <rect x="16" y="5" width="68" height="120" rx="12"
          fill="url(#phoneFrame)" stroke="#F1F5FF" strokeWidth="2" />
        <rect x="21" y="10" width="58" height="110" rx="9"
          fill="url(#phoneScreen)" />
        <rect x="39" y="14" width="22" height="4" rx="2"
          fill="#66738F" />
        <path d="M25 27 L72 27 L72 63 L25 95Z"
          fill="#536B9B" opacity=".35" />
        <path d="M26 80 L69 40" stroke="#91B9FF" strokeWidth="2"
          opacity=".45" />
        <circle cx="50" cy="111" r="3" fill="#94A3C6" />
        <path d="M27 32 L43 32" stroke="#FFFFFF" strokeWidth="2"
          strokeLinecap="round" opacity=".5" />
      </g>
    </svg>
  </div>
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
          <section className="report-panel" id="report-panel">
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

{status === 'Lost' && (
  <label htmlFor="report-contact">
    Your contact (phone or email)
    <input
      id="report-contact"
      type="text"
      value={reportContact}
      onChange={event => setReportContact(event.target.value)}
      placeholder="e.g. 9876543210 or you@example.com"
      maxLength={254}
      autoComplete="email"
      required
    />
    <small>
      Shared with signed-in users viewing your lost-item report.
    </small>
  </label>
)}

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
          
<div className="section-heading listings-heading">
  <div>
    <span className="eyebrow">THE COMMUNITY BOARD</span>
    <h2>Recent items</h2>
    <p>Every item is a chance to make someone's day.</p>
  </div>

  <div className="listings-heading-actions">
    <span className="listing-count">
      {visibleItems.length} items
    </span>

    <button
      type="button"
      className="listing-report-button"
      onClick={() => {
        if (!isLoggedIn) {
          openSignInScreen()
          return
        }

        if (showForm) {
          document.getElementById('report-panel')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          })
        } else {
          setShowForm(true)
        }
      }}
    >
      + Report an item
    </button>
  </div>
</div>


<div className="search-toolbar">
            <div className="search-box">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Search items"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search items, descriptions or locations..."
              />
            </div>

            <button
              type="button"
              className={`advanced-filter-button ${showFilters ? 'active' : ''}`}
              aria-expanded={showFilters}
              aria-controls="item-filter-panel"
              onClick={() => setShowFilters((open) => !open)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
                <circle cx="9" cy="6" r="2" fill="currentColor" />
                <circle cx="15" cy="12" r="2" fill="currentColor" />
                <circle cx="10" cy="18" r="2" fill="currentColor" />
              </svg>
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="advanced-filter-count">{activeFilterCount}</span>
              )}
            </button>
          </div>

          {showFilters && (
            <div className="advanced-filters" id="item-filter-panel">
              <label className="advanced-filter-field">
                <span>Category</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                >
                  <option value="All">All categories</option>
                  {availableCategories.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>

              <label className="advanced-filter-field">
                <span>Campus location</span>
                <input
                  value={locationFilter}
                  onChange={(event) => setLocationFilter(event.target.value)}
                  placeholder="e.g. Library, CSE lab"
                />
              </label>

              <label className="advanced-filter-field">
                <span>Sort by</span>
                <select
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value as 'newest' | 'oldest')}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>

              <button
                type="button"
                className="clear-filter-button"
                onClick={() => {
                  setSearch('')
                  setFilter('All')
                  setCategoryFilter('All')
                  setLocationFilter('')
                  setSortOrder('newest')
                }}
              >
                Clear all
              </button>
            </div>
          )}

          <div className="filters">
            {(['All', 'Lost', 'Found', 'Returned'] as const).map((value) => (
              <button
                key={value}
                type="button"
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
    role="button"
    tabIndex={0}
    title="View full-size photo"
    onClick={() => {
      if (item.photo_url) {
        setFullScreenPhoto({
          url: item.photo_url,
          alt: item.name,
        })
      }
    }}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        if (item.photo_url) {
          setFullScreenPhoto({
            url: item.photo_url,
            alt: item.name,
          })
        }
      }
    }}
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
          role="button"
tabIndex={0}
title="View full-size photo"
onClick={() => {
  if (selectedItem.photo_url) {
    setFullScreenPhoto({
      url: selectedItem.photo_url,
      alt: selectedItem.name,
    })
  }
}}
onKeyDown={event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (selectedItem.photo_url) {
      setFullScreenPhoto({
        url: selectedItem.photo_url,
        alt: selectedItem.name,
      })
    }
  }
}}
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

  {isLoggedIn &&
  selectedItem.status === 'Lost' &&
  selectedItem.reported_by !== currentUserId && (
    <div className="reporter-contact-section">
      <h3>Found this item?</h3>
      <p>Contact the student who reported it lost.</p>

      {reporterContact?.itemId === String(selectedItem.id) ? (
        <div className="reporter-contact-result">
          <p>{reporterContact.value}</p>

          <a
            className="contact-reporter-button"
            href={
              /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterContact.value)
                ? `mailto:${reporterContact.value}`
                : `tel:${reporterContact.value.replace(/[^\d+]/g, '')}`
            }
          >
            {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterContact.value)
              ? 'Email reporter →'
              : 'Call reporter →'}
          </a>
        </div>
      ) : (
        <button
          type="button"
          className="contact-reporter-button"
          onClick={() => void loadReporterContact(selectedItem)}
          disabled={
            loadingReporterContactItemId === String(selectedItem.id)
          }
        >
          {loadingReporterContactItemId === String(selectedItem.id)
            ? 'Loading contact…'
            : 'Contact reporter →'}
        </button>
      )}

      {contactLookupMessage && (
        <p className="contact-lookup-message" role="status">
          {contactLookupMessage}
        </p>
      )}
    </div>
)}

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

{fullScreenPhoto && (
  <div
    className="photo-viewer-overlay"
    role="dialog"
    aria-modal="true"
    aria-label={`Full-size photo: ${fullScreenPhoto.alt}`}
    onClick={() => setFullScreenPhoto(null)}
  >
    <button
      type="button"
      className="photo-viewer-close"
      aria-label="Close full-size photo"
      onClick={() => setFullScreenPhoto(null)}
    >
      ✕
    </button>

    <img
      className="photo-viewer-image"
      src={fullScreenPhoto.url}
      alt={fullScreenPhoto.alt}
      onClick={event => event.stopPropagation()}
    />

    <p className="photo-viewer-caption">
      {fullScreenPhoto.alt}
    </p>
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