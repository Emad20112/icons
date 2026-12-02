import { ref } from 'vue'

export interface IconifySearchResult {
  icons: string[]
  total: number
  limit: number
  start: number
  collections?: Record<string, { name: string; total?: number; author?: any; license?: any }>
}

export interface SelectedIconDetails {
  prefix: string
  name: string
  fullName: string
  svgUrl: string
  svgCode?: string
  width?: number
  height?: number
  collectionName?: string
}

export function useIconify() {
  const searchQuery = ref('')
  const selectedCollection = ref<string>('lucide')
  const isSearching = ref(false)
  const searchError = ref<string | null>(null)
  const searchResults = ref<string[]>([])
  const totalResults = ref(0)
  const currentOffset = ref(0)
  const pageSize = 48

  const popularCollections = [
    { prefix: 'all', labelKey: 'iconify.all_collections', label: 'All' },
    { prefix: 'lucide', label: 'Lucide' },
    { prefix: 'heroicons', label: 'Heroicons' },
    { prefix: 'tabler', label: 'Tabler' },
    { prefix: 'material-symbols', label: 'Material' },
    { prefix: 'ph', label: 'Phosphor' },
    { prefix: 'ri', label: 'Remix' },
    { prefix: 'bi', label: 'Bootstrap' },
  ]

  const quickSuggestions = ['home', 'user', 'settings', 'search', 'mail', 'shield', 'arrow', 'folder']

  // Modal / Selection State
  const selectedIcon = ref<SelectedIconDetails | null>(null)
  const isModalOpen = ref(false)
  const iconColor = ref('currentColor')
  const iconSize = ref(32)
  const isFetchingSvg = ref(false)

  let searchAbortController: AbortController | null = null
  let debounceTimeout: ReturnType<typeof setTimeout> | null = null

  function triggerDebouncedSearch(delay = 300) {
    if (debounceTimeout) {
      clearTimeout(debounceTimeout)
    }

    debounceTimeout = setTimeout(() => {
      executeSearch(0)
    }, delay)
  }

  async function executeSearch(offset = 0) {
    const trimmedQuery = searchQuery.value ? searchQuery.value.trim() : ''

    if (trimmedQuery.length === 1) {
      return
    }

    if (searchAbortController) {
      searchAbortController.abort()
    }
    searchAbortController = new AbortController()

    isSearching.value = true
    searchError.value = null
    currentOffset.value = offset

    try {
      const params = new URLSearchParams({
        limit: String(pageSize),
        start: String(offset),
      })

      if (trimmedQuery) {
        params.append('query', trimmedQuery)
      }

      if (selectedCollection.value && selectedCollection.value !== 'all') {
        params.append('prefix', selectedCollection.value)
      } else if (!trimmedQuery) {
        // When browsing "All Collections" with an empty search box,
        // query a rich general keyword so the grid stays populated.
        params.append('query', 'home')
      }

      const res = await $fetch<IconifySearchResult>(`/api/v1/iconify/search?${params.toString()}`, {
        signal: searchAbortController.signal,
      })

      if (offset === 0) {
        searchResults.value = res.icons || []
      } else {
        searchResults.value = [...searchResults.value, ...(res.icons || [])]
      }
      totalResults.value = res.total || 0
    } catch (err: any) {
      if (err.name === 'AbortError') return
      console.error('[useIconify] Search failed:', err)
      searchError.value = err?.data?.error?.message || err?.message || 'Failed to load icons'
    } finally {
      isSearching.value = false
    }
  }

  function loadMore() {
    if (isSearching.value || searchResults.value.length >= totalResults.value) return
    const nextOffset = currentOffset.value + pageSize
    executeSearch(nextOffset)
  }

  function setCollection(prefix: string) {
    selectedCollection.value = prefix
    currentOffset.value = 0
    executeSearch(0)
  }

  function applySuggestion(keyword: string) {
    searchQuery.value = keyword
    executeSearch(0)
  }

  async function openIconDetails(fullIconName: string) {
    const parts = fullIconName.split(':')
    if (parts.length !== 2) return

    const [prefix, name] = parts
    const svgUrl = `/api/v1/iconify/${prefix}/${name}/svg`

    selectedIcon.value = {
      prefix,
      name,
      fullName: fullIconName,
      svgUrl,
      svgCode: '',
    }
    isModalOpen.value = true
    isFetchingSvg.value = true

    try {
      const res = await $fetch<any>(svgUrl, { responseType: "text" })
      let svgText = ""
      if (typeof res === "string") {
        svgText = res
      } else if (res && typeof (res as any).text === "function") {
        svgText = await (res as any).text()
      } else if (res !== null && res !== undefined) {
        svgText = String(res)
      }

      if (svgText === "[object Blob]" || svgText.startsWith("[object")) {
        const direct = await fetch(svgUrl)
        svgText = await direct.text()
      }

      if (selectedIcon.value) {
        selectedIcon.value.svgCode = svgText
      }
    } catch (err) {
      console.error('[useIconify] Failed to fetch SVG:', err)
    } finally {
      isFetchingSvg.value = false
    }
  }

  function closeIconDetails() {
    isModalOpen.value = false
    selectedIcon.value = null
  }

  function getDynamicSvgUrl(prefix: string, name: string, color?: string, size?: number): string {
    const params = new URLSearchParams()
    if (color && color !== 'currentColor') params.append('color', color)
    if (size) params.append('size', String(size))
    const qs = params.toString() ? `?${params.toString()}` : ''
    return `/api/v1/iconify/${prefix}/${name}/svg${qs}`
  }

  function downloadSvg(prefix: string, name: string, color?: string, size?: number, customSvgCode?: string) {
    if (customSvgCode && typeof customSvgCode === "string" && customSvgCode.includes("<svg") && !customSvgCode.includes("[object Blob]")) {
      const blob = new Blob([customSvgCode], { type: "image/svg+xml;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${prefix}-${name}.svg`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      return
    }

    const params = new URLSearchParams({ download: "true" })
    if (color && color !== "currentColor") params.append("color", color)
    if (size) params.append("size", String(size))

    const url = `/api/v1/iconify/${prefix}/${name}/svg?${params.toString()}`
    const a = document.createElement("a")
    a.href = url
    a.download = `${prefix}-${name}.svg`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  return {
    searchQuery,
    selectedCollection,
    popularCollections,
    quickSuggestions,
    isSearching,
    searchError,
    searchResults,
    totalResults,
    currentOffset,
    selectedIcon,
    isModalOpen,
    iconColor,
    iconSize,
    isFetchingSvg,
    triggerDebouncedSearch,
    executeSearch,
    loadMore,
    setCollection,
    applySuggestion,
    openIconDetails,
    closeIconDetails,
    getDynamicSvgUrl,
    downloadSvg,
  }
}
