<template>
  <div class="instance-container">
    <div class="side-cards pb-4">
      <Card class="instance-card" @contextmenu.prevent.stop="handleRightClick">
        <Avatar
          :key="instance.iconDataUrl || instance.icon_path || instance.path"
          size="md"
          :src="instanceIconSrc(instance)"
          :tint-by="instance.path"
        />
        <div class="instance-info">
          <h2 class="name">{{ instance.name }}</h2>
          <span class="metadata">{{ instance.native_client ? i18n(`create.client.${instance.native_client}`) : `${instance.loader} ${instance.game_version}` }}</span>
          <span v-if="playtimeLabel" class="metadata playtime">{{ playtimeLabel }}</span>
        </div>
        <span class="button-group">
          <Button v-if="instance.install_stage !== 'installed' && !instance.native_client" disabled class="instance-button">
            {{ i18n('instance.installing') }}
          </Button>
          <template v-else>
            <Button
              v-if="playing === true || nativeRunning"
              color="danger"
              class="instance-button"
              @click="stopInstance('InstancePage')"
            >
              <StopCircleIcon />
              {{ i18n('instance.stop') }}
            </Button>
            <Button
              v-else-if="(playing === false && loading === false) || instance.native_client"
              color="primary"
              class="instance-button"
              @click="startInstance('InstancePage')"
            >
              <PlayIcon />
              {{ playButtonLabel }}
            </Button>
            <Button
              v-else-if="loading === true && playing === false"
              disabled
              class="instance-button"
            >
              {{ i18n('instance.loading') }}
            </Button>
            <Button
              v-if="!instance.native_client"
              v-tooltip="i18n('instance.accountsTitle')"
              class="instance-button account-arrow-btn"
              :class="{ open: showAccountPanel }"
              @click="toggleAccountPanel"
            >
              <DropdownIcon />
            </Button>
          </template>
          <Button
            v-tooltip="'Open instance folder'"
            class="instance-button"
            @click="showProfileInFolder(instance.path)"
          >
            <FolderOpenIcon />
            {{ i18n('instance.folder') }}
          </Button>
        </span>
        <div v-if="!instance.native_client && accountSummaryText" class="account-summary">
          {{ accountSummaryText }}
        </div>
        <div v-if="showAccountPanel && !instance.native_client" class="account-panel">
          <div class="account-panel-head">
            <span>{{ i18n('instance.accountsTitle') }}</span>
            <button type="button" class="account-panel-close" @click="showAccountPanel = false">
              <XIcon />
            </button>
          </div>
          <div class="account-list">
            <button
              type="button"
              class="account-option"
              :class="{ selected: profileAccountIds.length === 0 }"
              @click="useCurrentAccount"
            >
              <span class="account-avatar placeholder"><UserIcon /></span>
              <span class="account-copy">
                <span class="account-name">{{ i18n('instance.accountCurrent') }}</span>
                <span class="account-sub">{{ currentAccountLabel }}</span>
              </span>
              <span class="account-check" :class="{ on: profileAccountIds.length === 0 }">
                <CheckIcon />
              </span>
            </button>
            <button
              v-for="account in accounts"
              :key="account.id"
              type="button"
              class="account-option"
              :class="{ selected: profileAccountIds.includes(account.id) }"
              @click="toggleAccount(account.id)"
            >
              <img class="account-avatar" :src="accountFace(account)" alt="" draggable="false" />
              <span class="account-copy">
                <span class="account-name">{{ account.username }}</span>
                <span class="account-sub">
                  {{ accountKindLabel(account) }}<template v-if="account.id === currentAccountId"> {{ i18n('instance.accountsCurrentTag') }}</template>
                </span>
              </span>
              <span class="account-check" :class="{ on: profileAccountIds.includes(account.id) }">
                <CheckIcon />
              </span>
            </button>
          </div>
          <p v-if="accounts.length === 0" class="account-empty">{{ i18n('instance.accountsNone') }}</p>
          <p class="account-hint">{{ i18n('instance.accountsHint') }}</p>
        </div>
        <hr class="card-divider" />
        <SlideRail class="pages-list">
          <RouterLink :to="`/instance/${encodeURIComponent($route.params.id)}/`" class="btn">
            <BoxIcon />
            {{ i18n('instance.content') }}
          </RouterLink>
          <RouterLink :to="`/instance/${encodeURIComponent($route.params.id)}/logs`" class="btn">
            <FileIcon />
            {{ i18n('instance.logs') }}
          </RouterLink>
          <RouterLink :to="`/instance/${encodeURIComponent($route.params.id)}/servers`" class="btn">
            <ServerIcon />
            {{ i18n('instance.servers') }}
          </RouterLink>
          <RouterLink :to="`/instance/${encodeURIComponent($route.params.id)}/options`" class="btn">
            <SettingsIcon />
            {{ i18n('instance.options') }}
          </RouterLink>
        </SlideRail>
      </Card>
    </div>
    <div class="content">
      <Card v-if="childError" class="child-error">{{ childError }}</Card>
      <RouterView v-slot="{ Component }">
        <template v-if="Component">
          <Suspense @pending="loadingBar.startLoading()" @resolve="loadingBar.stopLoading()">
            <component
              :is="Component"
              :instance="instance"
              :options="options"
              :offline="offline"
              :playing="playing"
              :versions="modrinthVersions"
              :installed="instance.install_stage !== 'installed'"
            ></component>
            <template #fallback>
              <Card>{{ i18n('instance.loading') }}</Card>
            </template>
          </Suspense>
        </template>
      </RouterView>
    </div>
  </div>
  <ContextMenu ref="options" @option-clicked="handleOptionsClick">
    <template #play> <PlayIcon /> {{ i18n('instance.contextPlay') }} </template>
    <template #stop> <StopCircleIcon /> {{ i18n('instance.contextStop') }} </template>
    <template #add_content> <PlusIcon /> {{ i18n('instance.contextAddContent') }} </template>
    <template #edit> <EditIcon /> {{ i18n('instance.contextEdit') }} </template>
    <template #copy_path> <ClipboardCopyIcon /> {{ i18n('instance.contextCopyPath') }} </template>
    <template #open_folder> <ClipboardCopyIcon /> {{ i18n('instance.contextOpenFolder') }} </template>
    <template #copy_link> <ClipboardCopyIcon /> {{ i18n('instance.contextCopyLink') }} </template>
    <template #open_link> <ClipboardCopyIcon /> {{ i18n('instance.contextOpenProject') }} <ExternalIcon /> </template>
    <template #copy_names><EditIcon />{{ i18n('instance.contextCopyNames') }}</template>
    <template #copy_slugs><HashIcon />{{ i18n('instance.contextCopySlugs') }}</template>
    <template #copy_links><GlobeIcon />{{ i18n('instance.contextCopyLinks') }}</template>
    <template #toggle><EditIcon />{{ i18n('instance.contextToggleSelected') }}</template>
    <template #disable><XIcon />{{ i18n('instance.contextDisableSelected') }}</template>
    <template #enable><CheckCircleIcon />{{ i18n('instance.contextEnableSelected') }}</template>
    <template #hide_show><EyeIcon />{{ i18n('instance.contextShowHide') }}</template>
    <template #update_all
      ><UpdatedIcon />{{ i18n('instance.contextUpdateSelected', { count: selected.length > 0 ? i18n('instance.contextSelected') : i18n('instance.contextAll') }) }}</template
    >
    <template #filter_update><UpdatedIcon />{{ i18n('instance.contextSelectUpdatable') }}</template>
  </ContextMenu>
