<script setup>
import { computed, onMounted, ref } from 'vue'
import { api } from '../services/secureApi.js'
import { useAuthStore } from '../store/auth.js'
import '../css/secure.css'

const statusNames = { todo: 'Заплановано', in_progress: 'У роботі', done: 'Виконано' }
const priorityNames = { low: 'Низький', medium: 'Середній', high: 'Високий' }

const auth = useAuthStore()
const kind = ref('tasks')
const tasks = ref([])
const projects = ref([])
const editing = ref(null)
const error = ref('')
const busy = ref(false)

const emptyForm = () => ({
  title: '', description: '', status: 'todo', priority: 'medium', projectId: null,
})
const form = ref(emptyForm())
const isTasks = computed(() => kind.value === 'tasks')
const rows = computed(() => (isTasks.value ? tasks.value : projects.value))

function reset() {
  editing.value = null
  form.value = emptyForm()
}

async function load() {
  const [projectRows, taskRows] = await Promise.all([api('/projects'), api('/tasks')])
  projects.value = projectRows
  tasks.value = taskRows
}

async function run(action) {
  if (busy.value) return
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

function edit(row) {
  editing.value = row.id
  form.value = {
    title: row.title ?? row.name,
    description: row.description,
    status: row.status ?? 'todo',
    priority: row.priority ?? 'medium',
    projectId: row.projectId ?? null,
  }
}

function save() {
  return run(async () => {
    const { title, description, status, priority, projectId } = form.value
    const data = isTasks.value
      ? { title, description, status, priority, projectId }
      : { name: title, description }
    const path = `/${kind.value}`
    if (editing.value) await api(`${path}/${editing.value}`, 'PUT', data)
    else await api(path, 'POST', data)
    reset()
    await load()
  })
}

function remove(row) {
  if (!window.confirm(`Видалити «${row.title ?? row.name}»?`)) return
  return run(async () => {
    await api(`/${kind.value}/${row.id}`, 'DELETE')
    if (editing.value === row.id) reset()
    await load()
  })
}

function details(row) {
  const project = projects.value.find((item) => item.id === row.projectId)
  return [
    statusNames[row.status], priorityNames[row.priority], project?.name ?? 'Без проєкту',
  ].join(' · ')
}

onMounted(() => run(load))
</script>

<template>
  <div class="secure-page">
    <div class="secure-card secure-row">
      <span>Ви увійшли як <strong>{{ auth.user.email }}</strong></span>
      <button class="secure-button secondary" type="button" :disabled="busy" @click="run(() => auth.logout())">
        Вийти
      </button>
    </div>
    <p v-if="error" class="secure-error" role="alert">{{ error }}</p>

    <form class="secure-card" @submit.prevent="save">
      <label>
        Розділ
        <select v-model="kind" :disabled="busy" @change="reset">
          <option value="tasks">Завдання</option>
          <option value="projects">Проєкти</option>
        </select>
      </label>
      <label>
        Назва
        <input v-model="form.title" required :maxlength="isTasks ? 150 : 100" />
      </label>
      <label>
        Опис
        <textarea v-model="form.description" maxlength="2000" rows="2" />
      </label>
      <div v-if="isTasks" class="secure-grid">
        <label>
          Статус
          <select v-model="form.status">
            <option v-for="(name, value) in statusNames" :key="value" :value="value">{{ name }}</option>
          </select>
        </label>
        <label>
          Пріоритет
          <select v-model="form.priority">
            <option v-for="(name, value) in priorityNames" :key="value" :value="value">{{ name }}</option>
          </select>
        </label>
        <label>
          Проєкт
          <select v-model="form.projectId">
            <option :value="null">Без проєкту</option>
            <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
      </div>
      <div class="secure-actions">
        <button class="secure-button" type="submit" :disabled="busy">{{ editing ? 'Зберегти' : 'Створити' }}</button>
        <button class="secure-button secondary" type="button" :disabled="busy" @click="reset">Скасувати</button>
      </div>
    </form>

    <h2>{{ isTasks ? 'Мої завдання' : 'Мої проєкти' }}</h2>
    <article v-for="row in rows" :key="row.id" class="secure-card secure-row">
      <div class="secure-item">
        <strong>{{ row.title ?? row.name }}</strong>
        <p v-if="row.description">{{ row.description }}</p>
        <p v-if="isTasks">{{ details(row) }}</p>
      </div>
      <div class="secure-actions">
        <button class="secure-button secondary" type="button" :disabled="busy" @click="edit(row)">Змінити</button>
        <button class="secure-button danger" type="button" :disabled="busy" @click="remove(row)">Видалити</button>
      </div>
    </article>
    <p v-if="!rows.length && !busy">Записів поки немає.</p>
  </div>
</template>
