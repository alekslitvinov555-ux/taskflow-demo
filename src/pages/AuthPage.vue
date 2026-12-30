<script setup>
import { computed, ref } from 'vue'
import { useAuthStore } from '../store/auth.js'
import '../css/secure.css'

const auth = useAuthStore()
const mode = ref('login')
const email = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)
const isLogin = computed(() => mode.value === 'login')

function switchMode() {
  mode.value = isLogin.value ? 'register' : 'login'
  error.value = ''
}

async function submit() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    await auth.authenticate(mode.value, email.value, password.value)
  } catch (problem) {
    error.value = problem.message
  } finally {
    busy.value = false
    password.value = ''
  }
}
</script>

<template>
  <div class="secure-page narrow">
    <h1>{{ isLogin ? 'Вхід' : 'Реєстрація' }}</h1>
    <p v-if="auth.notice" class="secure-notice" role="status">{{ auth.notice }}</p>
    <p v-if="error" class="secure-error" role="alert">{{ error }}</p>
    <form class="secure-card" @submit.prevent="submit">
      <label>
        Email
        <input v-model="email" type="email" autocomplete="email" required maxlength="254" />
      </label>
      <label>
        Пароль (від 12 символів)
        <input
          v-model="password"
          type="password"
          :autocomplete="isLogin ? 'current-password' : 'new-password'"
          required
          minlength="12"
          maxlength="128"
        />
      </label>
      <div class="secure-actions">
        <button class="secure-button" type="submit" :disabled="busy">
          {{ busy ? 'Зачекайте...' : isLogin ? 'Увійти' : 'Створити акаунт' }}
        </button>
        <button class="secure-button secondary" type="button" :disabled="busy" @click="switchMode">
          {{ isLogin ? 'Реєстрація' : 'У мене є акаунт' }}
        </button>
      </div>
    </form>
  </div>
</template>
