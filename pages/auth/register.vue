<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import Container from '../../components/layout/Container.vue'
import Button from '../../components/ui/Button.vue'
import { useAuth } from '../../composables/useAuth'
import { useToast } from '../../composables/useToast'
import { Eye, EyeOff, Lock, UserCheck, Check, X, Loader2 } from 'lucide-vue-next'

const router = useRouter()
const { register, checkUsernameAvailability } = useAuth()
const { t } = useI18n()
const { success, error } = useToast()

const username = ref('')
const displayName = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)

// Real-time username states
const isUsernameAvailable = ref<boolean | null>(null)
const isCheckingUsername = ref(false)
const usernameValidationHint = ref<string | null>(null)
const isSubmitting = ref(false)
const formError = ref<string | null>(null)

// Client-side cache for instant feedback
const usernameCache = new Map<string, boolean>()
let checkSequence = 0
let debounceTimer: ReturnType<typeof setTimeout> | null = null

watch(username, (val) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }

  const clean = val.trim().toLowerCase()

  // 1. Empty input -> reset states
  if (!clean) {
    isUsernameAvailable.value = null
    isCheckingUsername.value = false
    usernameValidationHint.value = null
    return
  }

  // 2. Client-side length check
  if (clean.length < 3) {
    isUsernameAvailable.value = null
    isCheckingUsername.value = false
    usernameValidationHint.value = t('auth.register.usernameTooShort')
    return
  }

  // 3. Client-side pattern check
  if (!/^[a-z0-9_-]{3,30}$/.test(clean)) {
    isUsernameAvailable.value = false
    isCheckingUsername.value = false
    usernameValidationHint.value = t('auth.register.usernameInvalidFormat')
    return
  }

  // Clear format hints once pattern is valid
  usernameValidationHint.value = null

  // 4. Instant cache hit check (0ms response)
  if (usernameCache.has(clean)) {
    isUsernameAvailable.value = usernameCache.get(clean)!
    isCheckingUsername.value = false
    return
  }

  // 5. Real-time debounced query with sequence lock
  const seq = ++checkSequence
  isCheckingUsername.value = true

  debounceTimer = setTimeout(async () => {
    try {
      const available = await checkUsernameAvailability(clean)
      if (seq === checkSequence) {
        usernameCache.set(clean, available)
        isUsernameAvailable.value = available
        isCheckingUsername.value = false
      }
    } catch {
      if (seq === checkSequence) {
        isCheckingUsername.value = false
      }
    }
  }, 100)
})

onUnmounted(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})

const isUsernameValid = computed(() => {
  const clean = username.value.trim().toLowerCase()
  return clean.length >= 3 && /^[a-z0-9_-]{3,30}$/.test(clean) && isUsernameAvailable.value === true
})