</template>
<script setup>
import { Button, Avatar, Card } from '@modrinth/ui'
import SlideRail from '@/components/ui/SlideRail.vue'
import { ServerIcon } from '@/assets/icons'
import {
  BoxIcon,
  SettingsIcon,
  FileIcon,
  PlayIcon,
  StopCircleIcon,
  EditIcon,
  DropdownIcon,
  FolderOpenIcon,
  ClipboardCopyIcon,
  PlusIcon,
  ExternalIcon,
  HashIcon,
  GlobeIcon,
  EyeIcon,
  XIcon,
  CheckIcon,
  CheckCircleIcon,
  UpdatedIcon,
  UserIcon,
} from '@modrinth/assets'
import { invoke } from '@tauri-apps/api/core'
import { edit, get, kill, run } from '@/helpers/profile'
import { get_by_profile_path } from '@/helpers/process'
import { process_listener, profile_listener } from '@/helpers/events'
import { useRoute, useRouter } from 'vue-router'
import { computed, ref, onUnmounted, onErrorCaptured, watch } from 'vue'
import { handleError, useBreadcrumbs, useLoading } from '@/store/state'
import { showProfileInFolder } from '@/helpers/utils.js'
import ContextMenu from '@/components/ui/ContextMenu.vue'
import { instanceIconSrc } from '@/helpers/instanceIcon.js'
import { t as i18n, locale } from '@/helpers/i18n.js'
import { instancePlaySeconds, playtimeLabel as formatPlayLabel } from '@/helpers/playtime.js'
import { get_project, get_version_many } from '@/helpers/cache.js'
import { handleSevereError } from '@/store/error.js'
import { playerFaceFallback, playerFaceSrc } from '@/helpers/playerFace.js'
import dayjs from 'dayjs'

