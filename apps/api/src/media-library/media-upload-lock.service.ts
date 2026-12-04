import { Injectable } from '@nestjs/common';

@Injectable()
export class MediaUploadLockService {
  private readonly locks = new Map<string, Promise<void>>();

  async run<T>(uploadId: string, action: () => Promise<T>): Promise<T> {
    const key = uploadId.toLowerCase();
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.locks.set(key, current);
    await previous;
    try {
      return await action();
    } finally {
      release();
      if (this.locks.get(key) === current) this.locks.delete(key);
    }
  }
}
