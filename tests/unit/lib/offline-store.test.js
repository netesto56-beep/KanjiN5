import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  readProgressCache,
  writeProgressCache,
  readPending,
  writePending
} from '../../../lib/offline-store.js';

// Mock localStorage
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

describe('offline-store', () => {
  let mockLocalStorage;
  const originalLocalStorage = global.localStorage;

  beforeEach(() => {
    mockLocalStorage = createMockLocalStorage();
    global.localStorage = mockLocalStorage;
  });

  afterEach(() => {
    global.localStorage = originalLocalStorage;
    vi.clearAllMocks();
  });

  describe('readProgressCache', () => {
    it('should return parsed JSON from localStorage', () => {
      const userId = 'user-123';
      const progress = { '一': 'known', '二': 'hard' };
      mockLocalStorage.getItem.mockReturnValue(JSON.stringify(progress));

      const result = readProgressCache(userId);

      expect(result).toEqual(progress);
      expect(mockLocalStorage.getItem).toHaveBeenCalledWith('kanji-n5-cache-user-123');
    });

    it('should return empty object when key does not exist', () => {
      mockLocalStorage.getItem.mockReturnValue(null);

      const result = readProgressCache('user-456');

      expect(result).toEqual({});
    });

    it('should return empty object and warn on corrupted JSON', () => {
      const userId = 'user-123';
      mockLocalStorage.getItem.mockReturnValue('{ invalid json }');
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = readProgressCache(userId);

      expect(result).toEqual({});
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OfflineStore] Не удалось прочитать'),
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });

    it('should return empty object and warn on localStorage error', () => {
      const userId = 'user-123';
      mockLocalStorage.getItem.mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = readProgressCache(userId);

      expect(result).toEqual({});
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OfflineStore] Не удалось прочитать'),
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });

  describe('writeProgressCache', () => {
    it('should write progress to localStorage as JSON', () => {
      const userId = 'user-123';
      const progress = { '一': 'known', '二': 'hard' };

      writeProgressCache(userId, progress);

      expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
        'kanji-n5-cache-user-123',
        JSON.stringify(progress)
      );
    });

    it('should not write if userId is falsy', () => {
      writeProgressCache(null, { '一': 'known' });
      writeProgressCache('', { '一': 'known' });
      writeProgressCache(undefined, { '一': 'known' });

      expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
    });

    it('should write empty object if progress is null/undefined', () => {
      writeProgressCache('user-123', null);
      expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
        'kanji-n5-cache-user-123',
        '{}'
      );

      vi.clearAllMocks();
      writeProgressCache('user-123', undefined);
      expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
        'kanji-n5-cache-user-123',
        '{}'
      );
    });

    it('should warn and not throw on localStorage error', () => {
      mockLocalStorage.setItem.mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(() => writeProgressCache('user-123', { '一': 'known' })).not.toThrow();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OfflineStore] Не удалось записать'),
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });

  describe('readPending', () => {
    it('should return parsed pending queue from localStorage', () => {
      const userId = 'user-123';
      const pending = { '一': 'hard', '三': 'easy' };
      mockLocalStorage.getItem.mockReturnValue(JSON.stringify(pending));

      const result = readPending(userId);

      expect(result).toEqual(pending);
      expect(mockLocalStorage.getItem).toHaveBeenCalledWith('kanji-n5-pending-user-123');
    });

    it('should return empty object when key does not exist', () => {
      mockLocalStorage.getItem.mockReturnValue(null);

      const result = readPending('user-456');

      expect(result).toEqual({});
    });

    it('should return empty object and warn on corrupted JSON', () => {
      const userId = 'user-123';
      mockLocalStorage.getItem.mockReturnValue('not valid json');
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = readPending(userId);

      expect(result).toEqual({});
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OfflineStore] Не удалось прочитать'),
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });

  describe('writePending', () => {
    it('should write pending queue to localStorage as JSON', () => {
      const userId = 'user-123';
      const pending = { '一': 'hard', '三': 'easy' };

      writePending(userId, pending);

      expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
        'kanji-n5-pending-user-123',
        JSON.stringify(pending)
      );
    });

    it('should not write if userId is falsy', () => {
      writePending(null, { '一': 'hard' });
      writePending('', { '一': 'hard' });

      expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
    });

    it('should clear queue (removeItem) when pending is empty object', () => {
      const userId = 'user-123';
      writePending(userId, {});

      expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('kanji-n5-pending-user-123');
      expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
    });

    it('should clear queue (removeItem) when pending is null/undefined', () => {
      const userId = 'user-123';
      writePending(userId, null);
      expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('kanji-n5-pending-user-123');

      vi.clearAllMocks();
      writePending(userId, undefined);
      expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('kanji-n5-pending-user-123');
    });

    it('should clear queue (removeItem) when pending has no keys', () => {
      const userId = 'user-123';
      writePending(userId, {});

      expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('kanji-n5-pending-user-123');
    });

    it('should warn and not throw on localStorage removeItem error during queue clearing', () => {
      const userId = 'user-123';
      mockLocalStorage.removeItem.mockImplementation(() => {
        throw new Error('Storage error');
      });
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      writePending(userId, {});

      expect(consoleSpy).toHaveBeenCalledWith(
        '[OfflineStore] Не удалось очистить очередь:',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });

    it('should warn and not throw on localStorage setItem error', () => {
      const userId = 'user-123';
      mockLocalStorage.setItem.mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(() => writePending(userId, { '一': 'hard' })).not.toThrow();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OfflineStore] Не удалось записать'),
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });
});