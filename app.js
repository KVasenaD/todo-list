"use strict";

// Массив в памяти остаётся источником данных даже при недоступном хранилище.
const initialState = taskStorage.loadTasks();
let tasks = initialState.tasks;
let nextTaskId = 1;
let currentFilter = "all";
let editingTaskId = null;

const form = document.querySelector(".task-form");
const taskInput = document.querySelector("#new-task");
const taskList = document.querySelector(".task-list");
const taskTemplate = document.querySelector("#task-template");
const emptyState = document.querySelector(".empty-state");
const totalCount = document.querySelector(".task-board__total");
const filterCount = document.querySelector(".filter__count");
const remainingCount = document.querySelector("#remaining-count strong");
const progressPercent = document.querySelector("#progress-percent");
const progressBar = document.querySelector(".progress-bar");
const progressSummary = document.querySelector("#progress-summary");
const progressMessage = document.querySelector("#progress-message");
const storageNotice = document.querySelector("#storage-notice");
const filters = document.querySelector(".filters");
const clearCompletedButton = document.querySelector(".button--clear");

function createTaskId() {
  let id;
  do {
    id = `task-${nextTaskId++}`;
  } while (tasks.some((task) => task.id === id));
  return id;
}

function addTask(title) {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) return false;

  tasks.push({ id: createTaskId(), title: trimmedTitle, completed: false });
  return true;
}

function setTaskCompleted(id, completed) {
  const task = tasks.find((item) => item.id === id);
  if (task) task.completed = completed;
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
}

function renameTask(id, title) {
  const task = tasks.find((item) => item.id === id);
  const trimmedTitle = title.trim();
  if (!task || !trimmedTitle) return false;
  task.title = trimmedTitle;
  return true;
}

function clearCompletedTasks() {
  tasks = tasks.filter((task) => !task.completed);
}

function matchesCurrentFilter(task) {
  if (currentFilter === "active") return !task.completed;
  if (currentFilter === "completed") return task.completed;
  return true;
}

function getTaskWord(count) {
  const lastTwoDigits = count % 100;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return "задач";
  if (count % 10 === 1) return "задача";
  if (count % 10 >= 2 && count % 10 <= 4) return "задачи";
  return "задач";
}

function getProgressMessage(total, completed) {
  if (total === 0) return "Начни с одной задачи!";
  if (completed === 0) return "Первый шаг уже впереди!";
  if (completed === total) return "Всё готово. Отличная работа!";
  if (completed / total >= 0.5) return "Ты уже на полпути к цели!";
  return "Отличное начало!";
}

function createTaskElement(task) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.taskId = task.id;
  row.querySelector(".task__checkbox").name = task.id;
  return row;
}

function updateTaskElement(row, task) {
  const checkbox = row.querySelector(".task__checkbox");
  checkbox.checked = task.completed;
  row.querySelector(".task__text").textContent = task.title;
  row.querySelector("[data-action='delete']").setAttribute("aria-label", `Удалить задачу «${task.title}»`);
  row.querySelector("[data-action='edit']").setAttribute("aria-label", `Редактировать задачу «${task.title}»`);

  const editForm = row.querySelector(".task__edit-form");
  const isEditing = task.id === editingTaskId;
  if (isEditing && editForm.hidden) {
    const input = editForm.querySelector("input");
    input.value = task.title;
    input.setCustomValidity("");
    input.removeAttribute("aria-invalid");
  }
  editForm.setAttribute("aria-label", `Редактирование задачи «${task.title}»`);
  editForm.hidden = !isEditing;
  row.querySelector(".task__label").hidden = isEditing;
  row.querySelector(".task__actions").hidden = isEditing;
  row.hidden = !matchesCurrentFilter(task);
}

function renderTaskList() {
  const existingRows = new Map(
    Array.from(taskList.children, (row) => [row.dataset.taskId, row]),
  );

  for (const task of tasks) {
    let row = existingRows.get(task.id);
    if (!row) {
      row = createTaskElement(task);
      taskList.append(row);
    }
    updateTaskElement(row, task);
    existingRows.delete(task.id);
  }

  // Существующие строки остаются на месте, поэтому их элементы сохраняют фокус.
  for (const row of existingRows.values()) row.remove();
  const isEmpty = !tasks.some(matchesCurrentFilter);
  taskList.hidden = isEmpty;
  emptyState.hidden = !isEmpty;
  const emptyMessages = {
    all: ["Здесь начнётся твой план", "Добавь первую задачу — и стань на шаг ближе к цели."],
    active: ["Активных задач нет", "Можно выдохнуть или добавить новую задачу."],
    completed: ["Пока нет готовых задач", "Отметь выполненную задачу — она появится здесь."],
  };
  const [heading, description] = emptyMessages[currentFilter];
  emptyState.querySelector("h3").textContent = heading;
  emptyState.querySelector("p").textContent = description;
}

