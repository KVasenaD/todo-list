const { test, expect, addTask, taskRow, startEditing, filterButton } = require('./helpers');

for (const width of [320, 390, 768]) {
  test(`Нет горизонтальной прокрутки при ширине ${width}px, включая редактор`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const title = 'ДлинноеНазваниеБезПробелов'.repeat(30);
    await addTask(page, title);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    const input = await startEditing(page, title);
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    await expect(input).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Сохранить изменения' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Отменить редактирование' })).toBeVisible();
    const box = await input.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.width).toBeGreaterThan(100);
  });
}

test('Длинный текст отображается полностью и переносится внутри карточки', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const title = 'ОченьДлинноеНазвание'.repeat(40);
  await addTask(page, title);
  const text = page.getByText(title, { exact: true });
  await expect(text).toHaveText(title);
  await expect(text).toHaveCSS('overflow-wrap', 'anywhere');
  const bounds = await text.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const row = element.closest('li').getBoundingClientRect();
    return { height: rect.height, lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight), inside: rect.left >= row.left && rect.right <= row.right, clipped: element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight };
  });
  expect(bounds.height).toBeGreaterThan(bounds.lineHeight * 2);
  expect(bounds.inside).toBe(true);
  expect(bounds.clipped).toBe(false);
  await expect(taskRow(page, title).getByRole('button', { name: `Удалить задачу «${title}»`, exact: true })).toBeVisible();
});

test('HTML при добавлении, редактировании и восстановлении остаётся безопасным текстом', async ({ page }) => {
  const payload = '<img src=x onerror="window.xssExecuted=true"><svg onload="window.xssExecuted=true"></svg>';
  await addTask(page, payload);
  await expect(page.getByText(payload, { exact: true })).toHaveText(payload);
  await expect(taskRow(page, payload).locator('img, svg[onload], script')).toHaveCount(0);
  const input = await startEditing(page, payload);
  const edited = `${payload}<b>Текст</b>`;
  await input.fill(edited);
  await input.press('Enter');
  await page.reload();
  await expect(page.getByText(edited, { exact: true })).toHaveText(edited);
  await expect(taskRow(page, edited).locator('img, svg[onload], script, b')).toHaveCount(0);
  expect(await page.evaluate(() => window.xssExecuted)).toBeUndefined();
});

test('Полный пользовательский цикл проходит без необработанных JavaScript-ошибок', async ({ page }) => {
  // Общая auto-fixture дополнительно проверяет pageerror во всех тестах.
  await addTask(page, 'План');
  await page.getByRole('checkbox', { name: 'План', exact: true }).check();
  await filterButton(page, 'Готовые').click();
  const input = await startEditing(page, 'План');
  await input.fill('Готовый план');
  await input.press('Enter');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Готовый план' })).toBeChecked();
  await page.getByRole('button', { name: 'Удалить задачу «Готовый план»', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Здесь начнётся твой план' })).toBeVisible();
});
