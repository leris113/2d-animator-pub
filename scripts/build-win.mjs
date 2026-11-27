/**
 * Builds FlipDesk as a standalone Windows desktop application (.exe installer + portable .exe).
 * Works cleanly in Windows PowerShell, Command Prompt, and Git Bash.
 */
import { execSync } from 'child_process';

const env = { ...process.env, ELECTRON_BUILD: 'true' };

console.log('1/2 Building FlipDesk production bundle for Windows Electron...');
execSync('npx vite build', { stdio: 'inherit', env });

console.log('2/2 Packaging Windows installer & portable .exe via electron-builder...');
execSync('npx electron-builder --win --config electron-builder.json', {
  stdio: 'inherit',
  env,
});

console.log('Done! Windows builds are ready in the ./release folder.');
