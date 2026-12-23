<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { convertFileSrc } from '@tauri-apps/api/core'
import { Button } from '@modrinth/ui'
import {
  ImageIcon,
  TrashIcon,
  FolderOpenIcon,
  UpdatedIcon,
  XIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@modrinth/assets'
import { useBreadcrumbs } from '@/store/breadcrumbs'
import { handleError } from '@/store/notifications.js'
import { t as i18n } from '@/helpers/i18n.js'
import { openPath } from '@/helpers/utils.js'
import { listScreenshots, deleteScreenshot } from '@/helpers/gallery.js'
import { get as getSettings } from '@/helpers/settings.js'
import ConfirmModalWrapper from '@/components/ui/modal/ConfirmModalWrapper.vue'

const breadcrumbs = useBreadcrumbs()
breadcrumbs.setRootContext({ name: i18n('nav.gallery'), link: '/gallery' })

const shots = ref([])
const loading = ref(false)
const filterInstance = ref('all')
const selected = ref(null)
const pendingDelete = ref(null)
const confirmModal = ref(null)
const screenshotKey = ref('F2')

function imageSrc(path) {
  try {
    return convertFileSrc(String(path || ''))
  } catch {
    return String(path || '')
  }
}

const instanceFilters = computed(() => {
  const map = new Map()
  for (const shot of shots.value) {
    const entry = map.get(shot.instanceId) || {
      id: shot.instanceId,
      name: shot.instanceName || shot.instanceId,
      count: 0,
    }
    entry.count += 1
    map.set(shot.instanceId, entry)
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
})

const filtered = computed(() =>
  filterInstance.value === 'all'
    ? shots.value
    : shots.value.filter((shot) => shot.instanceId === filterInstance.value),
)

const selectedIndex = computed(() =>
  selected.value ? filtered.value.findIndex((shot) => shot.path === selected.value.path) : -1,
)

function formatDate(unix) {
  if (!unix) return ''
  try {
    return new Date(unix * 1000).toLocaleString()
  } catch {
    return ''
  }
}

function formatSize(bytes) {
  if (!bytes) return ''
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

async function load() {
  loading.value = true
  try {
    shots.value = (await listScreenshots()) ?? []
    if (selected.value) {
      selected.value = shots.value.find((shot) => shot.path === selected.value.path) || null
    }
    if (
      filterInstance.value !== 'all' &&
      !instanceFilters.value.some((item) => item.id === filterInstance.value)
    ) {
      filterInstance.value = 'all'
    }
  } catch (err) {
    handleError(err)
  } finally {
    loading.value = false
  }
}

function openShot(shot) {
  selected.value = shot
}

function closeViewer() {
  selected.value = null
}

function step(delta) {
  if (!selected.value || filtered.value.length < 2) return
  const list = filtered.value
  const next = (selectedIndex.value + delta + list.length) % list.length
  selected.value = list[next]
}

function openFolder(shot) {
  const path = String(shot?.path || '')
  const index = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  if (index > 0) {
    openPath(path.slice(0, index)).catch(handleError)
  }
}

function askDelete(shot) {
  pendingDelete.value = shot
  confirmModal.value?.show()
}

async function confirmDelete() {
  const shot = pendingDelete.value
  pendingDelete.value = null
  if (!shot) return
  try {
    await deleteScreenshot(shot.path)
    if (selected.value?.path === shot.path) selected.value = null
    await load()
  } catch (err) {
    handleError(err)
  }
}

function onKey(event) {
  const key = String(event.key || '').toLowerCase()
  if (key === 'escape' && selected.value) {
    closeViewer()
  } else if (selected.value && key === 'arrowleft') {
    step(-1)
  } else if (selected.value && key === 'arrowright') {
    step(1)
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  await load()
  getSettings()
    .then((settings) => {
      if (settings?.screenshot_key) screenshotKey.value = settings.screenshot_key
    })
    .catch(() => {})
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="gallery-page">
    <header class="gallery-head">
      <div>
        <h1>{{ i18n('nav.gallery') }}</h1>
        <p>{{ i18n('gallery.subtitle') }}</p>
      </div>
      <div class="gallery-actions">
        <Button :disabled="loading" @click="load">
          <UpdatedIcon />
          {{ i18n('gallery.refresh') }}
        </Button>
      </div>
    </header>

    <div v-if="instanceFilters.length > 0" class="filter-row">
      <button
        type="button"
        class="filter-chip"
        :class="{ active: filterInstance === 'all' }"
        @click="filterInstance = 'all'"
      >
        {{ i18n('gallery.all') }}
        <span class="chip-count">{{ shots.length }}</span>
      </button>
      <button
        v-for="inst in instanceFilters"
        :key="inst.id"
        type="button"
        class="filter-chip"
        :class="{ active: filterInstance === inst.id }"
        @click="filterInstance = inst.id"
      >
        {{ inst.name }}
        <span class="chip-count">{{ inst.count }}</span>
      </button>
    </div>

    <div v-if="filtered.length" class="shots-grid">
      <button
        v-for="shot in filtered"
        :key="shot.path"
        type="button"
        class="shot-card"
        @click="openShot(shot)"
      >
        <span class="shot-thumb-wrap">
          <img
            class="shot-thumb"
            :src="imageSrc(shot.path)"
            :alt="shot.fileName"
            loading="lazy"
            draggable="false"
          />
        </span>
        <span class="shot-meta">
          <strong class="shot-instance">{{ shot.instanceName }}</strong>
          <span class="shot-sub">{{ formatDate(shot.modified) }} · {{ formatSize(shot.size) }}</span>
        </span>
      </button>
    </div>

    <div v-else class="gallery-empty">
      <span class="empty-icon"><ImageIcon /></span>
      <h2>{{ i18n('gallery.empty') }}</h2>
      <p>{{ i18n('gallery.emptyHint', { key: screenshotKey }) }}</p>
    </div>

    <teleport to="body">
      <div v-if="selected" class="lightbox" @click.self="closeViewer">
        <div class="lightbox-panel">
          <div class="lightbox-head">
            <div class="lightbox-info">
              <strong>{{ selected.fileName }}</strong>
              <span>
                {{ selected.instanceName }} · {{ formatDate(selected.modified) }} ·
                {{ formatSize(selected.size) }}
              </span>
            </div>
            <button type="button" class="lightbox-icon-btn" @click="closeViewer">
              <XIcon />
            </button>
          </div>
          <div class="lightbox-stage">
            <button
              v-if="filtered.length > 1"
              type="button"
              class="lightbox-nav prev"
              @click="step(-1)"
            >
              <ChevronLeftIcon />
            </button>
            <img
              class="lightbox-image"
              :src="imageSrc(selected.path)"
              :alt="selected.fileName"
              draggable="false"
            />
            <button
              v-if="filtered.length > 1"
              type="button"
              class="lightbox-nav next"
              @click="step(1)"
            >
              <ChevronRightIcon />
            </button>
          </div>
          <div class="lightbox-actions">
            <Button @click="openFolder(selected)">
              <FolderOpenIcon />
              {{ i18n('gallery.openFolder') }}
            </Button>
            <Button color="danger" @click="askDelete(selected)">
              <TrashIcon />
              {{ i18n('gallery.delete') }}
            </Button>
          </div>
        </div>
      </div>
    </teleport>

    <ConfirmModalWrapper
      ref="confirmModal"
      :title="i18n('gallery.deleteTitle')"
      :description="i18n('gallery.deleteBody')"
      :has-to-type="false"
      :proceed-label="i18n('gallery.delete')"
      @proceed="confirmDelete"
    />
  </div>
</template>

<style scoped lang="scss">
.gallery-page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
  min-height: 100%;
}

.gallery-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;

  h1 {
    margin: 0;
    font-size: 1.55rem;
  }

  p {
    margin: 0.35rem 0 0;
    color: var(--color-secondary);
  }
}

.gallery-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;

  .btn {
    gap: 0.4rem;
  }
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.42rem 0.7rem;
  border-radius: var(--radius-max, 999px);
  border: 1px solid var(--color-button-bg);
  background: var(--color-raised-bg);
  color: var(--color-secondary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.12s ease,
    color 0.12s ease,
    background-color 0.12s ease;

  &:hover {
    color: var(--color-contrast);
    border-color: var(--color-brand);
  }

  &.active {
    background: var(--color-brand);
    border-color: var(--color-brand);
    color: var(--color-accent-contrast);
  }
}

.chip-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.35rem;
  padding: 0.05rem 0.35rem;
  border-radius: var(--radius-max, 999px);
  background: rgba(0, 0, 0, 0.18);
  font-size: 0.72rem;
  font-weight: 700;
}

.shots-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 0.85rem;
}

.shot-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  border: 1px solid var(--color-button-bg);
  border-radius: var(--radius-lg, 12px);
  background: var(--color-raised-bg);
  color: var(--color-contrast);
  overflow: hidden;
  cursor: pointer;
  text-align: left;
  transition:
    transform 0.14s ease,
    border-color 0.14s ease,
    box-shadow 0.14s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: var(--color-brand);
    box-shadow: var(--shadow-floating);
  }
}

