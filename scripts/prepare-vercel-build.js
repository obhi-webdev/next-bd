
import fs from 'node:fs';
import path from 'node:path';

const source = 'client/dist';
const destination = 'dist';

if (!fs.existsSync(path.join(source, 'index.html'))) {
  throw new Error('Frontend build not found');
}

fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(destination, { recursive: true });

for (const file of fs.readdirSync(source)) {
  if (file === 'index.html') continue;

  fs.cpSync(
    path.join(source, file),
    path.join(destination, file),
    { recursive: true }
  );
}

console.log('Vercel static assets prepared successfully');
