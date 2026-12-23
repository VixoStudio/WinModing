<template>
  <!-- Single root so sidebar gap is not inflated by modal placeholders. -->
  <div class="accounts-shell">
    <!-- Sidebar trigger -->
    <button
      v-if="mode !== 'isolated'"
      ref="button"
      v-tooltip.right="i18n('accounts.tooltip')"
      type="button"
      class="account-trigger"
      :class="{ open: showCard, 'signed-out': !selectedAccount, expanded: mode === 'expanded' }"
      @click="toggleMenu()"
    >
      <img
        v-if="selectedAccount"
        class="trigger-face"
        :src="selectedFace"
        alt=""
        draggable="false"
      />
      <span v-else class="trigger-placeholder">
        <UserIcon />
      </span>
    </button>

    <transition name="account-pop">
      <div
        v-if="showCard || mode === 'isolated'"
        ref="card"
        class="account-card"
        :class="{ isolated: mode === 'isolated', expanded: mode === 'expanded' }"
        @click.stop
      >
        <!-- Signed out state -->
        <div v-if="!accounts.length" class="signed-out-panel">
          <span class="signed-out-icon"><UserIcon /></span>
          <div class="signed-out-copy">
            <strong>{{ i18n('accounts.signedOut') }}</strong>
            <span>{{ i18n('accounts.choose') }}</span>
          </div>
          <Button color="primary" class="sign-in-main" @click="openAddAccount">
            <LogInIcon />
            {{ i18n('accounts.signIn') }}
          </Button>
        </div>

        <template v-else>
          <!-- Current account header, Modrinth-style trigger appearance -->
          <div class="current-account">
            <img class="face face-lg" :src="selectedFace" alt="" draggable="false" />
            <div class="current-copy">
              <strong class="truncate">{{ selectedAccount.username }}</strong>
              <span class="truncate">
                {{ i18n('accounts.accountLabel') }} · {{ accountKindLabel(selectedAccount) }}
              </span>
            </div>
            <span v-if="selectedAccount.sessionOk" class="licensed-pill" v-tooltip="i18n('accounts.licensed')">
              <ShieldIcon />
            </span>
          </div>

          <!-- Other accounts -->
          <div v-if="otherAccounts.length" class="account-list">
            <button
              v-for="account in otherAccounts"
              :key="account.id"
              type="button"
              class="menu-row account-row"
              @click="setAccount(account)"
            >
              <img class="face face-sm" :src="faceOf(account)" alt="" draggable="false" />
              <span class="row-copy">
                <strong class="truncate">{{ account.username }}</strong>
                <span class="row-sub truncate">{{ accountKindLabel(account) }}</span>
              </span>
              <span
                v-tooltip="i18n('accounts.removeAccount')"
                class="row-remove-btn"
                role="button"
                tabindex="0"
                :aria-label="i18n('accounts.removeAccount')"
                @click.stop="logout(account.id)"
                @keydown.enter.stop="logout(account.id)"
              >
                <TrashIcon />
              </span>
            </button>
          </div>

          <div class="menu-divider"></div>

          <button type="button" class="menu-row add-account-row" @click="openAddAccount">
            <span class="add-circle"><PlusIcon /></span>
            <span class="row-copy">
              <strong>{{ i18n('accounts.addAccount') }}</strong>
            </span>
            <RightArrowIcon class="row-arrow" />
          </button>

          <div class="menu-divider"></div>

          <div class="menu-footer">
            <button type="button" class="footer-action" @click="openSkins">
              <UserIcon />
              {{ i18n('nav.skins') }}
            </button>
            <button type="button" class="footer-action danger" @click="logout(selectedAccount.id)">
              <TrashIcon />
              {{ i18n('accounts.logout') }}
            </button>
          </div>
        </template>
      </div>
    </transition>

    <!-- Sign-in method chooser -->
    <ModalWrapper ref="addAccountModal" :header="i18n('accounts.addTitle')">
      <div class="wm-modal-body">
        <p class="wm-modal-sub">{{ i18n('accounts.addSubtitle') }}</p>
        <div class="auth-methods">
          <button
            type="button"
            class="auth-method microsoft"
            :disabled="loggingIn"
            @click="login()"
          >
            <span class="method-icon"><SSOMicrosoftIcon /></span>
            <span class="method-copy">
              <strong>{{ i18n('accounts.microsoft') }}</strong>
              <span>{{ i18n('accounts.microsoftDesc') }}</span>
            </span>
            <span v-if="loggingIn" class="mini-spinner dark"></span>
            <RightArrowIcon v-else class="method-arrow" />
          </button>
          <button type="button" class="auth-method" @click="openElyFromChooser">
            <span class="method-icon ely"><GlobeIcon /></span>
            <span class="method-copy">
              <strong>{{ i18n('accounts.ely') }}</strong>
              <span>{{ i18n('accounts.elyDesc') }}</span>
            </span>
            <RightArrowIcon class="method-arrow" />
          </button>
          <button type="button" class="auth-method" @click="openOfflineFromChooser">
            <span class="method-icon offline"><PirateIcon /></span>
            <span class="method-copy">
              <strong>{{ i18n('accounts.offline') }}</strong>
              <span>{{ i18n('accounts.offlineDesc') }}</span>
            </span>
            <RightArrowIcon class="method-arrow" />
          </button>
        </div>
      </div>
    </ModalWrapper>

    <!-- Ely.by login -->
    <ModalWrapper ref="loginElyModal" :header="i18n('accounts.elyTitle')">
      <div class="wm-modal-body">
        <p class="wm-modal-sub">{{ i18n('accounts.elyHint') }}</p>
        <div class="field">
          <label for="ely-username">{{ i18n('accounts.elyUsername') }}</label>
          <div class="wm-input-wrap">
            <input
              id="ely-username"
              v-model="elyUsername"
              class="wm-input"
              type="text"
              maxlength="64"
              autocomplete="username"
              :placeholder="i18n('accounts.elyUsername')"
              @input="elyError = ''"
              @keydown.enter="elyLoginFinally"
            />
          </div>
        </div>
        <div class="field">
          <label for="ely-password">{{ i18n('accounts.elyPassword') }}</label>
          <div class="wm-input-wrap">
            <input
              id="ely-password"
              v-model="elyPassword"
              class="wm-input"
              type="password"
              autocomplete="current-password"
              :placeholder="i18n('accounts.elyPassword')"
              @input="elyError = ''"
              @keydown.enter="elyLoginFinally"
            />
          </div>
        </div>
        <p v-if="elyError" class="field-error">{{ elyError }}</p>
        <div class="wm-modal-actions">
          <Button @click="loginElyModal?.hide()">{{ i18n('accounts.cancel') }}</Button>
          <Button color="primary" :disabled="elyLoading" @click="elyLoginFinally">
            <GlobeIcon />
            {{ elyLoading ? i18n('accounts.waitingShort') : i18n('accounts.elySubmit') }}
          </Button>
        </div>
      </div>
    </ModalWrapper>

    <!-- Offline login -->
    <ModalWrapper ref="loginOfflineModal" :header="i18n('accounts.offlineTitle')">
      <div class="wm-modal-body">
        <p class="wm-modal-sub">{{ i18n('accounts.offlineHint') }}</p>
        <div class="field">
          <label for="offline-nick">{{ i18n('accounts.offlinePlaceholder') }}</label>
          <div class="wm-input-wrap">
            <PirateIcon class="wm-input-icon" />
            <input
              id="offline-nick"
              v-model="playerName"
              class="wm-input with-icon"
              type="text"
              maxlength="16"
              autocomplete="off"
              :placeholder="i18n('accounts.offlinePlaceholder')"
              @input="offlineError = ''"
              @keydown.enter="offlineLoginFinally"
            />
          </div>
        </div>
        <p v-if="offlineError" class="field-error">{{ offlineError }}</p>
        <div class="wm-modal-actions">
          <Button @click="loginOfflineModal?.hide()">{{ i18n('accounts.cancel') }}</Button>
          <Button color="primary" :disabled="offlineLoading" @click="offlineLoginFinally">
            <LogInIcon />
            {{ offlineLoading ? i18n('accounts.waitingShort') : i18n('accounts.offlineSubmit') }}
          </Button>
        </div>
      </div>
    </ModalWrapper>

    <!-- Microsoft device-code login -->
    <ModalWrapper ref="msDeviceModal" :header="i18n('accounts.msDeviceTitle')">
      <div class="wm-modal-body">
        <p class="wm-modal-sub">{{ msDeviceMessage || i18n('accounts.msDeviceHint') }}</p>
        <div class="ms-code-box">
          <span class="ms-code">{{ msDeviceCode || '••••••••' }}</span>
          <button type="button" class="ms-copy-btn" @click="copyMsCode">
            <component :is="msCopied ? CheckIcon : CopyIcon" />
            {{ msCopied ? i18n('accounts.copyDone') : i18n('accounts.msDeviceCopy') }}
          </button>
        </div>
        <a class="ms-link" href="#" @click.prevent="reopenMsBrowser">
          <ExternalIcon />
          {{ msDeviceUri }}
        </a>
        <div class="ms-waiting">
          <span class="mini-spinner"></span>
          {{ i18n('accounts.msDeviceWait') }}
        </div>
        <div class="wm-modal-actions">
          <Button @click="msDeviceModal?.hide()">{{ i18n('accounts.close') }}</Button>
          <Button color="primary" @click="reopenMsBrowser">
            <ExternalIcon />
            {{ i18n('accounts.msDeviceOpen') }}
          </Button>
        </div>
      </div>
    </ModalWrapper>
  </div>
