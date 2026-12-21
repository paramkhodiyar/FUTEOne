import fs from "node:fs/promises";
import path from "node:path";
import { getEnv } from "../../config/env.js";

export interface PrivateStorageAdapter {
  save(storageKey: string, content: Buffer): Promise<void>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}

const SAFE_KEY_SEGMENT = /^[a-zA-Z0-9._-]+$/;

/**
 * Resolves a storage key strictly within `baseDir` to block path traversal.
 */
function resolveSafePath(baseDir: string, storageKey: string): string {
  const segments = storageKey.split("/").filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === ".." || !SAFE_KEY_SEGMENT.test(s))) {
    throw new Error("Invalid storage key.");
  }

  const root = path.resolve(baseDir);
  const target = path.resolve(root, ...segments);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new Error("Storage key escapes configured root directory.");
  }
  return target;
}

export class LocalPrivateStorage implements PrivateStorageAdapter {
  constructor(private readonly getBaseDir: () => string = () => getEnv().storageDir) {}

  async save(storageKey: string, content: Buffer): Promise<void> {
    const targetPath = resolveSafePath(this.getBaseDir(), storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    await fs.writeFile(targetPath, content, { mode: 0o600 });
  }

  async read(storageKey: string): Promise<Buffer> {
    const targetPath = resolveSafePath(this.getBaseDir(), storageKey);
    return fs.readFile(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = resolveSafePath(this.getBaseDir(), storageKey);
    await fs.rm(targetPath, { force: true });
  }
}

export const privateStorage: PrivateStorageAdapter = new LocalPrivateStorage();
