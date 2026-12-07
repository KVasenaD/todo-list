const { test, expect, addTask, taskRow, readTasks } = require('./helpers');

test('Первый запуск: пустой список, нулевой прогресс и неактивная очистка', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 0);
  await expect(page.getByRole('status').filter({ hasText: 'Осталось:' })).toHaveText('Осталось: 0 задач');
  await expect(page.getByRole('button', { name: 'Очистить выполненные' })).toBeDisabled();
  expect(await readTasks(page)).toBeNull();
});

test('Добавление кнопкой обрезает пробелы, очищает ввод и возвращает фокус', async ({ page }) => {
  await addTask(page, '  Купить книгу  ', true);
  await expect(page.getByRole('checkbox', { name: 'Купить книгу', exact: true })).not.toBeChecked();
  const input = page.getByRole('textbox', { name: 'Текст новой задачи' });
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeHidden();
});

test('Добавление задачи клавишей Enter', async ({ page }) => {
  await addTask(page, 'Прогуляться');
  await expect(page.getByRole('checkbox', { name: 'Прогуляться', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(1);
});

for (const [name, value] of [['пустой ввод', ''], ['только пробелы', '   ']]) {
  test(`Запрет добавления: ${name}`, async ({ page }) => {
    await addTask(page, value, true);
    await addTask(page, value);
    await expect(page.getByRole('listitem')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
    expect(await readTasks(page)).toBeNull();
  });
}

test('Отметка задачи выполненной обновляет статус и оформление', async ({ page }) => {
  await addTask(page, 'Завершить план');
  const checkbox = page.getByRole('checkbox', { name: 'Завершить план' });
  await checkbox.check();
  await expect(checkbox).toBeChecked();
  await expect(taskRow(page, 'Завершить план')).toHaveCSS('background-color', 'rgb(240, 253, 244)');
  await expect(page.getByText('Завершить план', { exact: true })).toHaveCSS('color', 'rgb(21, 128, 61)');
  await expect(page.getByText('Завершить план', { exact: true })).toHaveCSS('text-decoration-line', 'line-through');
  expect((await readTasks(page))[0].completed).toBe(true);
});

test('Выполненная задача возвращается в активное состояние', async ({ page }) => {
  await addTask(page, 'Вернуть в работу');
  const checkbox = page.getByRole('checkbox', { name: 'Вернуть в работу' });
  await checkbox.check();
  await checkbox.uncheck();
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 0);
  await expect(page.getByText('Вернуть в работу', { exact: true })).toHaveCSS('text-decoration-line', 'none');
  expect((await readTasks(page))[0].completed).toBe(false);
});

test('Удаление последней задачи возвращает пустое состояние и фокус', async ({ page }) => {
  await addTask(page, 'Удалить меня');
  await page.getByRole('button', { name: 'Удалить задачу «Удалить меня»', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Текст новой задачи' })).toBeFocused();
});

test('Задачи с одинаковыми названиями имеют независимые статус, текст и удаление', async ({ page }) => {
  await addTask(page, 'Одинаковая');
  await addTask(page, 'Одинаковая');
  const before = await readTasks(page);
  expect(before[0].id).not.toBe(before[1].id);
  const checkboxes = page.getByRole('checkbox', { name: 'Одинаковая', exact: true });
  await checkboxes.first().check();
  await expect(checkboxes.last()).not.toBeChecked();
  await page.getByRole('button', { name: 'Редактировать задачу «Одинаковая»', exact: true }).last().click();
  await page.getByRole('textbox', { name: 'Новое название задачи' }).fill('Другая');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Одинаковая', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Удалить задачу «Одинаковая»', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Другая', exact: true })).not.toBeChecked();
  expect((await readTasks(page))[0].id).toBe(before[1].id);
});

test('Статистика и прогресс пересчитываются после каждого изменения', async ({ page }) => {
  for (const title of ['Первая', 'Вторая', 'Третья']) await addTask(page, title);
  await expect(page.locator('.task-board__total')).toHaveText('3 задачи');
  await expect(page.locator('.filter__count')).toHaveText('3');
  const progress = page.getByRole('progressbar', { name: 'Прогресс выполнения задач' });
  await page.getByRole('checkbox', { name: 'Первая', exact: true }).check();
  await expect(progress).toHaveJSProperty('value', 33);
  await expect(progress).toHaveAttribute('aria-valuetext', 'Выполнено 1 из 3 задач, 33%');
  await expect(page.locator('#progress-percent')).toHaveText('33');
  await expect(page.locator('#progress-summary')).toHaveText('Выполнено задач: 1 из 3');
  await expect(page.locator('#remaining-count')).toHaveText('Осталось: 2 задачи');
  await page.getByRole('checkbox', { name: 'Вторая', exact: true }).check();
  await expect(progress).toHaveJSProperty('value', 67);
  await expect(page.locator('#progress-message')).toHaveText('Ты уже на полпути к цели!');
  await page.getByRole('button', { name: 'Удалить задачу «Третья»', exact: true }).click();
  await expect(progress).toHaveJSProperty('value', 100);
  await expect(page.locator('#progress-message')).toHaveText('Всё готово. Отличная работа!');
  await expect(page.locator('#remaining-count')).toHaveText('Осталось: 0 задач');
});

test('Счётчики используют корректные русские склонения', async ({ page }) => {
  const forms = new Map([[1, 'задача'], [2, 'задачи'], [5, 'задач'], [11, 'задач'], [14, 'задач'], [21, 'задача'], [22, 'задачи'], [25, 'задач']]);
  for (let count = 1; count <= 25; count++) {
    await addTask(page, `Задача ${count}`);
    if (forms.has(count)) {
      await expect(page.locator('.task-board__total')).toHaveText(`${count} ${forms.get(count)}`);
      await expect(page.locator('#remaining-count')).toHaveText(`Осталось: ${count} ${forms.get(count)}`);
    }
  }
});

test('Клавиатура: Space сохраняет фокус, удаление переносит его к соседней задаче', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  const checkbox = page.getByRole('checkbox', { name: 'Первая', exact: true });
  await checkbox.focus();
  await checkbox.press('Space');
  await expect(checkbox).toBeFocused();
  await expect(checkbox).toBeChecked();
  const remove = page.getByRole('button', { name: 'Удалить задачу «Первая»', exact: true });
  await remove.focus();
  await remove.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Вторая', exact: true })).toBeFocused();
});
