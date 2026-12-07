const { test, expect, addTask, readTasks, startEditing } = require('./helpers');

test('Задачи, их ID и порядок сохраняются после перезагрузки', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  const before = await readTasks(page);
  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await expect(page.getByRole('checkbox').nth(0)).toHaveAccessibleName('Первая');
  await expect(page.getByRole('checkbox').nth(1)).toHaveAccessibleName('Вторая');
  expect(await readTasks(page)).toEqual(before);
});

test('Повторное открытие приложения в том же браузере восстанавливает задачи', async ({ page, context }) => {
  await addTask(page, 'Вернуться позже');
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto('/');
  await expect(reopened.getByRole('checkbox', { name: 'Вернуться позже' })).toBeVisible();
});

test('Статус выполнения и статистика восстанавливаются после перезагрузки', async ({ page }) => {
  await addTask(page, 'Готовая');
  await addTask(page, 'Активная');
  await page.getByRole('checkbox', { name: 'Готовая', exact: true }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Готовая', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Активная', exact: true })).not.toBeChecked();
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 50);
  await expect(page.locator('#remaining-count')).toHaveText('Осталось: 1 задача');
});

test('Отредактированное название сохраняется после перезагрузки', async ({ page }) => {
  await addTask(page, 'Старое название');
  const input = await startEditing(page, 'Старое название');
  await input.fill('Новое название');
  await input.press('Enter');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Новое название', exact: true })).toBeVisible();
  await expect(page.getByText('Старое название', { exact: true })).toHaveCount(0);
});

test('Удалённая задача не возвращается после перезагрузки', async ({ page }) => {
  await addTask(page, 'Удаляемая');
  await addTask(page, 'Оставшаяся');
  await page.getByRole('button', { name: 'Удалить задачу «Удаляемая»', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByRole('checkbox')).toHaveAccessibleName('Оставшаяся');
});

test('Удаление всех задач сохраняет [] и восстанавливает пустой интерфейс', async ({ page }) => {
  await addTask(page, 'Последняя');
  await page.getByRole('button', { name: 'Удалить задачу «Последняя»', exact: true }).click();
  expect(await readTasks(page)).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 0);
});

const invalidData = [
  ['повреждённый JSON', '{broken'],
  ['null вместо массива', 'null'],
  ['объект вместо массива', '{}'],
  ['null вместо задачи', '[null]'],
  ['неверный тип ID', '[{"id":1,"title":"x","completed":false}]'],
  ['пустое название', '[{"id":"a","title":"   ","completed":false}]'],
  ['неверный тип статуса', '[{"id":"a","title":"x","completed":"false"}]'],
  ['отсутствующее поле', '[{"id":"a","title":"x"}]'],
  ['повторяющиеся ID', '[{"id":"a","title":"x","completed":false},{"id":"a","title":"y","completed":true}]'],
];

for (const [name, raw] of invalidData) {
  test(`Хранилище: ${name} не ломает приложение`, async ({ page }) => {
    await page.evaluate((value) => localStorage.setItem('my-tasks', value), raw);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Сохранённые данные повреждены' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('my-tasks'))).toBe(raw);
    await addTask(page, 'Новый список');
    await expect(page.getByRole('checkbox', { name: 'Новый список' })).toBeVisible();
    await expect(page.locator('#storage-notice')).toBeHidden();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Новый список' })).toBeVisible();
    expect(await readTasks(page)).toEqual([{ id: expect.any(String), title: 'Новый список', completed: false }]);
  });
}

test('Новая задача не получает ID уже загруженной задачи', async ({ page }) => {
  const seed = [{ id: 'task-2', title: 'Вторая', completed: true }, { id: 'task-1', title: 'Первая', completed: false }];
  await page.evaluate((data) => localStorage.setItem('my-tasks', JSON.stringify(data)), seed);
  await page.reload();
  await addTask(page, 'Новая');
  const data = await readTasks(page);
  expect(data.slice(0, 2)).toEqual(seed);
  expect(new Set(data.map((task) => task.id)).size).toBe(3);
  await expect(page.getByRole('checkbox').nth(0)).toHaveAccessibleName('Вторая');
});

test('Недоступный LocalStorage показывает уведомление, операции работают в памяти', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Access denied', 'SecurityError'); },
    });
  });
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Не удалось прочитать' })).toBeVisible();
  await addTask(page, 'В памяти');
  await expect(page.getByRole('status').filter({ hasText: 'Не удалось сохранить' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'В памяти' }).check();
  const input = await startEditing(page, 'В памяти');
  await input.fill('Изменена в памяти');
  await input.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Изменена в памяти' })).toBeChecked();
  await page.getByRole('button', { name: 'Удалить задачу «Изменена в памяти»', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
});

test('Ошибка записи сохраняет прежние данные; после восстановления записывается текущий список', async ({ page }) => {
  await addTask(page, 'Сохранённая');
  const before = await readTasks(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.restoreStorageWrite = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await addTask(page, 'Временная');
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: 'Не удалось сохранить' })).toBeVisible();
  expect(await readTasks(page)).toEqual(before);
  await page.evaluate(() => window.restoreStorageWrite());
  await page.getByRole('checkbox', { name: 'Временная' }).check();
  await expect(page.locator('#storage-notice')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Временная' })).toBeChecked();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
});
