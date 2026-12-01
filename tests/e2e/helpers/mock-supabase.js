/**
 * Mock helpers for Supabase in Playwright E2E tests.
 * Uses page.route to intercept network requests and page.addInitScript to inject session.
 */

// Test user ID and session data
export const TEST_USER_ID = 'test-user-e2e-123';
export const TEST_USER_EMAIL = 'test@example.com';

// Project ref from the actual Supabase URL (NEXT_PUBLIC_SUPABASE_URL in .env)
// This ensures the localStorage key matches what the Supabase client expects
export const SUPABASE_PROJECT_REF = 'rzjavhlqmwvlvifizisj';

/**
 * Creates a fake Supabase auth session for localStorage
 * This makes the app think the user is authenticated
 * Format matches what @supabase/supabase-js expects in localStorage (session object directly, not wrapped)
 */
export function createMockSession() {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 3600; // 1 hour from now

  return {
    access_token: 'mock-access-token-' + TEST_USER_ID,
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    expires_at: expiresAt,
    token_type: 'bearer',
    user: {
      id: TEST_USER_ID,
      email: TEST_USER_EMAIL,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString()
    }
  };
}

/**
 * Gets the Supabase localStorage key based on the project ref
 * Supabase JS client uses: sb-<project-ref>-auth-token
 */
function getSupabaseStorageKey() {
  return `sb-${SUPABASE_PROJECT_REF}-auth-token`;
}

/**
 * Injects mock session into localStorage before the app loads
 * This runs in the browser context via page.addInitScript
 * Uses the exact key that the Supabase client expects based on the project URL
 */
export function injectMockSession() {
  const session = createMockSession();
  const sessionJson = JSON.stringify(session);
  const storageKey = getSupabaseStorageKey();

  return `
    (function() {
      try {
        // Inject Supabase auth session using the EXACT key the client expects
        localStorage.setItem('${storageKey}', ${sessionJson});
        // Also set common fallback keys for compatibility
        localStorage.setItem('supabase.auth.token', ${sessionJson});
        localStorage.setItem('sb-auth-token', ${sessionJson});
      } catch (e) {
        console.warn('[E2E Mock] Failed to inject session:', e);
      }
    })();
  `;
}

/**
 * Sets up route interception for Supabase API calls
 * Mocks the REST API responses to avoid real network requests
 * 
 * @param {import('@playwright/test').Page} page - Playwright page object
 * @param {Object} options - Configuration options
 * @param {Object<string, string>} options.progress - Initial progress map { kanji: rating }
 * @param {boolean} options.shouldFail - Whether to make upsert requests fail
 */
