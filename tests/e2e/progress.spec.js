import { test, expect } from '@playwright/test';
import { gotoWithMock, TEST_USER_ID } from './helpers/mock-supabase.js';

test.describe('Progress E2E Tests', () => {
  test('should show answer, rate "Знаю", verify upsert, reload and check progress persists', async ({ page }) => {
    // Navigate with mocked Supabase (empty initial progress)
    const mocks = await gotoWithMock(page, { progress: {} });
    
    // Wait for first card to be visible
    await expect(page.locator('#frontKanji')).toBeVisible();
    const firstKanji = await page.locator('#frontKanji').textContent();
    console.log(`[Test] First kanji: ${firstKanji}`);
    
    // Click "Показать ответ" button
    await page.click('#btnShow');
    
    // Wait for card to flip (rating buttons appear)
    await expect(page.locator('#ratingButtons')).toBeVisible();
    await expect(page.locator('#btnShow')).toBeHidden();
    
    // Click "Знаю" rating button
    await page.click('.rating-btn[data-rating="known"]');
    await page.waitForTimeout(300);
    
    // Wait for "Следующий кандзи" button to appear
    await expect(page.locator('#btnNext')).toBeVisible();
    
    // Verify exactly 1 upsert request was made
    const upsertCount = mocks.getUpsertCallCount();
    console.log(`[Test] Upsert call count: ${upsertCount}`);
    expect(upsertCount).toBe(1);
    
    // Verify the upsert request had correct data
    const upsertRequests = mocks.getUpsertRequests();
    expect(upsertRequests.length).toBe(1);
    const upsertBody = upsertRequests[0].body;
    expect(Array.isArray(upsertBody)).toBeTruthy();
    expect(upsertBody.length).toBe(1);
    expect(upsertBody[0]).toMatchObject({
      user_id: TEST_USER_ID,
      rating: 'known'
    });
    expect(upsertBody[0].kanji_id).toBeDefined();
    expect(upsertBody[0].updated_at).toBeDefined();
    
    // Check that summary updated in UI
    const summaryText = await page.locator('#summary').textContent();
    console.log(`[Test] Summary after rating: ${summaryText}`);
    expect(summaryText).toContain('Знаю: 1');
    
        // Reload the page
    await page.reload();
    
    // Дожидаемся загрузки карточки
    await page.waitForSelector('#card');
    
    // После перезагрузки карточка перевернута лицом вверх, кнопки скрыты.
    // Поэтому мы просто проверяем текст сводки вверху экрана. 
    // Если в ней есть "Знаю: 1", значит, прогресс успешно сохранился и загрузился.
    const summaryAfterReload = await page.locator('#summary').textContent();
    expect(summaryAfterReload).toContain('Знаю: 1');
  });
  
test('should load existing progress from Supabase on init', async ({ page }) => {
    // Меняем массив на объект!
    const mocks = await gotoWithMock(page, {
      progress: {
        '学': 'unknown',
        '日': 'known',
        '月': 'hard'
      }
    });

    await page.waitForSelector('#card');
    const summaryText = await page.locator('#summary').textContent();
    expect(summaryText).toContain('Знаю: 1');
    expect(summaryText).toContain('Трудно: 1');
  });
});