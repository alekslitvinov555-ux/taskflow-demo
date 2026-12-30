<script setup>
import { onMounted, ref } from 'vue'
import { projectsApi, tasksApi } from '../services/d1-client.js'

const projects = ref([])
const tasks = ref([])
const busy = ref(false)
const error = ref('')
const projectId = ref(null)
const taskId = ref(null)
const statusFilter = ref('')
const searchText = ref('')

const emptyProject = () => ({ name: '', description: '' })
const emptyTask = () => ({
  title: '',
  description: '',
  status: 'todo',
  priority: 'medium',
  projectId: null,
})
const project = ref(emptyProject())
const task = ref(emptyTask())

async function refresh() {
  const [projectRows, taskRows] = await Promise.all([
    projectsApi.list(),
    tasksApi.list({ status: statusFilter.value, q: searchText.value }),
  ])
  projects.value = projectRows
  tasks.value = taskRows
  if (task.value.projectId && !projectRows.some((row) => row.id === task.value.projectId)) {
    task.value.projectId = null
  }
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (problem) {
    error.value = problem.message || 'Не вдалося виконати запит.'
  } finally {
    busy.value = false
  }
}

function resetProject() {
  projectId.value = null
  project.value = emptyProject()
}

function resetTask() {
  taskId.value = null
  task.value = emptyTask()
}

function editProject(item) {
  projectId.value = item.id
  project.value = { name: item.name, description: item.description }
}

function editTask(item) {
  taskId.value = item.id
  task.value = {
    title: item.title,
    description: item.description,
    status: item.status,
    priority: item.priority,
    projectId: item.projectId,
  }
}

function projectName(id) {
  return projects.value.find((item) => item.id === id)?.name || 'Без проєкту'
}

function statusName(status) {
  return { todo: 'Заплановано', in_progress: 'У роботі', done: 'Виконано' }[status]
    || status
}

function priorityName(priority) {
  return { low: 'Низький', medium: 'Середній', high: 'Високий' }[priority]
    || priority
}

async function saveProject() {
  await run(async () => {
    if (projectId.value) await projectsApi.update(projectId.value, project.value)
    else await projectsApi.create(project.value)
    resetProject()
    await refresh()
  })
}

async function saveTask() {
  await run(async () => {
    if (taskId.value) await tasksApi.update(taskId.value, task.value)
    else await tasksApi.create(task.value)
    resetTask()
    await refresh()
  })
}

function deleteProject(item) {
  if (!window.confirm(`Видалити проєкт «${item.name}»?`)) return
  return run(async () => {
    await projectsApi.remove(item.id)
    if (projectId.value === item.id) resetProject()
    await refresh()
  })
}

function deleteTask(item) {
  if (!window.confirm(`Видалити завдання «${item.title}»?`)) return
  return run(async () => {
    await tasksApi.remove(item.id)
    if (taskId.value === item.id) resetTask()
    await refresh()
  })
}

function applyFilters() {
  return run(refresh)
}

function clearFilters() {
  statusFilter.value = ''
  searchText.value = ''
  return run(refresh)
}

onMounted(() => run(refresh))
</script>

