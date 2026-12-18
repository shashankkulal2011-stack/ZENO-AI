import { promises as fs } from 'fs';
import { dataPath, DATA_DIR } from './data-dir';

const F = dataPath('tasks.json');

export type Task = {
  id: string;
  text: string;
  due?: string;
  done: boolean;
};

export const listTasks = async (): Promise<Task[]> => {
  try {
    return JSON.parse(await fs.readFile(F, 'utf8'));
  } catch {
    return [];
  }
};

const save = async (t: Task[]) => {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(F, JSON.stringify(t, null, 1));
};

export async function addTask(text: string, due?: string) {
  const t = await listTasks();
  const e = {
    id: crypto.randomUUID().slice(0, 8),
    text: text.slice(0, 200),
    due: due?.slice(0, 30),
    done: false
  };
  await save([...t, e]);
  return e;
}

export async function doneTask(id: string) {
  const t = await listTasks();
  const x = t.find(a => a.id === id);
  if (!x) throw new Error('No task with that id');
  x.done = true;
  await save(t);
  return x;
}