</template>

<script setup>
import {
  TrashIcon,
  PirateIcon,
  GlobeIcon,
  SSOMicrosoftIcon,
  UserIcon,
  PlusIcon,
  LogInIcon,
  ShieldIcon,
  RightArrowIcon,
  CopyIcon,
  CheckIcon,
  ExternalIcon,
} from '@modrinth/assets'
import { Button } from '@modrinth/ui'
import { ref, computed, onMounted, onBeforeUnmount, onUnmounted } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/core'
import { useRouter } from 'vue-router'
import { openUrl } from '@/helpers/utils.js'
import {
  playerFaceSrc,
  playerFaceFallback,
  clearPlayerFaceCache,
  invalidatePlayerFace,
} from '@/helpers/playerFace.js'
import {
  offline_login,
  ely_login,
  users,
  remove_user,
  set_default_user,
  login as login_flow,
  get_default_user,
} from '@/helpers/auth'
import { handleError } from '@/store/state.js'
import { process_listener } from '@/helpers/events'
import { handleSevereError } from '@/store/error.js'
import ModalWrapper from './modal/ModalWrapper.vue'
import { t as translate, useI18n } from '@/helpers/i18n.js'

const { t: i18n } = useI18n()
const router = useRouter()

defineProps({
  mode: {
    type: String,
    required: true,
    default: 'normal',
  },
})

