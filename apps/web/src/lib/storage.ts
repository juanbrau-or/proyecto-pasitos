import { mkdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";

function storageRoot(): string {
  const configured = process.env.PASITOS_STORAGE_ROOT ?? ".pasitos-storage/private";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

function resolveStorageKey(storageKey: string): string {
  const root = storageRoot();
  const target = path.resolve(root, storageKey);
  if (!target.startsWith(root)) {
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

export function certificatePdfStorageKey(certificateId: string): string {
  return `certificates/pasitos-certificado-${certificateId}.pdf`;
}

export function secureFileStorageKey(fileId: string): string {
  return `files/${fileId}.enc`;
}
