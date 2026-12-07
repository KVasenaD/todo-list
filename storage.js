"use strict";

const taskStorage = (() => {
  const key = "my-tasks";

  function isValidTaskArray(value) {
    if (!Array.isArray(value)) return false;
    const ids = new Set();

    return value.every((task) => {
      if (
        task === null || typeof task !== "object" || Array.isArray(task) ||
        typeof task.id !== "string" || !task.id.trim() ||
        typeof task.title !== "string" || !task.title.trim() ||
        typeof task.completed !== "boolean" || ids.has(task.id)
      ) return false;

      ids.add(task.id);
      return true;
    });
  }

  function loadTasks() {
    let saved;
    try {
      // Даже доступ к свойству localStorage может вызвать SecurityError.
      saved = window.localStorage.getItem(key);
    } catch {
      return {
        tasks: [],
        error: "Не удалось прочитать сохранённые задачи. Можно работать в текущей сессии, но сохранение после закрытия не гарантируется.",
      };
    }

    if (saved === null) return { tasks: [], error: null };

    try {
      const parsed = JSON.parse(saved);
      if (!isValidTaskArray(parsed)) throw new Error("Invalid task data");

      return {
        tasks: parsed.map(({ id, title, completed }) => ({ id, title, completed })),
        error: null,
      };
    } catch {
      // Повреждённую запись не перезаписываем автоматически при запуске.
      return {
        tasks: [],
        error: "Сохранённые данные повреждены: не удалось восстановить задачи. Начат пустой список. Новые изменения заменят повреждённую запись.",
      };
    }
  }

  function saveTasks(tasks) {
    try {
      window.localStorage.setItem(key, JSON.stringify(tasks));
      return { error: null };
    } catch {
      return {
        error: "Не удалось сохранить задачи в браузере. Изменения доступны только в текущей сессии и могут потеряться после закрытия или перезагрузки страницы.",
      };
    }
  }

  return { loadTasks, saveTasks };
})();
