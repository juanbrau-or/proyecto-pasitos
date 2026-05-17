import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

type Identifiable = { id: string };

const dataDirectory = path.join(process.cwd(), "src", "lib", "db", "data");

async function ensureDirectory(): Promise<void> {
  await mkdir(dataDirectory, { recursive: true });
}

async function readJsonArray<TRecord>(fileName: string, fallback: TRecord[]): Promise<TRecord[]> {
  await ensureDirectory();
  const filePath = path.join(dataDirectory, fileName);

  try {
    const raw = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TRecord[]) : fallback;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      await writeJsonArray(fileName, fallback);
      return fallback;
    }
    throw error;
  }
}

async function writeJsonArray<TRecord>(fileName: string, records: TRecord[]): Promise<void> {
  await ensureDirectory();
  const filePath = path.join(dataDirectory, fileName);
  await writeFile(filePath, `${JSON.stringify(records, null, 2)}\n`, "utf8");
}

export interface Repository<TRecord extends Identifiable> {
  findMany: () => Promise<TRecord[]>;
  findById: (id: string) => Promise<TRecord | null>;
  create: (record: TRecord) => Promise<TRecord>;
  update: (id: string, patch: Partial<Omit<TRecord, "id">>) => Promise<TRecord | null>;
}

export function createJsonRepository<TRecord extends Identifiable>(
  fileName: string,
  seed: () => TRecord[],
): Repository<TRecord> {
  async function all(): Promise<TRecord[]> {
    return readJsonArray<TRecord>(fileName, seed());
  }

  return {
    async findMany() {
      return all();
    },
    async findById(id: string) {
      const records = await all();
      return records.find((record) => record.id === id) ?? null;
    },
    async create(record: TRecord) {
      const records = await all();
      const nextRecords = [...records, record];
      await writeJsonArray(fileName, nextRecords);
      return record;
    },
    async update(id: string, patch: Partial<Omit<TRecord, "id">>) {
      const records = await all();
      const existingIndex = records.findIndex((record) => record.id === id);
      if (existingIndex === -1) {
        return null;
      }

      const existing = records[existingIndex];
      const updated = { ...existing, ...patch };
      const nextRecords = records.toSpliced(existingIndex, 1, updated);
      await writeJsonArray(fileName, nextRecords);
      return updated;
    },
  };
}
