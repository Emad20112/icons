<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIconify } from '../../composables/useIconify'
import { useToast } from '../../composables/useToast'
import { useAuth } from '../../composables/useAuth'
import { useRepositories } from '../../composables/useRepositories'
import Button from '../ui/Button.vue'
import {
  X,
  Copy,
  Download,
  Check,
  Edit3,
  FolderPlus,
  Palette,
  Maximize2,
  Code2,
  Sparkles,
  Loader2,
  Image as ImageIcon,
  CheckCircle2,
  Plus,
  Globe,
  Lock
} from 'lucide-vue-next'

const { t } = useI18n()
const {
  selectedIcon,
  isModalOpen,
  closeIconDetails,
  downloadSvg,
  isFetchingSvg
} = useIconify()

const { success, error } = useToast()
const { user, isAuthenticated } = useAuth()
const { repositories, fetchRepositories, createRepository } = useRepositories()

// Visual Customization States
const customColor = ref('#0f172a')
const customSize = ref(64)
const previewBg = ref<'transparent' | 'light' | 'dark'>('transparent')
const copiedSvg = ref(false)
const copiedName = ref(false)
const copiedComponent = ref(false)
const isExportingPng = ref(false)

// Save to Repository States
const isSavePanelOpen = ref(false)
const selectedRepoId = ref('')
const isSavingToRepo = ref(false)
const isLoadingRepos = ref(false)
const showNewRepoForm = ref(false)
const newRepoName = ref('')
const newRepoVisibility = ref<'PUBLIC' | 'PRIVATE'>('PUBLIC')
const savedSuccess = ref(false)

const popularColors = [
  '#0f172a', // Slate dark
  '#2563eb', // Blue
  '#059669', // Emerald
  '#d97706', // Amber
  '#dc2626', // Red
  '#7c3aed', // Violet
  '#db2777', // Pink
  '#ffffff', // White
]

const sizePresets = [16, 24, 32, 48, 64, 128, 256]

// Reset when new icon is selected
watch(
  () => selectedIcon.value?.fullName,
  () => {
    customColor.value = '#0f172a'
    customSize.value = 64
    copiedSvg.value = false
    copiedName.value = false
    copiedComponent.value = false
    isSavePanelOpen.value = false
    showNewRepoForm.value = false
    savedSuccess.value = false
    newRepoName.value = ''
  }
)

// Clean and safe SVG content with applied colors and dimensions
const sanitizedSvg = computed(() => {
  if (!selectedIcon.value?.svgCode) return ''
  let svg = selectedIcon.value.svgCode

  // Guard against stringified Blob objects
  if (svg === '[object Blob]' || svg.startsWith('[object')) {
    return ''
  }

  // Inject or update color fill/stroke if user chose a non-default color
  if (customColor.value) {
    if (svg.includes('currentColor')) {
      svg = svg.replace(/currentColor/g, customColor.value)
    } else if (!svg.includes('fill=') && !svg.includes('stroke=')) {
      svg = svg.replace('<svg', `<svg fill="${customColor.value}"`)
    }
  }

  return svg
})

// Quick copy functions
async function handleCopySvg() {
  if (!sanitizedSvg.value) return
  try {
    await navigator.clipboard.writeText(sanitizedSvg.value)
    copiedSvg.value = true
    success(t('iconify.svg_copied'))
    setTimeout(() => {
      copiedSvg.value = false
    }, 2000)
  } catch (err) {
    error('Clipboard error')
  }
}

async function handleCopyName() {
  if (!selectedIcon.value) return
  try {
    await navigator.clipboard.writeText(selectedIcon.value.fullName)
    copiedName.value = true
    success(t('iconify.identifier_copied'))
    setTimeout(() => {
      copiedName.value = false
    }, 2000)
  } catch (err) {
    error('Clipboard error')
  }
}

async function handleCopyComponent() {
  if (!selectedIcon.value) return
  const comp = `<Icon name="${selectedIcon.value.fullName}" size="${customSize.value}" color="${customColor.value}" />`
  try {
    await navigator.clipboard.writeText(comp)
    copiedComponent.value = true
    success(t('iconify.component_copied'))
    setTimeout(() => {
      copiedComponent.value = false
    }, 2000)
  } catch (err) {
    error('Clipboard error')
  }
}