const route = useRoute()

const router = useRouter()
const breadcrumbs = useBreadcrumbs()

const loaded = await get(route.params.id).catch(handleError)
const instance = ref(
  loaded && typeof loaded === 'object'
    ? loaded
    : {
        name: String(route.params.id || 'Instance'),
        path: route.params.id,
        loader: 'vanilla',
        game_version: '',
        install_stage: 'installed',
      },
)

watch(
  () => route.params.id,
  async (id) => {
    if (!id) return
    const next = await get(id).catch(handleError)
    if (next && typeof next === 'object') {
      instance.value = next
      breadcrumbs.setName(
        'Instance',
        next.name.length > 40 ? `${next.name.substring(0, 40)}...` : next.name,
      )
      breadcrumbs.setContext({ name: next.name, link: route.path, query: route.query })
      await checkProcess()
    }
  },
)

breadcrumbs.setName(
  'Instance',
  (instance.value?.name || 'Instance').length > 40
    ? (instance.value?.name || 'Instance').substring(0, 40) + '...'
    : instance.value?.name || 'Instance',
)

breadcrumbs.setContext({
  name: instance.value.name,
  link: route.path,
  query: route.query,
})

const offline = ref(!navigator.onLine)
window.addEventListener('offline', () => {
  offline.value = true
})
window.addEventListener('online', () => {
  offline.value = false
})

const loadingBar = useLoading()

const playing = ref(false)
const loading = ref(false)
const nativeRunning = ref(false)

// Per-profile accounts: default follows the current launcher account, but a
// profile can pin several accounts and launch them all at once with Play.
const accounts = ref([])
const currentAccountId = ref(null)
const showAccountPanel = ref(false)
const savingAccounts = ref(false)
const accountFaces = ref({})
const fallbackFace = playerFaceFallback()

function accountFace(account) {
  return accountFaces.value[account?.id] || fallbackFace
}

const profileAccountIds = computed(() => {
  const raw = instance.value?.account_ids
  if (!Array.isArray(raw)) return []
  return raw.map(String).filter(Boolean)
})
const validSelectedAccounts = computed(() =>
  accounts.value.filter((account) => profileAccountIds.value.includes(account.id)),
)
const effectiveAccounts = computed(() => {
  if (validSelectedAccounts.value.length > 0) return validSelectedAccounts.value
  const current = accounts.value.find((account) => account.id === currentAccountId.value)
  return current ? [current] : []
})
const playButtonLabel = computed(() => {
  void locale.value
  void effectiveAccounts.value
  if (instance.value?.native_client) return i18n('instance.play')
  const count = effectiveAccounts.value.length
  return count > 1 ? `${i18n('instance.play')} (${count})` : i18n('instance.play')
})
const currentAccountLabel = computed(() => {
  void locale.value
  const current = accounts.value.find((account) => account.id === currentAccountId.value)
  if (!current) return i18n('instance.accountsNone')
  return `${current.username} ${i18n('instance.accountsCurrentTag')}`
})
const accountSummaryText = computed(() => {
  void locale.value
  if (validSelectedAccounts.value.length > 0) {
    const names = validSelectedAccounts.value.map((account) => account.username).join(', ')
    return i18n('instance.accountsSummary', { names })
  }
  const current = accounts.value.find((account) => account.id === currentAccountId.value)
  if (!current) return ''
  return i18n('instance.accountsSummary', {
    names: `${current.username} ${i18n('instance.accountsCurrentTag')}`,
  })
})