async function handleRegister() {
  formError.value = null

  const cleanUsername = username.value.trim().toLowerCase()
  if (!cleanUsername || cleanUsername.length < 3) {
    formError.value = t('auth.register.usernameRule')
    return
  }

  if (isUsernameAvailable.value === false) {
    formError.value = t('auth.register.usernameTaken')
    return
  }

  if (password.value !== confirmPassword.value) {
    formError.value = t('auth.register.passwordMismatch')
    return
  }

  if (password.value.length < 6) {
    formError.value = t('auth.register.passwordRule')
    return
  }

  isSubmitting.value = true
  try {
    const user = await register({
      username: cleanUsername,
      password: password.value,
      displayName: displayName.value.trim() || undefined
    })
    success(t('auth.register.accountCreated'), t('auth.register.welcomeUser', { username: user.username || cleanUsername }))
    router.push('/repositories')
  } catch (err: any) {
    const msg = err?.data?.statusMessage || err?.statusMessage || err?.message || t('auth.register.registrationFailed')
    formError.value = msg
    error(t('auth.register.registrationFailed'), msg)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <Container class="max-w-md py-12">
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div class="text-center space-y-1.5">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {{ t('auth.register.title') }}
        </h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          {{ t('auth.register.subtitle') }}
        </p>
      </div>

      <div
        v-if="formError"
        class="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-300 font-medium"
      >
        {{ formError }}
      </div>

      <form @submit.prevent="handleRegister" class="space-y-4">
        <!-- Real-Time Username Input -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="register-username" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {{ t('auth.register.username') }}
            </label>

            <!-- Real-Time Status Indicators -->
            <div class="flex items-center gap-1.5 text-[11px]">
              <span v-if="isCheckingUsername" class="inline-flex items-center gap-1 text-slate-400">
                <Loader2 class="h-3 w-3 animate-spin text-blue-500" />
                <span>{{ t('auth.register.checkingUsername') }}</span>
              </span>

              <span
                v-else-if="isUsernameAvailable === true"
                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold"
              >
                <Check class="h-3 w-3" />
                <span>{{ t('auth.register.usernameAvailable') }}</span>
              </span>

              <span
                v-else-if="isUsernameAvailable === false"
                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 font-semibold"
              >
                <X class="h-3 w-3" />
                <span>{{ t('auth.register.usernameTaken') }}</span>
              </span>

              <span
                v-else-if="usernameValidationHint"
                class="text-amber-600 dark:text-amber-400 font-medium"
              >
                {{ usernameValidationHint }}
              </span>
            </div>
          </div>

          <div class="relative">
            <span class="absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400 text-xs font-mono pointer-events-none">@</span>

            <input
              id="register-username"
              v-model="username"
              type="text"
              autocomplete="username"
              :placeholder="t('auth.register.usernamePlaceholder')"
              required
              class="w-full ps-7 pe-9 py-2.5 text-sm rounded-xl border bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 font-mono transition-colors"
              :class="{
                'border-emerald-500 focus:ring-emerald-500/20 focus:border-emerald-600': isUsernameAvailable === true,
                'border-red-500 focus:ring-red-500/20 focus:border-red-600': isUsernameAvailable === false,
                'border-slate-300 dark:border-slate-700 focus:ring-blue-500': isUsernameAvailable === null
              }"
            />

            <!-- Trailing Status Icon -->
            <div class="absolute inset-y-0 end-0 flex items-center pe-3 pointer-events-none">
              <Loader2 v-if="isCheckingUsername" class="h-4 w-4 animate-spin text-blue-500" />
              <Check v-else-if="isUsernameAvailable === true" class="h-4 w-4 text-emerald-600" />
              <X v-else-if="isUsernameAvailable === false" class="h-4 w-4 text-red-600" />
            </div>
          </div>

          <p class="text-[11px] text-slate-400">
            {{ t('auth.register.usernameRule') }}
          </p>
        </div>

        <!-- Display Name -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="register-display-name" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {{ t('auth.register.displayName') }}
            </label>
            <span class="text-[11px] text-slate-400">{{ t('auth.register.optional') }}</span>
          </div>

          <div class="relative">
            <span class="absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400 pointer-events-none">
              <UserCheck class="w-4 h-4" />
            </span>
            <input
              id="register-display-name"
              v-model="displayName"
              type="text"
              autocomplete="name"
              :placeholder="t('auth.register.displayNamePlaceholder')"
              class="w-full ps-9 pe-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            />
          </div>
        </div>

        <!-- Password -->
        <div class="space-y-1.5">
          <label for="register-password" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {{ t('auth.register.password') }}
          </label>

          <div class="relative">
            <span class="absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400 pointer-events-none">
              <Lock class="w-4 h-4" />
            </span>

            <input
              id="register-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :placeholder="t('auth.register.passwordPlaceholder')"
              required
              minlength="6"
              class="w-full ps-9 pe-10 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            />

            <button
              type="button"
              :aria-label="showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')"
              class="absolute inset-y-0 end-0 flex items-center pe-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="w-4 h-4" />
              <Eye v-else class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Confirm Password -->
        <div class="space-y-1.5">
          <label for="register-confirm-password" class="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {{ t('auth.register.confirmPassword') }}
          </label>

          <div class="relative">
            <span class="absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400 pointer-events-none">
              <Lock class="w-4 h-4" />
            </span>

            <input
              id="register-confirm-password"
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :placeholder="t('auth.register.confirmPasswordPlaceholder')"
              required
              minlength="6"
              class="w-full ps-9 pe-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            />
          </div>
        </div>

        <!-- Submit Button -->
        <Button
          type="submit"
          variant="primary"
          class="w-full justify-center py-2.5"
          :loading="isSubmitting"
          :disabled="isSubmitting || isUsernameAvailable === false || isCheckingUsername"
        >
          {{ t('auth.register.submit') }}
        </Button>
      </form>

      <div class="pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
        {{ t('auth.register.hasAccount') }}
        <NuxtLink to="/auth/login" class="text-blue-600 dark:text-blue-400 font-semibold hover:underline ms-1">
          {{ t('auth.register.signIn') }}
        </NuxtLink>
      </div>
    </div>
  </Container>
</template>
