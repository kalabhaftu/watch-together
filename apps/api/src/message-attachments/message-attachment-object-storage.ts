import type { Readable } from 'node:stream';
import { isMessageAttachmentId } from '../../../../packages/contracts/message-attachments.js';
import { S3ObjectStore } from '../object-storage/s3-object-store.js';
import type { MessageAttachmentStorageEntry } from './message-attachment-storage.service.js';

const PREFIX = 'message-attachments/';

function keyFor(id: string): string {
  if (!isMessageAttachmentId(id)) throw new Error('MESSAGE_ATTACHMENT_ID_INVALID');
  return `${PREFIX}${id.toLowerCase()}.bin`;
}

/** Remote durable objects only. Upload staging remains on the local private filesystem. */
export class MessageAttachmentObjectStorage {
  private readonly store = S3ObjectStore.fromEnvironment();

  get enabled() { return this.store !== null; }

  async publish(id: string, stream: Readable, size: number, sha256: string): Promise<void> {
    if (!this.store) throw new Error('MESSAGE_ATTACHMENT_OBJECT_STORAGE_DISABLED');
    await this.store.put(keyFor(id), stream, size, sha256, true);
  }

  async open(id: string, expectedSize: number): Promise<Readable> {
    if (!this.store) throw new Error('MESSAGE_ATTACHMENT_OBJECT_STORAGE_DISABLED');
    const object = await this.store.open(keyFor(id));
    if (object.size !== expectedSize) {
      object.stream.destroy();
      throw new Error('MESSAGE_ATTACHMENT_FILE_INVALID');
    }
    return object.stream;
  }

  async remove(id: string): Promise<void> {
    if (this.store) await this.store.remove(keyFor(id));
  }

  async list(): Promise<MessageAttachmentStorageEntry[]> {
    if (!this.store) return [];
    const objects = await this.store.list(PREFIX);
    const entries: MessageAttachmentStorageEntry[] = [];
    for (const object of objects) {
      const name = object.key.slice(PREFIX.length);
      const id = name.endsWith('.bin') ? name.slice(0, -4) : '';
      if (!isMessageAttachmentId(id) || object.key !== keyFor(id)) continue;
      entries.push({ attachmentId: id.toLowerCase(), kind: 'stored', fileName: name,
        sizeBytes: object.size, modifiedAt: object.modifiedAt });
    }
    return entries;
  }
}
