const fs = require('node:fs/promises');
const path = require('node:path');

async function buildFrontend() {
  const source = path.resolve(__dirname, '..', 'frontend');
  const output = path.resolve(__dirname, '..', 'public');
  await fs.mkdir(output, { recursive: true });
  await fs.cp(source, output, { recursive: true, force: true });
}

buildFrontend().catch((error) => {
  console.error('Frontend asset build failed:', error);
  process.exitCode = 1;
});