const emit = defineEmits(['change'])

const accounts = ref([])
const defaultUser = ref()
const faces = ref({})
const loading = ref(false)
const unsignedFace = playerFaceFallback()

const addAccountModal = ref(null)
const loginOfflineModal = ref(null)
const loginElyModal = ref(null)
const msDeviceModal = ref(null)

const loggingIn = ref(false)
const offlineLoading = ref(false)
const elyLoading = ref(false)
const offlineError = ref('')
const elyError = ref('')
const playerName = ref('')
const elyUsername = ref('')
const elyPassword = ref('')

const msDeviceCode = ref('')
const msDeviceUri = ref('https://www.microsoft.com/link')
const msDeviceOpenUri = ref('https://www.microsoft.com/link')
const msDeviceMessage = ref('')
const msCopied = ref(false)
let msCopiedTimer = null

const showCard = ref(false)
const card = ref(null)
const button = ref(null)

let unlistenProcess = () => {}
let unlistenMs = () => {}

function accountKind(account) {
  if (!account) return 'offline'
  if (account.kind === 'ely') return 'ely'
  if (account.kind === 'microsoft' || account.sessionOk) return 'microsoft'
  return 'offline'
}

function accountKindLabel(account) {
  const kind = accountKind(account)
  if (kind === 'ely') return translate('accounts.ely')
  if (kind === 'microsoft') return translate('accounts.microsoft')
  return translate('accounts.offline')
}

