import { test, expect } from '@playwright/test';
import { gotoWithMock, TEST_USER_ID } from './helpers/mock-supabase.js';

test.describe('Double-click Protection E2E Tests', () => {
  test('double-click on "Легко" should send only 1 upsert request', async ({ page }) => {
    // Navigate with mocked Supabase
    const mocks = await gotoWithMock(page, { progress: {} });
    
    // Wait for first card
    await expect(page.locator('#frontKanji')).toBeVisible();
    const firstKanji = await page.locator('#frontKanji').textContent();
    console.log(`[Test] First kanji: ${firstKanji}`);
    
    // Click "Показать ответ"
    await page.click('#btnShow');
    await expect(page.locator('#ratingButtons')).toBeVisible();
    
    // Perform double-click on "Легко" button
    // Using dblclick() which simulates a real double-click
    const easyButton = page.locator('.rating-btn[data-rating="easy"]');
    await easyButton.dblclick();

    await expect.poll(() => mocks.getUpsertCallCount()).toBe(1);
    await expect(easyButton).toBeEnabled();

    const upsertCount = mocks.getUpsertCallCount();
    console.log(`[Test] Upsert call count after double-click: ${upsertCount}`);
    
    // NOTE: This test may FAIL currently because app.js lacks double-click protection
    // The fix will be applied in the next step
    expect(upsertCount).toBe(1);
    
    // Verify the single request has correct data
    const upsertRequests = mocks.getUpsertRequests();
    expect(upsertRequests.length).toBe(1);
    const upsertBody = upsertRequests[0].body;
    expect(Array.isArray(upsertBody)).toBeTruthy();
    expect(upsertBody.length).toBe(1);
    expect(upsertBody[0]).toMatchObject({
      user_id: TEST_USER_ID,
      rating: 'easy'
    });
    
    // Verify UI state - should show "Легко" as selected
    await expect(page.locator('.rating-btn[data-rating="easy"].selected')).toBeVisible();
    await expect(page.locator('#btnNext')).toBeVisible();
  });
  
  
  test('rapid clicks should keep the first rating', async ({ page }) => {
    const mocks = await gotoWithMock(page, { progress: {} });

    await expect(page.locator('#frontKanji')).toBeVisible();
    await page.click('#btnShow');
    await expect(page.locator('#ratingButtons')).toBeVisible();

    const unknownButton = page.locator(
      '.rating-btn[data-rating="unknown"]'
    );

    const hardButton = page.locator(
      '.rating-btn[data-rating="hard"]'
    );

    const easyButton = page.locator(
      '.rating-btn[data-rating="easy"]'
    );

    // Первое нажатие запускает сохранение.
    await unknownButton.click();

    // Проверяем, что дополнительные клики игнорируются.
    await hardButton.dispatchEvent('click');
    await easyButton.dispatchEvent('click');

    // Ждём окончания первого сохранения.
    await expect(unknownButton).toBeEnabled();

    expect(mocks.getUpsertCallCount()).toBe(1);

    const requests = mocks.getUpsertRequests();

    expect(requests[0].body[0].rating).toBe('unknown');

    await expect(unknownButton).toHaveClass(/selected/);
  });

  
  test('double-click on "Знаю" should send only 1 upsert', async ({ page }) => {
    const mocks = await gotoWithMock(page, { progress: {} });
    
    await expect(page.locator('#frontKanji')).toBeVisible();
    await page.click('#btnShow');
    await expect(page.locator('#ratingButtons')).toBeVisible();
    
    // Double-click on "Знаю"
    const knownButton = page.locator('.rating-btn[data-rating="known"]');
    await knownButton.dblclick();

    await expect.poll(() => mocks.getUpsertCallCount()).toBe(1);
    await expect(knownButton).toBeEnabled();

    const upsertCount = mocks.getUpsertCallCount();
    console.log(`[Test] Upsert call count after double-click on "Знаю": ${upsertCount}`);
    
    expect(upsertCount).toBe(1);
    
    const upsertRequests = mocks.getUpsertRequests();
    expect(upsertRequests[0].body[0].rating).toBe('known');
  });
});