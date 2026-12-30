import { openDB } from 'idb'

const database = openDB('taskflow-board-v12', 1, {
  upgrade(db) {
    // Останній підтверджений сервером список карток власника.
    db.createObjectStore('snapshots', { keyPath: 'owner' })
    // Одна незавершена зміна на картку власника.
    db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] })
  },
})

const ownerRange = (owner) => IDBKeyRange.bound([owner], [owner, []])

export async function readBoard(owner) {
  const tx = (await database).transaction(['snapshots', 'outbox'])
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').getAll(ownerRange(owner)),
    tx.done,
  ])
  return { cards: snapshot?.cards ?? [], pending }
}

export async function enqueue(owner, card, status) {
  // add() відхилить другу зміну, доки попередню не узгоджено.
  await (await database).add('outbox', {
    owner,
    taskId: card.id,
    key: crypto.randomUUID(),
    title: card.title,
    status,
    version: card.status_version,
    issue: '',
  })
}

export async function settle(owner, decisions, cards) {
  const tx = (await database).transaction(['snapshots', 'outbox'], 'readwrite')
  const outbox = tx.objectStore('outbox')
  tx.objectStore('snapshots').put({ owner, cards })
  for (const { edit, issue, issueStatus } of decisions) {
    const id = [owner, edit.taskId]
    const current = await outbox.get(id)
    // Рішення стосується лише тієї зміни, яку було надіслано.
    if (current?.key !== edit.key) continue
    if (issue) outbox.put({ ...current, issue, issueStatus })
    else outbox.delete(id)
  }
  await tx.done
}

export async function discard(owner, edit) {
  const tx = (await database).transaction('outbox', 'readwrite')
  const id = [owner, edit.taskId]
  const current = await tx.store.get(id)
  if (current?.key === edit.key) tx.store.delete(id)
  await tx.done
}