function accountKindLabel(account) {
  if (account?.kind === 'ely') return i18n('accounts.ely')
  if (account?.kind === 'microsoft') return i18n('accounts.microsoft')
  return i18n('accounts.offline')
}

async function refreshAccounts() {
  const list = await invoke('list_accounts').catch(() => [])
  accounts.value = Array.isArray(list) ? list : []
  const stored = localStorage.getItem('winmoding.defaultUser')
  currentAccountId.value =
    (stored && accounts.value.find((account) => account.id === stored)?.id) ||
    accounts.value[0]?.id ||
    null
  for (const account of accounts.value) {
    if (!account?.username) continue
    playerFaceSrc(account.username, account.uuid)
      .then((src) => {
        if (src) accountFaces.value = { ...accountFaces.value, [account.id]: src }
      })
      .catch(() => {})
  }
}

async function toggleAccountPanel() {
  showAccountPanel.value = !showAccountPanel.value
  if (showAccountPanel.value) await refreshAccounts()
}

async function saveAccountIds(ids) {
  if (savingAccounts.value) return
  savingAccounts.value = true
  try {
    await edit(instance.value.path, { account_ids: ids })
    instance.value = { ...instance.value, account_ids: ids }
  } catch (error) {
    handleError(error)
  } finally {
    savingAccounts.value = false
  }
}

async function useCurrentAccount() {
  if (profileAccountIds.value.length === 0) return
  await saveAccountIds([])
}

async function toggleAccount(id) {
  if (savingAccounts.value) return
  const current = profileAccountIds.value
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...validSelectedAccounts.value.map((account) => account.id), id]
  // Keep the selection in the same order as the account list.
  const ordered = accounts.value
    .map((account) => account.id)
    .filter((accountId) => next.includes(accountId))
  await saveAccountIds(ordered)
}
let nativeChildId = null
const options = ref(null)
const selected = ref([])
const childError = ref('')
const playtimeLabel = computed(() => {
  void locale.value
  return formatPlayLabel(instancePlaySeconds(instance.value), i18n)
})

async function refreshInstance() {
  const next = await get(route.params.id).catch(handleError)
  if (next && typeof next === 'object') instance.value = next
}

let playtimeTimer = null
watch(playing, (isPlaying) => {
  if (playtimeTimer) {
    clearInterval(playtimeTimer)
    playtimeTimer = null
  }
  if (isPlaying) {
    playtimeTimer = setInterval(() => {
      refreshInstance()
    }, 10000)
  } else {
    refreshInstance()
  }
})

onErrorCaptured((err) => {
  childError.value = err?.message || String(err)
  return false
})

const startInstance = async (context, server) => {
  loading.value = true
  try {
    if (instance.value.native_client) {
      nativeChildId = await run(route.params.id, server || null)
      nativeRunning.value = true
      const waitForExit = async () => {
        if (!nativeChildId) return
        const exited = await invoke('native_client_exited', { pid: nativeChildId }).catch(() => true)
        if (exited) { nativeRunning.value = false; nativeChildId = null }
        else window.setTimeout(waitForExit, 1000)
      }
      window.setTimeout(waitForExit, 1000)
      return
    }
    await run(route.params.id, server || null)
    playing.value = true
  } catch (err) {
    handleSevereError(err, { profilePath: route.params.id })
  } finally {
    loading.value = false
  }
}

const checkProcess = async () => {
  if (instance.value.native_client) return
  const runningProcesses = await get_by_profile_path(route.params.id).catch(handleError)
  playing.value = runningProcesses.length > 0
}

// Get information on associated modrinth versions, if any
const modrinthVersions = ref([])
if (!offline.value && instance.value.linked_data && instance.value.linked_data.project_id) {
  get_project(instance.value.linked_data.project_id, 'must_revalidate')
    .catch(handleError)
    .then((project) => {
      if (project && project.versions) {
        get_version_many(project.versions, 'must_revalidate')
          .catch(handleError)
          .then((versions) => {
            modrinthVersions.value = versions.sort(
              (a, b) => dayjs(b.date_published) - dayjs(a.date_published),
            )
          })
      }
    })
}

await checkProcess()
await refreshAccounts()
const onAccountChanged = () => {
  refreshAccounts().catch(() => {})
}
window.addEventListener('winmoding:account-changed', onAccountChanged)
window.addEventListener('focus', onAccountChanged)

