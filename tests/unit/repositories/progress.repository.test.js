import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SupabaseProgressRepository } from '../../../repositories/progress.repository.js';

// Mock Supabase client
const createMockSupabase = () => {
  // Separate mock functions for each table to avoid recursion
  const mockUserProgressSelect = vi.fn();
  const mockUserProgressEq = vi.fn();
  const mockUserProgressUpsert = vi.fn();

  const mockKanjiSelect = vi.fn();

  mockUserProgressSelect.mockReturnValue({ eq: mockUserProgressEq });
  mockUserProgressEq.mockResolvedValue({ data: [], error: null });
  mockUserProgressUpsert.mockResolvedValue({ error: null });
  mockKanjiSelect.mockResolvedValue({
    data: [
      { id: 1, kanji: '一' },
      { id: 2, kanji: '二' },
      { id: 3, kanji: '三' }
    ],
    error: null
  });

  const mockFrom = vi.fn((table) => {
    if (table === 'kanji') {
      return { select: mockKanjiSelect };
    }
    // Default to user_progress table
    return {
      select: mockUserProgressSelect,
      upsert: mockUserProgressUpsert
    };
  });

  return {
    from: mockFrom,
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { email: 'test@example.com' } } }) },
    // Expose mocks for assertions
    _mocks: {
      from: mockFrom,
      userProgressSelect: mockUserProgressSelect,
      userProgressEq: mockUserProgressEq,
      userProgressUpsert: mockUserProgressUpsert,
      kanjiSelect: mockKanjiSelect
    }
  };
};

describe('SupabaseProgressRepository', () => {
  let mockSupabase;
  let repo;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
    repo = new SupabaseProgressRepository(mockSupabase);
  });

  describe('updateOne()', () => {
    it('should form correct upsert with user_id, kanji_id, rating, and updated_at', async () => {
      const userId = 'user-123';
      const kanji = '一';
      const rating = 'hard';

      await repo.updateOne(userId, kanji, rating);

      // Verify upsert was called with correct parameters
      expect(mockSupabase._mocks.userProgressUpsert).toHaveBeenCalled();
      const upsertCall = mockSupabase._mocks.userProgressUpsert.mock.calls[0];
      const rows = upsertCall[0];
      const options = upsertCall[1];

      expect(options).toEqual({ onConflict: 'user_id,kanji_id' });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        user_id: userId,
        kanji_id: 1, // 一 maps to id 1
        rating: 'hard'
      });
      expect(rows[0].updated_at).toBeDefined();
      expect(new Date(rows[0].updated_at).toString()).not.toBe('Invalid Date');
    });

    it('should reject invalid rating', async () => {
      const userId = 'user-123';
      const kanji = '一';
      const invalidRating = 'invalid';

      await expect(repo.updateOne(userId, kanji, invalidRating))
        .rejects.toThrow('Недопустимая отметка: invalid');
    });

    it('should reject rating not in RATINGS set', async () => {
      const userId = 'user-123';
      const kanji = '一';

      await expect(repo.updateOne(userId, kanji, 'medium'))
        .rejects.toThrow('Недопустимая отметка: medium');

      await expect(repo.updateOne(userId, kanji, 'easy-peasy'))
        .rejects.toThrow('Недопустимая отметка: easy-peasy');

      await expect(repo.updateOne(userId, kanji, ''))
        .rejects.toThrow('Недопустимая отметка: ');
    });

    it('should accept all valid ratings', async () => {
      const validRatings = ['unknown', 'hard', 'easy', 'known'];
      const userId = 'user-123';

      for (const rating of validRatings) {
        await expect(repo.updateOne(userId, '一', rating)).resolves.not.toThrow();
      }
    });

    it('should throw if kanji not found in kanji table', async () => {
      const userId = 'user-123';
      const unknownKanji = '龍'; // Not in mock data

      await expect(repo.updateOne(userId, unknownKanji, 'known'))
        .rejects.toThrow('Кандзи «龍» отсутствует в таблице kanji.');
    });
  });
});