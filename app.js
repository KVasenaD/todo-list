"use strict";

// Массив в памяти остаётся источником данных даже при недоступном хранилище.
const initialState = taskStorage.loadTasks();
let tasks = initialState.tasks;
let nextTaskId = 1;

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
  row.querySelector(".icon-button:disabled").setAttribute("aria-label", `Редактировать задачу «${task.title}»`);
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
  taskList.hidden = tasks.length === 0;
  emptyState.hidden = tasks.length !== 0;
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
}

function render() {
  renderTaskList();
  renderStatistics();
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
  const button = event.target.closest("[data-action='delete']");
  if (!button) return;

  const row = button.closest(".task");
  const needsFocus = row.contains(document.activeElement);
  // После удаления фокус переходит к соседней задаче, а при пустом списке — к вводу.
  const adjacentRow = row.nextElementSibling || row.previousElementSibling;
  const nextFocus = adjacentRow?.querySelector(".task__checkbox") || taskInput;
  deleteTask(row.dataset.taskId);
  persistAndRender();
  if (needsFocus) nextFocus.focus();
});

showStorageNotice(initialState.error);
render();