function renderStatistics() {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const remaining = total - completed;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  totalCount.textContent = `${total} ${getTaskWord(total)}`;
  filterCount.textContent = total;
  remainingCount.textContent = `${remaining} ${getTaskWord(remaining)}`;
  progressPercent.textContent = percent;
  progressBar.value = percent;
  progressBar.textContent = `${percent}%`;
  progressBar.setAttribute("aria-valuetext", `Выполнено ${completed} из ${total} задач, ${percent}%`);

  const summaryCount = document.createElement("strong");
  summaryCount.textContent = `${completed} из ${total}`;
  progressSummary.replaceChildren("Выполнено задач: ", summaryCount);
  progressMessage.textContent = getProgressMessage(total, completed);
  clearCompletedButton.disabled = completed === 0;
}

function render() {
  const focusedRow = document.activeElement.closest(".task");
  const visibleRows = Array.from(taskList.children).filter((row) => !row.hidden);
  const focusedIndex = visibleRows.indexOf(focusedRow);
  if (!tasks.some((task) => task.id === editingTaskId && matchesCurrentFilter(task))) {
    editingTaskId = null;
  }
  renderTaskList();
  renderStatistics();
  for (const button of filters.querySelectorAll("[data-filter]")) {
    const isActive = button.dataset.filter === currentFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }

  // Если строка удалена или ушла из фильтра, фокус остаётся в рабочем интерфейсе.
  if (focusedRow && (!focusedRow.isConnected || focusedRow.hidden)) {
    const candidates = [
      ...visibleRows.slice(focusedIndex + 1),
      ...visibleRows.slice(0, focusedIndex).reverse(),
    ];
    const nextRow = candidates.find((row) => row.isConnected && !row.hidden);
    const nextControl = nextRow?.querySelector(
      nextRow.dataset.taskId === editingTaskId ? ".task__edit-input" : ".task__checkbox",
    );
    (nextControl || taskInput).focus();
  }
}

function startEditing(row) {
  editingTaskId = row.dataset.taskId;
  render();
  const input = row.querySelector(".task__edit-input");
  input.focus();
  input.select();
}

function cancelEditing(row) {
  editingTaskId = null;
  render();
  row.querySelector("[data-action='edit']").focus();
}

function showStorageNotice(message) {
  storageNotice.hidden = !message;
  storageNotice.textContent = message || "";
}

function persistAndRender() {
  const result = taskStorage.saveTasks(tasks);
  showStorageNotice(result.error);
  render();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!addTask(taskInput.value)) {
    taskInput.focus();
    return;
  }
  persistAndRender();
  taskInput.value = "";
  taskInput.focus();
});

taskList.addEventListener("change", (event) => {
  if (!event.target.matches(".task__checkbox")) return;
  const row = event.target.closest(".task");
  setTaskCompleted(row.dataset.taskId, event.target.checked);
  persistAndRender();
});

taskList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const row = button.closest(".task");
  if (button.dataset.action === "edit") startEditing(row);
  if (button.dataset.action === "cancel") cancelEditing(row);
  if (button.dataset.action === "delete") {
    deleteTask(row.dataset.taskId);
    persistAndRender();
  }
});

taskList.addEventListener("submit", (event) => {
  if (!event.target.matches(".task__edit-form")) return;
  event.preventDefault();
  const row = event.target.closest(".task");
  const input = event.target.querySelector("input");
  if (!renameTask(row.dataset.taskId, input.value)) {
    input.setCustomValidity("Введите название задачи — оно не может быть пустым.");
    input.setAttribute("aria-invalid", "true");
    input.reportValidity();
    input.focus();
    return;
  }
  editingTaskId = null;
  persistAndRender();
  row.querySelector("[data-action='edit']").focus();
});

taskList.addEventListener("input", (event) => {
  if (!event.target.matches(".task__edit-input")) return;
  event.target.setCustomValidity("");
  event.target.removeAttribute("aria-invalid");
});

taskList.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.isComposing) return;
  const row = event.target.closest(".task");
  if (row?.dataset.taskId !== editingTaskId) return;
  event.preventDefault();
  cancelEditing(row);
});

filters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button || button.dataset.filter === currentFilter) return;
  currentFilter = button.dataset.filter;
  render();
});

clearCompletedButton.addEventListener("click", () => {
  const completed = tasks.filter((task) => task.completed).length;
  if (completed === 0 || !window.confirm(`Удалить выполненные задачи (${completed})? Это действие нельзя отменить.`)) return;
  const needsFocus = document.activeElement === clearCompletedButton;
  clearCompletedTasks();
  persistAndRender();
  if (needsFocus) filters.querySelector("[aria-pressed='true']").focus();
});

showStorageNotice(initialState.error);
render();
