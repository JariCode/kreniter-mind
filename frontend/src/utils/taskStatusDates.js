// Keeps a task's startDate/completedDate consistent with the group of the
// column it sits in, regardless of which UI path moved it (the edit form,
// the card's status menu, or drag-and-drop between board columns). A task
// has no status field of its own: `status` here is its column's group
// (todo / in-progress / completed). Moving a task out of the Completed
// group clears completedDate. `today` is injected so a single call site
// can reuse the same "today" string/Date for every field it fills in.
export function resolveTaskStatusDates(
  { status, startDate, completedDate },
  today
) {
  if (status === 'completed') {
    return {
      status,
      startDate: startDate || today,
      completedDate: completedDate || today,
    }
  }

  if (status === 'in-progress') {
    return {
      status,
      startDate: startDate || today,
      completedDate: null,
    }
  }

  return {
    status: status || 'todo',
    startDate: startDate || null,
    completedDate: null,
  }
}