function faceOf(account) {
  if (!account?.username) return unsignedFace
  return faces.value[account.username] || unsignedFace
}

const selectedAccount = computed(() =>
  accounts.value.find((account) => account.id === defaultUser.value),
)

const otherAccounts = computed(() =>
  accounts.value
    .filter((account) => account.id !== defaultUser.value)
    .slice()
    .sort((a, b) => String(a.username || '').localeCompare(String(b.username || ''))),
)

const selectedFace = computed(() => faceOf(selectedAccount.value))

function openAddAccount() {
  showCard.value = false
  addAccountModal.value?.show?.()
}

function openElyFromChooser() {
  addAccountModal.value?.hide?.()
  elyError.value = ''
  loginElyModal.value?.show?.()
}

function openOfflineFromChooser() {
  addAccountModal.value?.hide?.()
  offlineError.value = ''
  loginOfflineModal.value?.show?.()
}

function openSkins() {
  showCard.value = false
  router.push('/skins')
}

function copyMsCode() {
  const code = msDeviceCode.value
  if (!code) return
  navigator.clipboard?.writeText(code).catch(() => {})
  msCopied.value = true
  clearTimeout(msCopiedTimer)
  msCopiedTimer = window.setTimeout(() => {
    msCopied.value = false
  }, 1800)
}

function reopenMsBrowser() {
  const url = msDeviceOpenUri.value || msDeviceUri.value
  if (!url) return
  openUrl(url).catch(() => window.open(url, '_blank'))
}

async function offlineLoginFinally() {
  if (offlineLoading.value) return
  const name = playerName.value.trim()
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) {
    offlineError.value = translate('accounts.offlineInvalid')
    return
  }
  offlineLoading.value = true
  offlineError.value = ''
  try {
    const loggedIn = await offline_login(name)
    loginOfflineModal.value?.hide?.()
    playerName.value = ''
    if (loggedIn) {
      clearPlayerFaceCache()
      invalidatePlayerFace(loggedIn.username, loggedIn.uuid)
      await setAccount(loggedIn)
      await refreshValues()
    }
  } catch (err) {
    offlineError.value = err?.message || String(err)
  } finally {
    offlineLoading.value = false
  }
}

async function elyLoginFinally() {
  if (elyLoading.value) return
  const name = elyUsername.value.trim()
  const password = elyPassword.value
  if (!name || !password) {
    elyError.value = translate('accounts.elyFill')
    return
  }
  elyLoading.value = true
  elyError.value = ''
  try {
    const loggedIn = await ely_login(name, password)
    elyPassword.value = ''
    loginElyModal.value?.hide?.()
    if (loggedIn) {
      clearPlayerFaceCache()
      invalidatePlayerFace(loggedIn.username, loggedIn.uuid)
      await setAccount(loggedIn)
      await refreshValues()
      elyUsername.value = ''
    }
  } catch (err) {
    elyError.value = err?.message || String(err)
  } finally {
    elyLoading.value = false
  }
}

async function refreshFaces() {
  const list = accounts.value.slice()
  await Promise.all(
    list.map(async (account) => {
      const name = account?.username
      if (!name) return
      const src = await playerFaceSrc(name, account.uuid)
      faces.value = { ...faces.value, [name]: src }
    }),
  )
}

function syncDiscordAccount() {
  const selected =
    accounts.value.find((account) => account.id === defaultUser.value) || accounts.value[0]
  invoke('discord_set_account', { account: selected?.username || null }).catch(() => {})
}

async function refreshValues() {
  if (loading.value) return
  loading.value = true
  try {
    defaultUser.value = await get_default_user().catch(handleError)
    const list = await users().catch(handleError)
    accounts.value = Array.isArray(list) ? list : []
    syncDiscordAccount()
    // Faces load in background — UI already painted with placeholders.
    refreshFaces().catch(() => {})
  } finally {
    loading.value = false
  }
}

defineExpose({ refreshValues })

async function setAccount(account) {
  defaultUser.value = account.id
  await set_default_user(account.id).catch(handleError)
  invoke('discord_set_account', { account: account.username || null }).catch(() => {})
  showCard.value = false
  window.dispatchEvent(new CustomEvent('winmoding:account-changed', { detail: account.id }))
  emit('change')
}

