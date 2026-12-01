/**
 * Global test setup for Vitest.
 * Runs before each test file.
 */

// Mock localStorage for offline-store tests
const createMockLocalStorage = () => {
  const store = new Map();
  return {
    getItem: vi.fn((key) => store.get(key) ?? null),
    setItem: vi.fn((key, value) => store.set(key, value)),
    removeItem: vi.fn((key) => store.delete(key)),
    clear: vi.fn(() => store.clear()),
    _store: store
  };
};

// Set up global localStorage mock
global.localStorage = createMockLocalStorage();

// Mock console.warn to avoid noise in test output (tests can spy on it if needed)
const originalWarn = console.warn;
global.console.warn = vi.fn((...args) => {
  // Uncomment next line to see warnings in test output
  // originalWarn.apply(console, args);
});

// Clean up after each test
afterEach(() => {
  global.localStorage._store.clear();
  vi.clearAllMocks();
});