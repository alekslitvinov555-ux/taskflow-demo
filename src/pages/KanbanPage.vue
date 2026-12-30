<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { discard, enqueue, readBoard } from '../services/boardDb.js'
import { session } from '../services/secureApi.js'
import { isStatusConflict } from '../services/statusConflict.js'
import { syncBoard } from '../services/syncBoard.js'
import '../css/secure.css'

const props = defineProps({ owner: { type: String, required: true } })
// Токен цього власника: пізніша зміна акаунта не вплине на розпочатий обмін.
const token = session.get()
const columns = [
  { status: 'todo', name: 'Нові' },
  { status: 'in_progress', name: 'У роботі' },
  { status: 'done', name: 'Виконано' },
]

const cards = ref([])
const pending = ref([])
const online = ref(navigator.onLine)
const syncing = ref(false)
const error = ref('')

const conflictCount = computed(() => pending.value.filter(isStatusConflict).length)
const problems = computed(() => pending.value.filter((edit) => edit.issue))
const board = computed(() => cards.value.map((card) => {
  const edit = pending.value.find((item) => item.taskId === card.id)
  if (!edit) return card
  // Конфліктна картка показує стан сервера, а не відкладений вибір.
  return edit.issue
    ? { ...card, locked: true, note: isStatusConflict(edit) ? 'Конфлікт' : 'Недоступна' }
    : { ...card, locked: true, note: 'Очікує', status: edit.status }
}))
const columnName = (status) => columns.find((column) => column.status === status)?.name

async function refresh() {
  const state = await readBoard(props.owner)
  cards.value = state.cards
  pending.value = state.pending
}

async function sync() {
  syncing.value = true
  error.value = ''
  try {
    await syncBoard(props.owner, token)
  } catch (problem) {
    error.value = problem.message
  } finally {
    await refresh()
    syncing.value = false
  }
}

async function move(card, event) {
  const status = event.target.value
  try {
    await enqueue(props.owner, card, status)
  } catch {
    error.value = 'Попередню зміну цієї картки ще не узгоджено.'
  }
  await refresh()
  if (online.value) await sync()
}

async function accept(edit) {
  await discard(props.owner, edit)
  await refresh()
  if (online.value) await sync()
}

function connected() {
  online.value = true
  sync()
}
function disconnected() {
  online.value = false
}

onMounted(async () => {
  window.addEventListener('online', connected)
  window.addEventListener('offline', disconnected)
  await refresh()
  await sync()
})
onUnmounted(() => {
  window.removeEventListener('online', connected)
  window.removeEventListener('offline', disconnected)
})
</script>

<template>
  <div class="secure-page board-page">
    <div class="secure-row board-state">
      <span role="status">{{ online ? 'Онлайн' : 'Офлайн' }} · У черзі: {{ pending.length }} · Конфліктів: {{ conflictCount }}</span>
      <button class="secure-button secondary" type="button" :disabled="syncing" @click="sync">Синхронізувати</button>
    </div>
    <p v-if="error" class="secure-error" role="alert">{{ error }}</p>

    <div v-for="edit in problems" :key="edit.key" class="secure-notice board-problem" role="alert">
      <span><strong>{{ edit.title }}</strong> · {{ edit.issue }}</span>
      <span>Ваш вибір: {{ columnName(edit.status) }}.</span>
      <button class="secure-button" type="button" @click="accept(edit)">Прийняти стан сервера</button>
    </div>

    <div class="board">
      <section v-for="column in columns" :key="column.status" class="board-column">
        <h2>{{ column.name }}</h2>
        <article
          v-for="card in board.filter((item) => item.status === column.status)"
          :key="card.id"
          class="secure-card board-card"
        >
          <strong>{{ card.title }}</strong>
          <small v-if="card.note">{{ card.note }}</small>
          <label>
            Статус
            <select :value="card.status" :disabled="card.locked" @change="move(card, $event)">
              <option v-for="item in columns" :key="item.status" :value="item.status">{{ item.name }}</option>
            </select>
          </label>
        </article>
        <p v-if="!board.some((item) => item.status === column.status)">Немає карток</p>
      </section>
    </div>
  </div>
</template>