async function login() {
  if (loggingIn.value) return
  loggingIn.value = true
  try {
    const loggedIn = await login_flow().catch(handleSevereError)
    if (loggedIn) {
      clearPlayerFaceCache()
      invalidatePlayerFace(loggedIn.username, loggedIn.uuid)
      await setAccount(loggedIn)
      await refreshValues()
    }
  } finally {
    loggingIn.value = false
    addAccountModal.value?.hide?.()
    msDeviceModal.value?.hide?.()
  }
}

async function logout(id) {
  showCard.value = false
  await remove_user(id).catch(handleError)
  await refreshValues()
  if (!selectedAccount.value && accounts.value.length > 0) {
    await setAccount(accounts.value[0])
    await refreshValues()
  } else {
    window.dispatchEvent(new CustomEvent('winmoding:account-changed', { detail: null }))
    emit('change')
  }
}

function toggleMenu(override = true) {
  if (showCard.value || !override) showCard.value = false
  else {
    showCard.value = true
    refreshValues().catch(() => {})
  }
}

function handleClickOutside(event) {
  if (!showCard.value) return
  const target = event.target
  if (card.value && card.value.contains(target)) return
  if (button.value && button.value.contains(target)) return
  showCard.value = false
}

function handleKeydown(event) {
  if (event.key === 'Escape' && showCard.value) showCard.value = false
}

onMounted(() => {
  window.addEventListener('click', handleClickOutside)
  window.addEventListener('keydown', handleKeydown)
  refreshValues().catch(() => {})
  process_listener(async (e) => {
    if (e.event === 'launched') await refreshValues()
  })
    .then((fn) => {
      unlistenProcess = fn
    })
    .catch(() => {})
  listen('msa-device-code', (event) => {
    const payload = event.payload || {}
    if (payload.done) {
      msDeviceModal.value?.hide?.()
      return
    }
    msDeviceCode.value = String(payload.userCode || '')
    msDeviceUri.value = String(payload.verificationUri || 'https://www.microsoft.com/link')
    msDeviceOpenUri.value = String(
      payload.openUri || payload.verificationUri || 'https://www.microsoft.com/link',
    )
    msDeviceMessage.value = String(payload.message || '')
    msCopied.value = false
    addAccountModal.value?.hide?.()
    msDeviceModal.value?.show?.()
  })
    .then((fn) => {
      unlistenMs = fn
    })
    .catch(() => {})
})

onBeforeUnmount(() => {
  window.removeEventListener('click', handleClickOutside)
  window.removeEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  clearTimeout(msCopiedTimer)
  unlistenProcess()
  unlistenMs()
})
</script>

<style scoped lang="scss">
.accounts-shell {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  flex-shrink: 0;
  position: relative;
}

/* ---------- Sidebar trigger ---------- */
.account-trigger {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  min-width: 3rem;
  min-height: 3rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  color: var(--color-secondary);
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    transform 0.16s ease;

  &:hover {
    background: var(--color-button-bg);
    border-color: var(--color-button-bg);
  }

  &.open {
    background: var(--color-button-bg);
    border-color: var(--color-brand);
  }

  &.signed-out {
    border: 1px dashed var(--color-button-bg);
  }

  &.expanded {
    width: 100%;
    justify-content: flex-start;
    padding: 0.65rem;
  }
}

.trigger-face {
  width: 2.6rem;
  height: 2.6rem;
  border-radius: var(--radius-sm);
  object-fit: cover;
  image-rendering: pixelated;
  display: block;
  background: var(--color-button-bg);
  box-shadow: var(--shadow-inset-sm);
}

.trigger-placeholder {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: var(--radius-sm);
  background: var(--color-button-bg);
  color: var(--color-secondary);

  svg {
    width: 1.35rem;
    height: 1.35rem;
  }
}

/* ---------- Popover card (Modrinth-style menu) ---------- */
.account-card {
  position: absolute;
  top: 0.25rem;
  left: 5.25rem;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  width: 20rem;
  padding: 0.5rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-button-bg);
  background: var(--color-raised-bg);
  box-shadow: var(--shadow-raised), var(--shadow-floating);
  user-select: none;

  &.isolated {
    position: relative;
    top: 0;
    left: 0;
    width: 100%;
    box-shadow: none;
  }

  &.expanded {
    position: relative;
    top: 0;
    left: 0;
    width: 100%;
  }
}

