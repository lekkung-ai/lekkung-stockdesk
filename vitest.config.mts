import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// '@/…' เหมือนใน tsconfig (ใช้ตอนทดสอบ component)
export default defineConfig({ resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } } });
