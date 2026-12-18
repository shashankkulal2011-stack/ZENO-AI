import path from 'path';

export const DATA_DIR = path.resolve(
  process.env.ZENO_DATA_DIR || path.join(process.cwd(), '.data')
);

export const dataPath = (...parts: string[]) =>
  path.join(DATA_DIR, ...parts);
