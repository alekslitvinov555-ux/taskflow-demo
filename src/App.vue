<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import AuthPage from './pages/AuthPage.vue'
import KanbanPage from './pages/KanbanPage.vue'
import SecureWorkspace from './pages/SecureWorkspace.vue'
import { useAuthStore } from './store/auth.js'
import './css/secure.css'

const auth = useAuthStore()
const error = ref('')
const busy = ref(false)
const section = ref('board')
const unauthorized = () => auth.reset('Сеанс завершився. Увійдіть знову.')

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (problem) {
    error.value = problem.message
  } finally {
    busy.value = false
  }
}
const restore = () => run(() => auth.restore())
const logout = () => run(async () => {
  await auth.logout()
  section.value = 'board'
})

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized)
  restore()
})
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized))
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="!auth.ready">Перевірка сеансу...</f7-block>
        <template v-else-if="auth.authenticated">
          <div class="secure-nav">
            <div class="secure-card secure-row">
              <span>Ви увійшли як <strong>{{ auth.user.email }}</strong></span>
              <button class="secure-button secondary" type="button" :disabled="busy" @click="logout">Вийти</button>
            </div>
            <p v-if="error" class="secure-error" role="alert">{{ error }}</p>
            <div class="secure-actions">
              <button
                v-for="(name, key) in { board: 'Дошка', workspace: 'Завдання і проєкти' }"
                :key="key"
                class="secure-button"
                :class="{ secondary: section !== key }"
                type="button"
                :aria-pressed="section === key"
                @click="section = key"
              >{{ name }}</button>
            </div>
          </div>
          <KanbanPage v-if="section === 'board'" :key="auth.user.id" :owner="auth.user.id" />
          <SecureWorkspace v-else :key="auth.user.id" />
        </template>
        <div v-else-if="error" class="secure-page narrow">
          <p class="secure-error" role="alert">{{ error }} Дошка відкриється після перевірки сеансу.</p>
          <button class="secure-button" type="button" :disabled="busy" @click="restore">Повторити</button>
        </div>
        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>
