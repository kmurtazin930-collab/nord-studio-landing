const fs = require('fs');
const os = require('os');
const path = require('path');
const { createJsonlStore } = require('../src/store');

describe('jsonl store', () => {
  test('creates the directory and appends records in order', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nord-store-'));
    const filePath = path.join(dir, 'nested', 'submissions.jsonl');
    const store = createJsonlStore(filePath);

    await Promise.all([
      store.append({ id: 'a', name: 'Анна' }),
      store.append({ id: 'b', name: 'Борис' }),
    ]);

    const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => JSON.parse(line).id)).toEqual(['a', 'b']);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
