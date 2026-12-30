<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import AuthPage from './pages/AuthPage.vue'
import SecureWorkspace from './pages/SecureWorkspace.vue'
import { useAuthStore } from './store/auth.js'

const auth = useAuthStore()
const error = ref('')
const unauthorized = () => auth.reset('Сеанс завершився. Увійдіть знову.')

onMounted(async () => {
  window.addEventListener('taskflow:unauthorized', unauthorized)
  try {
    await auth.restore()
  } catch (problem) {
    error.value = problem.message
  }
})
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized))
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="!auth.ready">Перевірка сеансу...</f7-block>
        <f7-block v-else-if="error" role="alert">
          {{ error }} Оновіть сторінку після відновлення зв’язку.
        </f7-block>
        <SecureWorkspace v-else-if="auth.authenticated" :key="auth.user.id" />
        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>
