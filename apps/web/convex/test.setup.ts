/// <reference types="vite/client" />

const all = import.meta.glob('./**/*.ts');

export const modules = Object.fromEntries(
  Object.entries(all).filter(
    ([path]) => !path.includes('.test.') && !path.endsWith('test.setup.ts')
  )
);