function handleDownloadSvg() {
  if (!selectedIcon.value) return
  downloadSvg(
    selectedIcon.value.prefix,
    selectedIcon.value.name,
    customColor.value,
    customSize.value,
    sanitizedSvg.value
  )
}

// Client-side instant PNG rasterization with high DPI
async function handleDownloadPng() {
  if (!sanitizedSvg.value || !selectedIcon.value) return
  isExportingPng.value = true

  try {
    const svgBlob = new Blob([sanitizedSvg.value], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()

    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = reject
      img.src = url
    })

    const canvas = document.createElement('canvas')
    const scale = 2 // 2x for sharp retina display
    const renderSize = customSize.value * scale
    canvas.width = renderSize
    canvas.height = renderSize

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')

    ctx.drawImage(img, 0, 0, renderSize, renderSize)
    URL.revokeObjectURL(url)

    const pngUrl = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = pngUrl
    a.download = `${selectedIcon.value.prefix}-${selectedIcon.value.name}-${customSize.value}px.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  } catch (err) {
    console.error('PNG export failed, falling back:', err)
    error('Could not export PNG')
  } finally {
    isExportingPng.value = false
  }
}

async function toggleSavePanel() {
  isSavePanelOpen.value = !isSavePanelOpen.value
  savedSuccess.value = false
  if (isSavePanelOpen.value && isAuthenticated.value && user.value) {
    isLoadingRepos.value = true
    try {
      const list = await fetchRepositories({ ownerId: user.value.id })
      if (list && list.length > 0 && !selectedRepoId.value) {
        selectedRepoId.value = list[0].id
      } else if (!list || list.length === 0) {
        showNewRepoForm.value = true
      }
    } catch {
      // Keep panel interactive even if listing fails
    } finally {
      isLoadingRepos.value = false
    }
  }
}

async function handleSaveToRepository() {
  if (!selectedIcon.value || !selectedRepoId.value) return
  const svgPayload = sanitizedSvg.value || selectedIcon.value.svgCode || ''
  if (!svgPayload.includes('<svg')) {
    error(t('iconify.save_failed'))
    return
  }

  isSavingToRepo.value = true
  try {
    await $fetch('/api/v1/iconify/save', {
      method: 'POST',
      body: {
        prefix: selectedIcon.value.prefix,
        name: selectedIcon.value.name,
        svg: svgPayload,
        repositoryId: selectedRepoId.value
      }
    })
    savedSuccess.value = true
    success(t('iconify.save_success'))
  } catch (err: any) {
    error(
      t('iconify.save_failed'),
      err?.data?.statusMessage || err?.data?.message || err?.statusMessage || err?.message
    )
  } finally {
    isSavingToRepo.value = false
  }
}

async function handleCreateAndSave() {
  if (!selectedIcon.value || !newRepoName.value.trim()) return
  const svgPayload = sanitizedSvg.value || selectedIcon.value.svgCode || ''
  if (!svgPayload.includes('<svg')) {
    error(t('iconify.save_failed'))
    return
  }

  isSavingToRepo.value = true
  try {
    const created = await createRepository({
      name: newRepoName.value.trim(),
      visibility: newRepoVisibility.value
    })
    selectedRepoId.value = created.id
    await $fetch('/api/v1/iconify/save', {
      method: 'POST',
      body: {
        prefix: selectedIcon.value.prefix,
        name: selectedIcon.value.name,
        svg: svgPayload,
        repositoryId: created.id
      }
    })
    newRepoName.value = ''
    showNewRepoForm.value = false
    savedSuccess.value = true
    success(t('iconify.save_success'))
  } catch (err: any) {
    error(
      t('iconify.save_failed'),
      err?.data?.statusMessage || err?.data?.message || err?.statusMessage || err?.message
    )
  } finally {
    isSavingToRepo.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isModalOpen && selectedIcon"
        class="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        :aria-label="selectedIcon.fullName"
        @click.self="closeIconDetails"
      >
        <div
          class="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200"
        >
          <!-- Modal Top Bar -->
          <div
            class="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 shrink-0"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 font-mono shrink-0"
              >
                {{ selectedIcon.prefix }}
              </span>
              <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate font-mono">
                {{ selectedIcon.name }}
              </h2>
              <button
                type="button"
                :title="t('iconify.copy_identifier')"
                class="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                @click="handleCopyName"
              >
                <Check v-if="copiedName" class="h-4 w-4 text-emerald-500" />
                <Copy v-else class="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              :aria-label="t('common.close')"
              class="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              @click="closeIconDetails"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <!-- Modal Studio Body: Responsive Two Columns -->
          <div class="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-100 dark:divide-slate-800">
            <!-- Left Column: Canvas Preview Studio (5 cols) -->
            <div class="md:col-span-5 p-6 flex flex-col items-center justify-between gap-6 bg-slate-50/30 dark:bg-slate-950/20">
              <!-- Background mode selector -->
              <div class="flex items-center justify-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs w-full max-w-[240px]">
                <button
                  type="button"
                  class="flex-1 py-1.5 px-2 rounded-lg font-medium transition-colors"
                  :class="previewBg === 'transparent' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'"
                  @click="previewBg = 'transparent'"
                >
                  {{ t('iconify.bg_transparent') }}
                </button>
                <button
                  type="button"
                  class="flex-1 py-1.5 px-2 rounded-lg font-medium transition-colors"
                  :class="previewBg === 'light' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'"
                  @click="previewBg = 'light'"
                >
                  {{ t('iconify.bg_light') }}
                </button>
                <button
                  type="button"
                  class="flex-1 py-1.5 px-2 rounded-lg font-medium transition-colors"
                  :class="previewBg === 'dark' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'"
                  @click="previewBg = 'dark'"
                >
                  {{ t('iconify.bg_dark') }}
                </button>
              </div>

              <!-- Main Interactive Icon Display -->
              <div
                class="relative w-full aspect-square max-w-[280px] rounded-2xl flex items-center justify-center border border-slate-200 dark:border-slate-800 transition-colors overflow-hidden"
                :class="{
                  'bg-checkerboard bg-white dark:bg-slate-950': previewBg === 'transparent',
                  'bg-white text-slate-900': previewBg === 'light',
                  'bg-slate-950 text-white': previewBg === 'dark'
                }"
              >
                <!-- Loading State -->
                <div v-if="isFetchingSvg" class="flex flex-col items-center gap-2 text-slate-400">
                  <Loader2 class="h-8 w-8 animate-spin text-blue-500" />
                  <span class="text-xs">{{ t('iconify.loading_svg') }}</span>
                </div>

                <!-- Live SVG Display -->
                <div
                  v-else-if="sanitizedSvg"
                  class="transition-all duration-150 flex items-center justify-center p-4 max-w-full max-h-full"
                  :style="{
                    width: `${Math.min(customSize, 220)}px`,
                    height: `${Math.min(customSize, 220)}px`,
                    color: customColor
                  }"
                  v-html="sanitizedSvg"
                />

                <!-- Empty/Fallback -->
                <div v-else class="text-center p-4 text-xs text-slate-400">
                  <ImageIcon class="h-8 w-8 mx-auto mb-1 opacity-50" />
                  {{ t('iconify.preview') }}
                </div>
              </div>

              <!-- Dimensions & Meta Info -->
              <div class="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono">
                  {{ customSize }}×{{ customSize }} px
                </span>
                <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono">
                  SVG Vector
                </span>
              </div>
            </div>

            <!-- Right Column: Customization Controls & Actions (7 cols) -->
            <div class="md:col-span-7 p-6 space-y-6 flex flex-col justify-between">
              <div class="space-y-5">
                <!-- Color Customization -->
                <div class="space-y-2.5">
                  <div class="flex items-center justify-between">
                    <label class="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Palette class="h-3.5 w-3.5 text-blue-500" />
                      {{ t('iconify.color') }}
                    </label>
                    <span class="text-xs font-mono text-slate-500 uppercase">{{ customColor }}</span>
                  </div>

                  <!-- Quick Color Palette & Native Hex Picker -->
                  <div class="flex items-center flex-wrap gap-2">
                    <button
                      v-for="color in popularColors"
                      :key="color"
                      type="button"
                      :aria-label="color"
                      class="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 flex items-center justify-center"
                      :class="customColor.toLowerCase() === color.toLowerCase() ? 'border-blue-500 scale-110 shadow-xs' : 'border-slate-300 dark:border-slate-700'"
                      :style="{ backgroundColor: color }"
                      @click="customColor = color"
                    >
                      <Check
                        v-if="customColor.toLowerCase() === color.toLowerCase()"
                        class="h-3 w-3"
                        :class="color === '#ffffff' ? 'text-slate-900' : 'text-white'"
                      />
                    </button>

                    <!-- Native Color Input -->
                    <label
                      class="relative h-7 w-7 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 flex items-center justify-center cursor-pointer transition-colors"
                      :title="t('iconify.custom_color')"
                    >
                      <input
                        v-model="customColor"
                        type="color"
                        class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                      <Sparkles class="h-3 w-3 text-slate-400" />
                    </label>
                  </div>
                </div>

                <!-- Size Slider & Presets -->
                <div class="space-y-2.5">
                  <div class="flex items-center justify-between">
                    <label class="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Maximize2 class="h-3.5 w-3.5 text-blue-500" />
                      {{ t('iconify.size') }}
                    </label>
                    <span class="text-xs font-mono text-slate-500">{{ customSize }}px</span>
                  </div>

                  <input
                    v-model.number="customSize"
                    type="range"
                    min="16"
                    max="256"
                    step="4"
                    class="w-full accent-blue-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                  />

                  <!-- Size Presets -->
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <button
                      v-for="size in sizePresets"
                      :key="size"
                      type="button"
                      class="px-2 py-0.5 rounded-md text-xs font-mono border transition-colors"
                      :class="customSize === size ? 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 font-semibold' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-400'"
                      @click="customSize = size"
                    >
                      {{ size }}
                    </button>
                  </div>
                </div>

                <!-- Primary Action Buttons: Reliable Downloads -->
                <div class="grid grid-cols-2 gap-3 pt-2">
                  <Button
                    variant="primary"
                    size="md"
                    class="w-full justify-center gap-2"
                    @click="handleDownloadSvg"
                  >
                    <Download class="h-4 w-4" />
                    {{ t('iconify.download_svg') }}
                  </Button>

                  <Button
                    variant="outline"
                    size="md"
                    class="w-full justify-center gap-2"
                    :loading="isExportingPng"
                    @click="handleDownloadPng"
                  >
                    <ImageIcon class="h-4 w-4" />
                    {{ t('iconify.download_png') }}
                  </Button>
                </div>

                <!-- Secondary Copy Code Actions -->
                <div class="grid grid-cols-2 gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    class="justify-center gap-1.5 text-xs border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    @click="handleCopySvg"
                  >
                    <CheckCircle2 v-if="copiedSvg" class="h-3.5 w-3.5 text-emerald-500" />
                    <Code2 v-else class="h-3.5 w-3.5 text-slate-500" />
                    {{ copiedSvg ? t('iconify.svg_copied') : t('iconify.copy_svg') }}
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    class="justify-center gap-1.5 text-xs border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    @click="handleCopyComponent"
                  >
                    <CheckCircle2 v-if="copiedComponent" class="h-3.5 w-3.5 text-emerald-500" />
                    <Sparkles v-else class="h-3.5 w-3.5 text-slate-500" />
                    {{ copiedComponent ? t('iconify.component_copied') : t('iconify.copy_component') }}
                  </Button>
                </div>
              </div>

              <!-- Integration / Save to Repository & Editor Links -->
              <div class="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <NuxtLink
                    :to="`/tools/icon-editor?icon=${encodeURIComponent(selectedIcon.fullName)}`"
                    class="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    @click="closeIconDetails"
                  >
                    <Edit3 class="h-3.5 w-3.5" />
                    {{ t('iconify.open_in_editor') }}
                  </NuxtLink>

                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 font-medium transition-colors"
                    :class="isSavePanelOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
                    @click="toggleSavePanel"
                  >
                    <FolderPlus class="h-3.5 w-3.5" />
                    {{ t('iconify.save_to_repository') }}
                  </button>
                </div>

                <!-- Save to Repository Inline Drawer -->
                <div
                  v-if="isSavePanelOpen"
                  class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-3"
                >
                  <div v-if="!isAuthenticated" class="flex items-center justify-between gap-2">
                    <span class="text-slate-600 dark:text-slate-400">{{ t('iconify.sign_in_to_save') }}</span>
                    <NuxtLink to="/auth/login" @click="closeIconDetails">
                      <Button size="sm" variant="primary">{{ t('header.nav.login') }}</Button>
                    </NuxtLink>
                  </div>

                  <template v-else>
                    <div v-if="isLoadingRepos" class="flex items-center gap-2 text-slate-400 py-1">
                      <Loader2 class="h-3.5 w-3.5 animate-spin" />
                      <span>{{ t('iconify.loading') }}</span>
                    </div>

                    <div v-else-if="!showNewRepoForm" class="space-y-2.5">
                      <div class="flex items-center gap-2">
                        <select
                          v-model="selectedRepoId"
                          class="flex-1 h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="" disabled>{{ t('iconify.select_repository') }}</option>
                          <option v-for="repo in repositories" :key="repo.id" :value="repo.id">
                            {{ repo.name }} ({{ repo.visibility === 'PUBLIC' ? t('iconify.public_repo') : t('iconify.private_repo') }})
                          </option>
                        </select>
                        <Button
                          size="sm"
                          variant="primary"
                          :loading="isSavingToRepo"
                          :disabled="!selectedRepoId || isSavingToRepo"
                          @click="handleSaveToRepository"
                        >
                          <CheckCircle2 v-if="savedSuccess" class="h-3.5 w-3.5 me-1" />
                          {{ isSavingToRepo ? t('iconify.saving') : t('iconify.save_to_repository') }}
                        </Button>
                      </div>

                      <div class="flex items-center justify-between">
                        <button
                          type="button"
                          class="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          @click="showNewRepoForm = true"
                        >
                          <Plus class="h-3 w-3" />
                          {{ t('iconify.new_repo') }}
                        </button>
                        <NuxtLink
                          v-if="savedSuccess && selectedRepoId"
                          :to="`/repositories/${selectedRepoId}`"
                          class="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                          @click="closeIconDetails"
                        >
                          {{ t('iconify.view_repository') }}
                        </NuxtLink>
                      </div>
                    </div>

                    <form v-else class="space-y-2.5" @submit.prevent="handleCreateAndSave">
                      <input
                        v-model="newRepoName"
                        type="text"
                        required
                        minlength="2"
                        :placeholder="t('iconify.repo_name_placeholder')"
                        class="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                            :class="newRepoVisibility === 'PUBLIC' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-500'"
                            @click="newRepoVisibility = 'PUBLIC'"
                          >
                            <Globe class="h-3 w-3" />
                            {{ t('iconify.public_repo') }}
                          </button>
                          <button
                            type="button"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                            :class="newRepoVisibility === 'PRIVATE' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-500'"
                            @click="newRepoVisibility = 'PRIVATE'"
                          >
                            <Lock class="h-3 w-3" />
                            {{ t('iconify.private_repo') }}
                          </button>
                        </div>
                        <div class="flex items-center gap-1.5">
                          <Button
                            v-if="repositories.length > 0"
                            type="button"
                            size="sm"
                            variant="ghost"
                            @click="showNewRepoForm = false"
                          >
                            {{ t('iconify.close') }}
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            variant="primary"
                            :loading="isSavingToRepo"
                            :disabled="!newRepoName.trim() || isSavingToRepo"
                          >
                            {{ t('iconify.create_and_save') }}
                          </Button>
                        </div>
                      </div>
                    </form>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.bg-checkerboard {
  background-image: linear-gradient(45deg, #f1f5f9 25%, transparent 25%),
    linear-gradient(-45deg, #f1f5f9 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #f1f5f9 75%),
    linear-gradient(-45deg, transparent 75%, #f1f5f9 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0px;
}

:global(.dark) .bg-checkerboard {
  background-image: linear-gradient(45deg, #1e293b 25%, transparent 25%),
    linear-gradient(-45deg, #1e293b 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #1e293b 75%),
    linear-gradient(-45deg, transparent 75%, #1e293b 75%);
}
</style>
