import { exportExpenses, exportToNewFolder } from '@/src/data/exportExpenses';
import { listExpenses } from '@/src/data/expenseRepository';
import type { AppDatabase } from '@/src/db/types';

const mockFiles = new Map<string, string>();
const mockPick = jest.fn();

jest.mock('@/src/data/expenseRepository', () => ({ listExpenses: jest.fn() }));
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get name() {
      return this.uri.split('/').pop();
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    textSync() {
      return mockFiles.get(this.uri);
    }
    writeSync(content: string) {
      mockFiles.set(this.uri, content);
    }
    async write(content: string) {
      mockFiles.set(this.uri, content);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    static pickDirectoryAsync = () => mockPick();
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return this.uri !== 'gone';
    }
    createFile(name: string) {
      return new File(this.uri, name);
    }
  }
  return { File, Directory, Paths: { document: 'app' } };
});

const db = {} as AppDatabase;
const folder = () => new (jest.requireMock('expo-file-system').Directory)('docs');

beforeEach(() => {
  mockFiles.clear();
  mockPick.mockReset();
  jest.mocked(listExpenses).mockResolvedValue([
    {
      id: 'e1',
      amountCents: 100,
      currency: 'EUR',
      occurredAt: '2026-12-11T09:30:00',
      note: null,
      categoryId: 'c',
      subcategoryId: 's',
      categoryName: 'Casa',
      subcategoryName: 'Altro',
    },
  ]);
});

it('sceglie la cartella una volta sola', async () => {
  expect(await exportExpenses(db)).toEqual({ status: 'needs-folder' });
  mockPick.mockResolvedValue(folder());
  expect((await exportToNewFolder(db)).status).toBe('saved');
  expect((await exportExpenses(db)).status).toBe('saved');
  expect(mockPick).toHaveBeenCalledTimes(1);
});

it('chiede di nuovo la cartella se quella ricordata non esiste più', async () => {
  mockFiles.set('app/export-folder.txt', 'gone');
  expect(await exportExpenses(db)).toEqual({ status: 'needs-folder' });
  expect(mockFiles.has('app/export-folder.txt')).toBe(false);
});

it('chiudere il selettore non è un errore', async () => {
  mockPick.mockRejectedValue(new Error('The file picker was cancelled by the user'));
  expect(await exportToNewFolder(db)).toEqual({ status: 'cancelled' });
});
