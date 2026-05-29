import { mkdir, readFile, stat, unlink, writeFile } from "fs/promises";
import path from "path";

function storageRoot(): string {
  const configured = process.env.PASITOS_STORAGE_ROOT;
  if (!configured || configured === ".pasitos-storage/private") {
    return path.join(/*turbopackIgnore: true*/ process.cwd(), ".pasitos-storage", "private");
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

function resolveStorageKey(storageKey: string): string {
  const root = storageRoot();
  const target = path.resolve(root, /*turbopackIgnore: true*/ storageKey);
  const relative = path.relative(root, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Invalid storage key");
  }
  return target;
}

export async function writePrivateFile(storageKey: string, contents: Buffer): Promise<void> {
  const target = resolveStorageKey(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents);
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  return readFile(resolveStorageKey(storageKey));
}

export async function privateFileExists(storageKey: string): Promise<boolean> {
  try {
    await stat(resolveStorageKey(storageKey));
    return true;
  } catch {
    return false;
  }
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  try {
    await unlink(resolveStorageKey(storageKey));
  } catch (error) {
    const maybeNodeError = error as NodeJS.ErrnoException;
    if (maybeNodeError.code !== "ENOENT") throw error;
  }
}

export function certificatePdfStorageKey(certificateId: string): string {
  return `certificates/pasitos-certificado-${certificateId}.pdf`;
}

export function secureFileStorageKey(fileId: string): string {
  return `files/${fileId}.enc`;
}
