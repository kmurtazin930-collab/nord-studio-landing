const fs = require('fs');
const path = require('path');

function createJsonlStore(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('createJsonlStore requires a file path');
  }
  const resolved = path.resolve(filePath);
  let chain = Promise.resolve();

  function append(record) {
    const line = `${JSON.stringify(record)}\n`;
    const run = chain.then(async () => {
      await fs.promises.mkdir(path.dirname(resolved), { recursive: true });
      await fs.promises.appendFile(resolved, line, 'utf8');
    });
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return { filePath: resolved, append };
}

module.exports = { createJsonlStore };