export async function setupSupabaseMocks(page, options = {}) {
  const { progress = {}, shouldFail = false } = options;
  
  let upsertCallCount = 0;
  const upsertRequests = [];

  // Mock: GET /rest/v1/kanji - returns kanji list
  await page.route('**/rest/v1/kanji*', async (route) => {
    // Return a small subset of kanji for testing
    const mockKanji = [
      {
        id: 1,
        kanji: '学',
        meaning: 'учёба, обучение',
        onyomi: ['ガク'],
        kunyomi: ['まなぶ'],
        examples: [{ word: '学生', reading: 'がくせい', meaning: 'студент' }]
      },
      {
        id: 2,
        kanji: '日',
        meaning: 'солнце, день',
        onyomi: ['ニチ', 'ジツ'],
        kunyomi: ['ひ', 'か'],
        examples: [
          { word: '毎日', reading: 'まいにち', meaning: 'каждый день' },
          { word: '日曜日', reading: 'にちようび', meaning: 'воскресенье' }
        ]
      },
      {
        id: 3,
        kanji: '月',
        meaning: 'луна, месяц',
        onyomi: ['ゲツ', 'ガツ'],
        kunyomi: ['つき'],
        examples: [
          { word: '月曜日', reading: 'げつようび', meaning: 'понедельник' }
        ]
      }
    ];
    
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockKanji)
    });
  });

  // Mock: GET /rest/v1/user_progress - returns user progress
    await page.route('**/rest/v1/user_progress*', async (route) => {
    const url = new URL(route.request().url());
    const userId = url.searchParams.get('user_id') || TEST_USER_ID;
    
    if (route.request().method() === 'GET') {
      // Convert progress map to Supabase row format
      const kanjiIdMap = { '学': 1, '日': 2, '月': 3 };
      const rows = Object.entries(progress)
        .filter(([kanji]) => kanjiIdMap[kanji])
        .map(([kanji, rating]) => ({
          user_id: userId,
          kanji_id: kanjiIdMap[kanji],
          rating,
          updated_at: new Date().toISOString()
        }));
      
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(rows)
      });
    } else if (route.request().method() === 'POST' || route.request().method() === 'PATCH') {
      // Handle upsert
      upsertCallCount++;
      
      let requestBody;
      try {
        requestBody = route.request().postDataJSON();
      } catch {
        requestBody = [];
      }
      
      // 1. СНАЧАЛА записываем в массив, чтобы тест на прогресс сразу их увидел
      upsertRequests.push({
        count: upsertCallCount,
        body: requestBody,
        timestamp: Date.now()
      });
      
      // 2. А ТЕПЕРЬ делаем задержку, чтобы сработала защита от двойного клика
      await new Promise(resolve => setTimeout(resolve, 600)); 
      
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Mock server error', code: 'PGRST000' })
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(requestBody)
        });
      }
    } else {
      await route.continue();
    }
  });

  // Mock: GET /rest/v1/users - profile check
  await page.route('**/rest/v1/users*', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: TEST_USER_ID, email: TEST_USER_EMAIL, is_anonymous: false }])
      });
    } else if (route.request().method() === 'POST' || route.request().method() === 'PATCH') {
      // Upsert profile - allow
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: TEST_USER_ID, email: TEST_USER_EMAIL, is_anonymous: false }])
      });
    } else {
      await route.continue();
    }
  });

  // Mock: Supabase Auth endpoints (for getSession, etc.)
  await page.route('**/auth/v1/**', async (route) => {
    const url = route.request().url();
    
    if (url.includes('/auth/v1/user') || url.includes('/auth/v1/token') || url.includes('/auth/v1/session')) {
      // Return mock session
      const session = createMockSession();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(session)
      });
    } else {
      await route.continue();
    }
  });

  // Return helper functions to inspect mock state
  return {
    getUpsertCallCount: () => upsertCallCount,
    getUpsertRequests: () => upsertRequests,
    resetUpsertCount: () => { upsertCallCount = 0; upsertRequests.length = 0; }
  };
}

/**
 * Helper to navigate to the app with mocked Supabase and log in via UI
 * @param {import('@playwright/test').Page} page
 * @param {Object} options - Mock options
 */
export async function gotoWithMock(page, options = {}) {
  const mocks = await setupSupabaseMocks(page, options);
  
  // Navigate to the app
  await page.goto('/');
  
  // Wait for auth modal to appear (or at least the email input to be visible)
  await page.waitForSelector('#authEmailInput', { state: 'visible', timeout: 10000 });
  
  // Fill in email and password
  await page.fill('#authEmailInput', TEST_USER_EMAIL);
  await page.fill('#authPasswordInput', 'password123');
  
  // Click the submit button
  await page.click('#btnAuthSubmit');
  
  // Wait for the auth modal to be hidden (Playwright's state: 'hidden' 
  // checks for hidden attribute, display: none, visibility: hidden, etc.)
  await page.waitForSelector('#authModal', { state: 'hidden', timeout: 10000 });
  
  // Wait for the main card to be visible
  await page.waitForSelector('#card', { state: 'visible', timeout: 10000 });
  
  return mocks;
}