const stopInstance = async (context) => {
  if (instance.value.native_client) {
    if (nativeChildId) await invoke('native_client_kill', { pid: nativeChildId }).catch(handleError)
    nativeChildId = null
    nativeRunning.value = false
    return
  }
  playing.value = false
  await kill(route.params.id).catch(handleError)
}

const handleRightClick = (event) => {
  const baseOptions = [
    { name: 'add_content' },
    { type: 'divider' },
    { name: 'edit' },
    { name: 'open_folder' },
    { name: 'copy_path' },
  ]

  options.value.showMenu(
    event,
    instance.value,
    playing.value
      ? [
          {
            name: 'stop',
            color: 'danger',
          },
          ...baseOptions,
        ]
      : [
          {
            name: 'play',
            color: 'primary',
          },
          ...baseOptions,
        ],
  )
}

const handleOptionsClick = async (args) => {
  switch (args.option) {
    case 'play':
      await startInstance('InstancePageContextMenu')
      break
    case 'stop':
      await stopInstance('InstancePageContextMenu')
      break
    case 'add_content':
      await router.push({
        path: `/browse/${instance.value.loader === 'vanilla' ? 'datapack' : 'mod'}`,
        query: { i: route.params.id },
      })
      break
    case 'edit':
      await router.push({
        path: `/instance/${encodeURIComponent(route.params.id)}/options`,
      })
      break
    case 'open_folder':
      await showProfileInFolder(instance.value.path)
      break
    case 'copy_path':
      await navigator.clipboard.writeText(instance.value.path)
      break
  }
}

function sameProfile(event) {
  const id = String(route.params.id || '')
  if (!id) return false
  return [event.profile_path_id, event.path, event.uuid, event.profile_path].includes(id)
}

const unlistenProfiles = await profile_listener(async (event) => {
  if (!sameProfile(event)) return
  if (event.event === 'removed' || event.event === 'Removed') {
    await router.push({ path: '/' })
    return
  }
  const next = await get(route.params.id).catch(handleError)
  if (next && typeof next === 'object') instance.value = next
})

const unlistenProcesses = await process_listener((e) => {
  const event = String(e?.event || '').toLowerCase()
  if (e.profile_path_id !== route.params.id) return
  if (event === 'finished' || event === 'crashed') playing.value = false
})

onUnmounted(() => {
  if (playtimeTimer) clearInterval(playtimeTimer)
  window.removeEventListener('winmoding:account-changed', onAccountChanged)
  window.removeEventListener('focus', onAccountChanged)
  unlistenProcesses()
  unlistenProfiles()
})
</script>

<style scoped lang="scss">
.instance-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.playtime {
  display: block;
  margin-top: 0.15rem;
  color: var(--color-secondary);
  font-size: 0.8rem;
  font-weight: 500;
  letter-spacing: 0.01em;
}

.button-group {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.account-arrow-btn {
  padding: 0 0.55rem;
  min-width: 2.2rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  svg {
    width: 1rem;
    height: 1rem;
    transition: transform 0.16s ease;
  }

  &.open svg {
    transform: rotate(180deg);
  }
}

.account-summary {
  font-size: 0.78rem;
  color: var(--color-secondary);
  margin-top: -0.35rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-panel {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.5rem;
  border-radius: var(--radius-lg, 12px);
  border: 1px solid var(--color-button-bg);
  background: var(--color-raised-bg);
}

.account-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  font-size: 0.85rem;
  color: var(--color-contrast);
  padding: 0.15rem 0.35rem 0.1rem;
}

.account-panel-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border: none;
  border-radius: var(--radius-sm, 8px);
  background: transparent;
  color: var(--color-secondary);
  cursor: pointer;

  svg {
    width: 0.9rem;
    height: 0.9rem;
  }

  &:hover {
    background: var(--color-button-bg);
    color: var(--color-contrast);
  }
}

.account-list {
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-md, 10px);
  border: 1px solid var(--color-button-bg);
  background: var(--color-bg);
  overflow: hidden;
}

.account-option {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  text-align: left;
  border: none;
  border-top: 1px solid var(--color-button-bg);
  background: transparent;
  padding: 0.45rem 0.5rem;
  cursor: pointer;
  color: var(--color-contrast);
  transition: background-color 0.12s ease;

  &:first-child {
    border-top: none;
  }

  &:hover {
    background: var(--color-button-bg);
  }

  &.selected {
    background: var(--color-brand-highlight);
  }
}