.account-pop-enter-active,
.account-pop-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.account-pop-enter-from,
.account-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.985);
}

.current-account {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.55rem 0.6rem;
  border-radius: var(--radius-md);
  background: var(--color-button-bg);
  border: 1px solid transparent;
}

.current-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  line-height: 1.25;

  strong {
    color: var(--color-contrast);
    font-size: 0.95rem;
    font-weight: 700;
  }

  span {
    color: var(--color-secondary);
    font-size: 0.74rem;
    font-weight: 500;
  }
}

.licensed-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: var(--radius-max);
  background: var(--color-green-highlight);
  color: var(--color-green);
  flex-shrink: 0;

  svg {
    width: 0.95rem;
    height: 0.95rem;
  }
}

.face {
  border-radius: var(--radius-sm);
  object-fit: cover;
  image-rendering: pixelated;
  display: block;
  background: var(--color-button-bg);
  flex-shrink: 0;
  box-shadow: var(--shadow-inset-sm);
}

.face-lg {
  width: 2.35rem;
  height: 2.35rem;
}

.face-sm {
  width: 1.6rem;
  height: 1.6rem;
}

.account-list {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.menu-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  padding: 0.48rem 0.6rem;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-contrast);
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s ease;

  &:hover {
    background: var(--color-button-bg);
  }

  &:focus-visible {
    outline: 2px solid var(--color-brand);
    outline-offset: -2px;
  }
}

.row-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  line-height: 1.25;

  strong {
    font-size: 0.9rem;
    font-weight: 600;
  }
}

.row-sub {
  font-size: 0.72rem;
  color: var(--color-secondary);
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-arrow {
  width: 1rem;
  height: 1rem;
  color: var(--color-secondary);
  flex-shrink: 0;
  opacity: 0.75;
}

.row-remove-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: var(--radius-sm);
  color: var(--color-secondary);
  flex-shrink: 0;
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;

  svg {
    width: 0.95rem;
    height: 0.95rem;
  }

  &:hover {
    background: var(--color-red-highlight);
    color: var(--color-red);
  }
}

.menu-divider {
  height: 1px;
  background: var(--color-button-bg);
  margin: 0.2rem 0.35rem;
}

.add-account-row {
  .row-copy strong {
    color: var(--color-contrast);
    font-weight: 600;
  }
}

.add-circle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 50%;
  background: var(--color-button-bg);
  color: var(--color-secondary);
  flex-shrink: 0;

  svg {
    width: 0.95rem;
    height: 0.95rem;
  }
}

.add-account-row:hover .add-circle {
  background: var(--color-brand-highlight);
  color: var(--color-brand);
}

.menu-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding: 0.1rem 0.15rem 0;
}

.footer-action {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.38rem 0.5rem;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;

  svg {
    width: 0.85rem;
    height: 0.85rem;
  }

  &:hover {
    background: var(--color-button-bg);
    color: var(--color-contrast);
  }

  &.danger:hover {
    background: var(--color-red-highlight);
    color: var(--color-red);
  }
}

/* ---------- Signed out panel ---------- */
.signed-out-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.65rem 0.65rem 0.5rem;
}

.signed-out-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: var(--radius-md);
  background: var(--color-button-bg);
  color: var(--color-secondary);

  svg {
    width: 1.3rem;
    height: 1.3rem;
  }
}

.signed-out-copy {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  strong {
    color: var(--color-contrast);
    font-size: 1rem;
  }

  span {
    color: var(--color-secondary);
    font-size: 0.82rem;
    line-height: 1.35;
  }
}

.sign-in-main {
  width: 100%;
  justify-content: center;
  gap: 0.5rem;
  font-weight: 600;
}

/* ---------- Modals ---------- */
.wm-modal-body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1.25rem 1.5rem 1.4rem;
  width: min(27rem, 88vw);
  box-sizing: border-box;
}

.wm-modal-sub {
  margin: 0;
  color: var(--color-secondary);
  font-size: 0.88rem;
  line-height: 1.45;
}