.shot-thumb-wrap {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: var(--color-bg);
  overflow: hidden;
}

.shot-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.22s ease;
}

.shot-card:hover .shot-thumb {
  transform: scale(1.035);
}

.shot-meta {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.6rem 0.7rem 0.65rem;
  min-width: 0;
}

.shot-instance {
  font-size: 0.88rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shot-sub {
  font-size: 0.74rem;
  color: var(--color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gallery-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 18rem;
  padding: 2rem;
  border: 1px dashed var(--color-button-bg);
  border-radius: var(--radius-lg, 12px);
  background: var(--color-raised-bg);
  text-align: center;

  h2 {
    margin: 0.35rem 0 0;
    font-size: 1.05rem;
    color: var(--color-contrast);
  }

  p {
    margin: 0;
    color: var(--color-secondary);
    font-size: 0.86rem;
  }
}

.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: var(--radius-md, 10px);
  background: var(--color-button-bg);
  color: var(--color-secondary);

  svg {
    width: 1.5rem;
    height: 1.5rem;
  }
}

/* ---------- Lightbox ---------- */
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(6px);
}

.lightbox-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(1100px, 94vw);
  max-height: 92vh;
  padding: 0.9rem;
  border: 1px solid var(--color-button-bg);
  border-radius: var(--radius-lg, 12px);
  background: var(--color-raised-bg);
  box-shadow: var(--shadow-raised), var(--shadow-floating);
}

.lightbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.lightbox-info {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  min-width: 0;

  strong {
    color: var(--color-contrast);
    font-size: 0.92rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span {
    color: var(--color-secondary);
    font-size: 0.76rem;
  }
}

.lightbox-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border: none;
  border-radius: var(--radius-sm, 8px);
  background: var(--color-button-bg);
  color: var(--color-contrast);
  cursor: pointer;
  flex-shrink: 0;

  svg {
    width: 1rem;
    height: 1rem;
  }

  &:hover {
    background: var(--color-red-highlight);
    color: var(--color-red);
  }
}

.lightbox-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  border-radius: var(--radius-md, 10px);
  background: var(--color-bg);
  overflow: hidden;
}

.lightbox-image {
  display: block;
  max-width: 100%;
  max-height: 72vh;
  object-fit: contain;
}

.lightbox-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  color: #ffffff;
  cursor: pointer;
  transition: background-color 0.12s ease;

  svg {
    width: 1.2rem;
    height: 1.2rem;
  }

  &:hover {
    background: var(--color-brand);
    color: var(--color-accent-contrast);
  }

  &.prev {
    left: 0.6rem;
  }

  &.next {
    right: 0.6rem;
  }
}

.lightbox-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  flex-wrap: wrap;

  .btn {
    gap: 0.4rem;
  }
}
</style>