<template>
  <f7-page name="server-data">
    <f7-navbar title="Дані D1" back-link="Назад" />
    <f7-block class="server-data">
      <div class="page-heading">
        <h1>Дані на сервері</h1>
        <p>Окремий приклад роботи TaskFlow з Cloudflare D1.</p>
      </div>

      <p v-if="error" class="server-error" role="alert">Помилка: {{ error }}</p>
      <p v-if="busy" class="server-loading" role="status">Завантаження...</p>
      <button class="action-button secondary" :disabled="busy" @click="run(refresh)">
        Оновити дані
      </button>

      <section class="data-section">
        <h2>Проєкти</h2>
        <form class="data-form" @submit.prevent="saveProject">
          <label>
            Назва проєкту
            <input v-model="project.name" required maxlength="100" placeholder="Наприклад, Навчання" />
          </label>
          <label>
            Опис
            <textarea v-model="project.description" maxlength="2000" rows="2" />
          </label>
          <div class="form-actions">
            <button class="action-button" :disabled="busy">
              {{ projectId ? 'Зберегти зміни' : 'Додати проєкт' }}
            </button>
            <button class="action-button secondary" type="button" :disabled="busy" @click="resetProject">
              Очистити
            </button>
          </div>
        </form>
        <div v-if="projects.length" class="data-list">
          <article v-for="item in projects" :key="item.id" class="data-card">
            <div>
              <h3>{{ item.name }}</h3>
              <p>{{ item.description || 'Опис не вказано' }}</p>
              <small>Створено: {{ new Date(item.createdAt).toLocaleString('uk-UA') }}</small>
            </div>
            <div class="card-actions">
              <button class="action-button secondary" :disabled="busy" @click="editProject(item)">Змінити</button>
              <button class="action-button danger" :disabled="busy" @click="deleteProject(item)">Видалити</button>
            </div>
          </article>
        </div>
        <p v-else class="empty-message">Проєктів поки немає.</p>
      </section>

      <section class="data-section">
        <h2>Завдання</h2>
        <form class="data-form" @submit.prevent="saveTask">
          <label>
            Назва завдання
            <input v-model="task.title" required maxlength="150" placeholder="Наприклад, Перевірити API" />
          </label>
          <label>
            Опис
            <textarea v-model="task.description" maxlength="2000" rows="2" />
          </label>
          <div class="form-grid">
            <label>
              Статус
              <select v-model="task.status">
                <option value="todo">Заплановано</option>
                <option value="in_progress">У роботі</option>
                <option value="done">Виконано</option>
              </select>
            </label>
            <label>
              Пріоритет
              <select v-model="task.priority">
                <option value="low">Низький</option>
                <option value="medium">Середній</option>
                <option value="high">Високий</option>
              </select>
            </label>
            <label>
              Проєкт
              <select v-model="task.projectId">
                <option :value="null">Без проєкту</option>
                <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
          </div>
          <div class="form-actions">
            <button class="action-button" :disabled="busy">
              {{ taskId ? 'Зберегти зміни' : 'Додати завдання' }}
            </button>
            <button class="action-button secondary" type="button" :disabled="busy" @click="resetTask">
              Очистити
            </button>
          </div>
        </form>

        <form class="filter-form" @submit.prevent="applyFilters">
          <label>
            Фільтр за статусом
            <select v-model="statusFilter">
              <option value="">Усі статуси</option>
              <option value="todo">Заплановано</option>
              <option value="in_progress">У роботі</option>
              <option value="done">Виконано</option>
            </select>
          </label>
          <label>
            Пошук за назвою або описом
            <input v-model="searchText" maxlength="100" placeholder="Введіть слово" />
          </label>
          <div class="form-actions">
            <button class="action-button" :disabled="busy">Знайти</button>
            <button class="action-button secondary" type="button" :disabled="busy" @click="clearFilters">
              Скинути
            </button>
          </div>
        </form>

        <div v-if="tasks.length" class="data-list">
          <article v-for="item in tasks" :key="item.id" class="data-card">
            <div>
              <h3>{{ item.title }}</h3>
              <p>{{ item.description || 'Опис не вказано' }}</p>
              <p class="task-meta">{{ statusName(item.status) }} · {{ priorityName(item.priority) }} · {{ projectName(item.projectId) }}</p>
              <small>Створено: {{ new Date(item.createdAt).toLocaleString('uk-UA') }}</small>
            </div>
            <div class="card-actions">
              <button class="action-button secondary" :disabled="busy" @click="editTask(item)">Змінити</button>
              <button class="action-button danger" :disabled="busy" @click="deleteTask(item)">Видалити</button>
            </div>
          </article>
        </div>
        <p v-else class="empty-message">За цими умовами завдань немає.</p>
      </section>
    </f7-block>
  </f7-page>
</template>

<style scoped>
.server-data { max-width: 900px; margin: 0 auto; padding-bottom: 32px; }
.page-heading { margin: 14px 0 22px; }
.page-heading h1 { margin: 0 0 6px; font-size: 25px; }
.page-heading p, .data-card p { color: #64748b; }
.data-section { margin-top: 28px; }
.data-section h2 { margin-bottom: 12px; font-size: 20px; }
.data-form, .filter-form, .data-card {
  display: grid;
  gap: 12px;
  padding: 16px;
  margin: 12px 0;
  border: 1px solid #d9e0ea;
  border-radius: 12px;
  background: #fff;
}
.data-form label, .filter-form label { display: grid; gap: 6px; font-size: 14px; }
.data-form input, .data-form textarea, .data-form select, .filter-form input, .filter-form select {
  box-sizing: border-box;
  width: 100%;
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #aeb9c8;
  border-radius: 6px;
  background: white;
  color: #1f2937;
  font: inherit;
}
.form-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.form-actions, .card-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.action-button { width: auto; min-height: 38px; padding: 8px 12px; border: 0; border-radius: 6px; background: #2563eb; color: white; cursor: pointer; }
.action-button.secondary { border: 1px solid #b8c4d3; background: #f8fafc; color: #334155; }
.action-button.danger { background: #b91c1c; }
.action-button:disabled { opacity: .55; cursor: default; }
.data-card { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
.data-card h3 { margin: 0 0 5px; }
.data-card p { margin: 5px 0; overflow-wrap: anywhere; }
.data-card small { color: #64748b; }
.task-meta { font-size: 13px; }
.server-error { padding: 12px; border-radius: 8px; background: #fee2e2; color: #991b1b; }
.server-loading, .empty-message { color: #64748b; }
@media (max-width: 620px) {
  .form-grid { grid-template-columns: 1fr; }
  .data-card { grid-template-columns: 1fr; }
  .card-actions { margin-top: 4px; }
}
</style>
