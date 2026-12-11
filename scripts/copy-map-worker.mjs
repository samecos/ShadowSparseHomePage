// 把 MapLibre GL worker 从 npm 包拷贝到 public，供浏览器独立模块加载。用法：npm run setup:map
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';

const source = path.join(process.cwd(), 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs');
const targetDir = path.join(process.cwd(), 'public', 'map');
const target = path.join(targetDir, 'maplibre-gl-worker.js');

await mkdir(targetDir, { recursive: true });
await cp(source, target);
console.log(`拷贝 MapLibre worker → ${path.relative(process.cwd(), target)}`);
