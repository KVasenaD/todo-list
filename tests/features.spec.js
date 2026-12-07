const { test, expect, addTask, taskRow, filterButton, readTasks, startEditing } = require('./helpers');

test('Все три фильтра отображают нужные задачи и обновляют aria-pressed', async ({ page }) => {
  await addTask(page, 'Активная');
  await addTask(page, 'Готовая');
  await page.getByRole('checkbox', { name: 'Готовая', exact: true }).check();
  const before = await readTasks(page);
  for (const [name, visible] of [['Активные', ['Активная']], ['Готовые', ['Готовая']], ['Все', ['Активная', 'Готовая']]]) {
    await filterButton(page, name).click();
    await expect(filterButton(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(filterButton(page, name)).toHaveClass(/is-active/);
    await expect(page.getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(page.getByRole('checkbox')).toHaveCount(visible.length);
    for (const title of visible) await expect(page.getByRole('checkbox', { name: title, exact: true })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 50);
    await expect(page.locator('#remaining-count')).toHaveText('Осталось: 1 задача');
    expect(await readTasks(page)).toEqual(before);
  }
});

test('Выбранный фильтр сохраняется при добавлении, смене статуса и удалении', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  await filterButton(page, 'Активные').click();
  await addTask(page, 'Третья');
  await expect(filterButton(page, 'Активные')).toHaveAttribute('aria-pressed', 'true');
  const checkbox = page.getByRole('checkbox', { name: 'Первая', exact: true });
  await checkbox.focus();
  await checkbox.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Первая', exact: true })).toBeHidden();
  await expect(page.getByRole('checkbox', { name: 'Вторая', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Удалить задачу «Вторая»', exact: true }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByRole('checkbox')).toHaveAccessibleName('Третья');
  await expect(filterButton(page, 'Активные')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 50);
  await page.reload();
  await expect(filterButton(page, 'Все')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('checkbox')).toHaveCount(2);
});

test('Пустые категории показывают соответствующие сообщения', async ({ page }) => {
  await addTask(page, 'В работе');
  await filterButton(page, 'Готовые').click();
  await expect(page.getByRole('heading', { name: 'Пока нет готовых задач' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await addTask(page, 'Ещё в работе');
  await expect(page.getByRole('heading', { name: 'Пока нет готовых задач' })).toBeVisible();
  await filterButton(page, 'Все').click();
  await page.getByRole('checkbox', { name: 'В работе', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Ещё в работе', exact: true }).check();
  await filterButton(page, 'Активные').click();
  await expect(page.getByRole('heading', { name: 'Активных задач нет' })).toBeVisible();
  await expect(page.locator('#remaining-count')).toHaveText('Осталось: 0 задач');
});

for (const method of ['Enter', 'кнопка']) {
  test(`Редактирование: сохранение (${method}) обрезает пробелы, сохраняет ID, статус и порядок`, async ({ page }) => {
    await addTask(page, 'Первая');
    await addTask(page, 'Вторая');
    await page.getByRole('checkbox', { name: 'Первая', exact: true }).check();
    const before = await readTasks(page);
    const input = await startEditing(page, 'Первая');
    await input.fill('  Обновлённая  ');
    if (method === 'Enter') await input.press('Enter');
    else await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Обновлённая', exact: true })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Редактировать задачу «Обновлённая»', exact: true })).toBeFocused();
    expect(await readTasks(page)).toEqual([{ ...before[0], title: 'Обновлённая' }, before[1]]);
  });
}

for (const method of ['Escape', 'кнопка']) {
  test(`Редактирование: отмена (${method}) восстанавливает исходное название`, async ({ page }) => {
    await addTask(page, 'Исходная');
    const before = await readTasks(page);
    const input = await startEditing(page, 'Исходная');
    await input.fill('Не сохранять');
    if (method === 'Escape') await input.press('Escape');
    else await page.getByRole('button', { name: 'Отменить редактирование', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Новое название задачи' })).toBeHidden();
    await expect(page.getByRole('checkbox', { name: 'Исходная', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Редактировать задачу «Исходная»', exact: true })).toBeFocused();
    expect(await readTasks(page)).toEqual(before);
  });
}

for (const [name, value] of [['пустое', ''], ['пробельное', '   ']]) {
  test(`Редактирование: ${name} название нельзя сохранить`, async ({ page }) => {
    await addTask(page, 'Исходная');
    const before = await readTasks(page);
    const input = await startEditing(page, 'Исходная');
    await input.fill(value);
    await input.press('Enter');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveJSProperty('validationMessage', 'Введите название задачи — оно не может быть пустым.');
    expect(await readTasks(page)).toEqual(before);
    await input.fill('Исправленная');
    await input.press('Enter');
    await expect(page.getByRole('checkbox', { name: 'Исправленная' })).toBeVisible();
  });
}

test('Открыт только один редактор; несохранённый текст не изменяет данные', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  const first = await startEditing(page, 'Первая');
  await first.fill('Черновик');
  const second = await startEditing(page, 'Вторая');
  await expect(page.getByRole('textbox', { name: 'Новое название задачи' })).toHaveCount(1);
  await expect(second).toHaveValue('Вторая');
  await expect(page.getByRole('checkbox', { name: 'Первая', exact: true })).toBeVisible();
  expect((await readTasks(page))[0].title).toBe('Первая');
});

test('Черновик сохраняется при добавлении другой задачи; фокус корректен при скрытии соседней', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  await filterButton(page, 'Активные').click();
  const input = await startEditing(page, 'Вторая');
  await input.fill('Мой черновик');
  await addTask(page, 'Третья');
  await expect(input).toHaveValue('Мой черновик');
  const checkbox = page.getByRole('checkbox', { name: 'Первая', exact: true });
  await checkbox.focus();
  await checkbox.press('Space');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('Мой черновик');
});

test('Очистка с подтверждением удаляет выполненные, включая скрытые фильтром', async ({ page }) => {
  await addTask(page, 'Готовая');
  await addTask(page, 'Активная');
  await page.getByRole('checkbox', { name: 'Готовая', exact: true }).check();
  const before = await readTasks(page);
  await filterButton(page, 'Активные').click();
  const dialogPromise = page.waitForEvent('dialog');
  const clickPromise = page.getByRole('button', { name: 'Очистить выполненные' }).click();
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('Удалить выполненные задачи (1)?');
  await dialog.accept();
  await clickPromise;
  expect(await readTasks(page)).toEqual([before[1]]);
  await expect(filterButton(page, 'Активные')).toHaveAttribute('aria-pressed', 'true');
  await expect(filterButton(page, 'Активные')).toBeFocused();
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 0);
  await expect(page.getByRole('button', { name: 'Очистить выполненные' })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByRole('checkbox')).toHaveAccessibleName('Активная');
});

test('Отмена массового удаления оставляет данные и интерфейс без изменений', async ({ page }) => {
  await addTask(page, 'Готовая');
  await page.getByRole('checkbox', { name: 'Готовая', exact: true }).check();
  const before = await readTasks(page);
  const dialogPromise = page.waitForEvent('dialog');
  const clickPromise = page.getByRole('button', { name: 'Очистить выполненные' }).click();
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe('confirm');
  await dialog.dismiss();
  await clickPromise;
  await expect(page.getByRole('checkbox', { name: 'Готовая' })).toBeChecked();
  await expect(page.getByRole('progressbar')).toHaveJSProperty('value', 100);
  expect(await readTasks(page)).toEqual(before);
});

test('Очистка последней выполненной задачи закрывает редактор и сохраняет пустой список', async ({ page }) => {
  await addTask(page, 'Готовая');
  await page.getByRole('checkbox', { name: 'Готовая', exact: true }).check();
  await filterButton(page, 'Готовые').click();
  const input = await startEditing(page, 'Готовая');
  await input.fill('Черновик');
  const dialogPromise = page.waitForEvent('dialog');
  const clickPromise = page.getByRole('button', { name: 'Очистить выполненные' }).click();
  await (await dialogPromise).accept();
  await clickPromise;
  await expect(page.getByRole('heading', { name: 'Пока нет готовых задач' })).toBeVisible();
  await expect(input).toHaveCount(0);
  expect(await readTasks(page)).toEqual([]);
  await expect(page.getByRole('button', { name: 'Очистить выполненные' })).toBeDisabled();
});