.account-avatar {
  width: 1.85rem;
  height: 1.85rem;
  min-width: 1.85rem;
  border-radius: var(--radius-sm, 8px);
  object-fit: cover;
  image-rendering: pixelated;
  background: var(--color-button-bg);
  flex-shrink: 0;
  box-shadow: var(--shadow-inset-sm);

  &.placeholder {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--color-secondary);

    svg {
      width: 1rem;
      height: 1rem;
    }
  }
}

.account-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.2rem;
  height: 1.2rem;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1.5px solid var(--color-button-bg);
  color: transparent;

  svg {
    width: 0.72rem;
    height: 0.72rem;
  }

  &.on {
    background: var(--color-brand);
    border-color: var(--color-brand);
    color: var(--color-accent-contrast, #fff);
  }
}

.account-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.account-name {
  font-weight: 600;
  font-size: 0.86rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-sub {
  font-size: 0.71rem;
  color: var(--color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-empty {
  margin: 0;
  font-size: 0.78rem;
  color: var(--color-secondary);
  padding: 0.2rem 0.15rem;
}

.account-hint {
  margin: 0;
  font-size: 0.69rem;
  line-height: 1.35;
  color: var(--color-secondary);
  padding: 0 0.15rem 0.1rem;
}

.side-cards {
  position: fixed;
  width: 300px;
  display: flex;
  flex-direction: column;

  min-height: calc(100vh - 3.25rem);
  max-height: calc(100vh - 3.25rem);
  overflow-y: auto;
  -ms-overflow-style: none;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    width: 0;
    background: transparent;
  }

  .card {
    min-height: unset;
    margin-bottom: 0;
  }
}

.instance-nav {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  padding: 1rem;
  gap: 0.5rem;
  background: var(--color-raised-bg);
  height: 100%;
}

.name {
  font-size: 1.25rem;
  color: var(--color-contrast);
  overflow: hidden;
  text-overflow: ellipsis;
}

.metadata {
  text-transform: capitalize;
}

.instance-container {
  display: flex;
  flex-direction: row;
  overflow: auto;
  gap: 1rem;
  min-height: 100%;
  padding: 1rem;
}

.instance-info {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.badge {
  display: flex;
  align-items: center;
  font-weight: bold;
  width: fit-content;
  color: var(--color-orange);
}

.pages-list {
  display: flex;
  flex-direction: column;
  gap: var(--gap-xs);

  .btn {
    font-size: 100%;
    font-weight: 400;
    background: inherit;
    transition: color 0.28s ease, background-color 0.28s ease;
    width: 100%;
    color: var(--color-primary);
    box-shadow: none;

    &.router-link-exact-active {
      box-shadow: none;
      background: transparent;
      color: var(--color-contrast);
    }

    &:hover {
      background-color: var(--color-button-bg);
      color: var(--color-contrast);
      box-shadow: var(--shadow-inset-lg);
      text-decoration: none;
    }

    svg {
      width: 1.3rem;
      height: 1.3rem;
    }
  }
}

.instance-nav {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  justify-content: left;
  padding: 1rem;
  gap: 0.5rem;
  height: min-content;
  width: 100%;
}

.instance-button {
  width: fit-content;
}

.actions {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 0.5rem;
}

.content {
  margin: 0 0 0.5rem 316px;
  width: calc(100% - 316px);
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: auto;
}

.child-error {
  color: var(--color-red);
}

.stats {
  grid-area: stats;
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: var(--gap-md);

  .stat {
    display: flex;
    flex-direction: row;
    align-items: center;
    width: fit-content;
    gap: var(--gap-xs);
    --stat-strong-size: 1.25rem;

    strong {
      font-size: var(--stat-strong-size);
    }

    p {
      margin: 0;
    }

    svg {
      height: var(--stat-strong-size);
      width: var(--stat-strong-size);
    }
  }

  .date {
    margin-top: auto;
  }

  @media screen and (max-width: 750px) {
    flex-direction: row;
    column-gap: var(--gap-md);
    margin-top: var(--gap-xs);
  }

  @media screen and (max-width: 600px) {
    margin-top: 0;

    .stat-label {
      display: none;
    }
  }
}
</style>
