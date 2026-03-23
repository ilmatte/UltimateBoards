const { uid, readDB, writeDB, getLabelForStatus, labelValue, addHistory, broadcast, clients } = require('../../src/server');
const fs = require('fs');

jest.mock('fs');

describe('Sanity unit test', () => {
  it('works', () => {
    expect(1 + 1).toBe(2);
  });
});

describe('uid()', () => {
  it('returns a string', () => {
    const id = uid();
    expect(typeof id).toBe('string');
  });

  it('generates unique IDs', () => {
    const id1 = uid();
    const id2 = uid();
    expect(id1).not.toBe(id2);
  });

  it('has reasonable length', () => {
    const id = uid();
    expect(id.length).toBeGreaterThan(10);
    expect(id.length).toBeLessThan(30);
  });
});

describe('readDB()', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates db.json if missing with DEFAULT_CONFIG', () => {
    fs.existsSync.mockReturnValue(false);
    fs.writeFileSync.mockImplementation(() => {});
    const defaultDB = { cards: [], history: {}, config: {}, sprints: [] };
    fs.readFileSync.mockReturnValue(JSON.stringify(defaultDB));

    const db = readDB();

    expect(fs.existsSync).toHaveBeenCalled();
    expect(fs.writeFileSync).toHaveBeenCalled();
    expect(db.config).toBeDefined();
    expect(db.cards).toEqual([]);
    expect(db.history).toEqual({});
    expect(db.sprints).toEqual([]);
  });

  it('parses valid JSON from file', () => {
    const mockData = { cards: [{ id: '1', sprint_history: [], goal_ids: [] }], history: {}, config: { status_categories: [] }, sprints: [] };
    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(JSON.stringify(mockData));

    const db = readDB();

    expect(db.cards[0].id).toBe('1');
    expect(db.history).toEqual({});
    expect(db.config.status_categories).toBeDefined();
    expect(db.sprints).toEqual([]);
  });

  it('backfills missing history object', () => {
    const mockData = { cards: [], config: {} };
    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(JSON.stringify(mockData));

    const db = readDB();

    expect(db.history).toEqual({});
  });

  it('backfills missing config object', () => {
    const mockData = { cards: [], history: {} };
    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(JSON.stringify(mockData));

    const db = readDB();

    expect(db.config).toBeDefined();
    expect(db.config.status_categories).toBeDefined();
  });

  it('backfills missing sprints array', () => {
    const mockData = { cards: [], history: {}, config: {} };
    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(JSON.stringify(mockData));

    const db = readDB();

    expect(db.sprints).toEqual([]);
  });
});

describe('writeDB()', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('writes data to file as formatted JSON', () => {
    const data = { cards: [], history: {}, config: {}, sprints: [] };
    writeDB(data);

    expect(fs.writeFileSync).toHaveBeenCalledWith(
      expect.any(String),
      JSON.stringify(data, null, 2)
    );
  });

  it('overwrites existing db.json', () => {
    const data = { cards: [{ id: '1' }], history: {}, config: {}, sprints: [] };
    writeDB(data);

    expect(fs.writeFileSync).toHaveBeenCalledTimes(1);
  });
});

describe('getLabelForStatus()', () => {
  it('returns column.label for valid status_id', () => {
    const db = {
      config: {
        columns: [
          { id: 'todo', label: 'To Do' },
          { id: 'done', label: 'Done' }
        ]
      }
    };
    const label = getLabelForStatus(db, 'todo');
    expect(label).toBe('To Do');
  });

  it('returns status_id itself if column not found', () => {
    const db = {
      config: {
        columns: [{ id: 'todo', label: 'To Do' }]
      }
    };
    const label = getLabelForStatus(db, 'unknown');
    expect(label).toBe('unknown');
  });

  it('handles empty columns array', () => {
    const db = {
      config: {
        columns: []
      }
    };
    const label = getLabelForStatus(db, 'todo');
    expect(label).toBe('todo');
  });
});

describe('labelValue()', () => {
  const db = {
    config: {
      columns: [{ id: 'todo', label: 'To Do' }]
    }
  };

  it('returns "(vuoto)" for empty/whitespace strings for non-status fields', () => {
    expect(labelValue(db, 'title', '')).toBe('(vuoto)');
    expect(labelValue(db, 'title', '   ')).toBe('(vuoto)');
  });

  it('truncates values > 60 chars with ellipsis', () => {
    const longStr = 'a'.repeat(65);
    const result = labelValue(db, 'title', longStr);
    expect(result).toBe('a'.repeat(60) + '…');
  });

  it('returns full value if <= 60 chars', () => {
    const str = 'short';
    expect(labelValue(db, 'title', str)).toBe(str);
  });

  it('calls getLabelForStatus for status field', () => {
    expect(labelValue(db, 'status', 'todo')).toBe('To Do');
  });

  it('handles null/undefined values as "(vuoto)"', () => {
    expect(labelValue(db, 'title', null)).toBe('(vuoto)');
    expect(labelValue(db, 'title', undefined)).toBe('(vuoto)');
  });
});

describe('addHistory()', () => {
  it('creates new history array if cardId not in db.history', () => {
    const db = { history: {} };
    addHistory(db, 'card1', 'created', []);
    expect(db.history.card1).toBeDefined();
    expect(db.history.card1.length).toBe(1);
  });

  it('adds entry with id, action, changes, timestamp', () => {
    const db = { history: {} };
    addHistory(db, 'card1', 'updated', [{ field: 'title' }]);
    const entry = db.history.card1[0];
    expect(entry.id).toBeDefined();
    expect(entry.action).toBe('updated');
    expect(entry.changes).toEqual([{ field: 'title' }]);
    expect(entry.timestamp).toBeDefined();
  });

  it('preserves existing history entries for same cardId', () => {
    const db = { history: { card1: [{ id: 'old' }] } };
    addHistory(db, 'card1', 'updated', []);
    expect(db.history.card1.length).toBe(2);
  });

  it('creates valid ISO timestamp', () => {
    const db = { history: {} };
    addHistory(db, 'card1', 'created', []);
    const timestamp = db.history.card1[0].timestamp;
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });
});

describe('broadcast()', () => {
  let mockRes1, mockRes2;

  beforeEach(() => {
    mockRes1 = { write: jest.fn() };
    mockRes2 = { write: jest.fn() };
    clients.clear();
  });

  it('formats event and data into SSE message', () => {
    clients.add(mockRes1);
    broadcast('test', { key: 'value' });
    expect(mockRes1.write).toHaveBeenCalledWith('event: test\ndata: {"key":"value"}\n\n');
  });

  it('sends to all clients in Set', () => {
    clients.add(mockRes1);
    clients.add(mockRes2);
    broadcast('update', {});
    expect(mockRes1.write).toHaveBeenCalled();
    expect(mockRes2.write).toHaveBeenCalled();
  });

  it('handles empty clients Set gracefully', () => {
    expect(() => broadcast('event', {})).not.toThrow();
  });

  it('JSON stringifies data payload', () => {
    clients.add(mockRes1);
    broadcast('event', { a: 1 });
    expect(mockRes1.write).toHaveBeenCalledWith('event: event\ndata: {"a":1}\n\n');
  });
});
