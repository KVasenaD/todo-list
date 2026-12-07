const { test: base, expect } = require('@playwright/test');

// Playwright создаёт отдельный context для каждого теста. Проверка ошибок
// автоматически действует и для дополнительных вкладок этого контекста.
const test = base.extend({
  noUnhandledErrors: [async ({ context }, use) => {
    const errors = [];
    const onPage = (page) => page.on('pageerror', (error) => errors.push(error.message));
    context.pages().forEach(onPage);
    context.on('page', onPage);
    await use();
    context.off('page', onPage);
    expect(errors, 'Необработанные JavaScript-ошибки во время сценария').toEqual([]);
  }, { auto: true }],
  openApp: [async ({ page, noUnhandledErrors }, use) => {
    await page.goto('/');
    await use();
  }, { auto: true }],
});

async function addTask(page, title, viaButton = false) {
  const input = page.getByRole('textbox', { name: 'Текст новой задачи', exact: true });
  await input.fill(title);
  if (viaButton) await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  else await input.press('Enter');
}

function taskRow(page, title) {
  return page.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) });
}

function filterButton(page, name) {
  const group = page.getByRole('group', { name: 'Фильтры задач' });
  return group.getByRole('button', { name: name === 'Все' ? /^Все \d+$/ : name, exact: name !== 'Все' });
}

function readTasks(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('my-tasks')));
}

async function startEditing(page, title) {
  await taskRow(page, title).getByRole('button', { name: `Редактировать задачу «${title}»`, exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Новое название задачи', exact: true });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(title);
  return input;
}

module.exports = { test, expect, addTask, taskRow, filterButton, readTasks, startEditing };