.auth-methods {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.auth-method {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.72rem 0.8rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-button-bg);
  background: var(--color-bg);
  color: var(--color-contrast);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease,
    transform 0.14s ease;

  &:hover:not(:disabled) {
    border-color: var(--color-brand);
    background: var(--color-button-bg);
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.65;
    cursor: default;
  }

  &.microsoft {
    background: linear-gradient(120deg, rgba(16, 124, 16, 0.16), rgba(0, 164, 239, 0.16));
    border-color: rgba(0, 164, 239, 0.35);

    .method-icon {
      background: linear-gradient(135deg, #107c10, #00a4ef);
      color: #ffffff;
    }
  }
}

.method-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.35rem;
  height: 2.35rem;
  border-radius: var(--radius-md);
  background: var(--color-button-bg);
  color: var(--color-contrast);
  flex-shrink: 0;

  svg {
    width: 1.2rem;
    height: 1.2rem;
  }

  &.ely {
    background: var(--color-green-highlight);
    color: var(--color-green);
  }

  &.offline {
    background: var(--color-orange-highlight);
    color: var(--color-orange);
  }
}

.method-copy {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  min-width: 0;
  flex: 1;

  strong {
    font-size: 0.93rem;
    font-weight: 700;
  }

  span {
    font-size: 0.76rem;
    color: var(--color-secondary);
    line-height: 1.3;
  }
}

.method-arrow {
  width: 1.05rem;
  height: 1.05rem;
  color: var(--color-secondary);
  flex-shrink: 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.36rem;

  label {
    color: var(--color-contrast);
    font-size: 0.82rem;
    font-weight: 600;
  }
}

.wm-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.wm-input-icon {
  position: absolute;
  left: 0.7rem;
  width: 1rem;
  height: 1rem;
  color: var(--color-secondary);
  pointer-events: none;
}

.wm-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.62rem 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-button-bg) !important;
  background: var(--color-bg);
  color: var(--color-contrast);
  font-size: 0.92rem;
  outline: none;
  transition:
    border-color 0.14s ease,
    box-shadow 0.14s ease;

  &.with-icon {
    padding-left: 2.1rem;
  }

  &::placeholder {
    color: var(--color-secondary);
    opacity: 0.75;
  }

  &:focus {
    border-color: var(--color-brand) !important;
    box-shadow: 0 0 0 3px var(--color-brand-highlight);
  }
}

.field-error {
  margin: 0;
  color: var(--color-red);
  font-size: 0.8rem;
  font-weight: 600;
}

.wm-modal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.15rem;

  .btn {
    gap: 0.4rem;
  }
}

/* ---------- Microsoft device code ---------- */
.ms-code-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-button-bg);
  background: var(--color-bg);
}

.ms-code {
  font-family: var(--mono-font, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 1.65rem;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--color-contrast);
  user-select: all;
}

.ms-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.42rem 0.6rem;
  border-radius: var(--radius-sm);
  border: none;
  background: var(--color-button-bg);
  color: var(--color-contrast);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color 0.12s ease,
    color 0.12s ease;

  svg {
    width: 0.9rem;
    height: 0.9rem;
  }

  &:hover {
    background: var(--color-brand-highlight);
    color: var(--color-brand);
  }
}

.ms-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--color-link);
  font-size: 0.82rem;
  text-decoration: none;
  word-break: break-all;

  svg {
    width: 0.85rem;
    height: 0.85rem;
    flex-shrink: 0;
  }

  &:hover {
    text-decoration: underline;
  }
}

.ms-waiting {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--color-secondary);
  font-size: 0.84rem;
  font-weight: 500;
}

/* ---------- Spinner ---------- */
.mini-spinner {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  border: 2px solid var(--color-secondary);
  border-top-color: transparent;
  border-radius: 50%;
  flex-shrink: 0;
  animation: account-spin 0.7s linear infinite;

  &.dark {
    border-color: var(--color-contrast);
    border-top-color: transparent;
  }
}

@keyframes account-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mini-spinner,
  .account-pop-enter-active,
  .account-pop-leave-active {
    animation: none;
    transition: none;
  }
}
</style>
