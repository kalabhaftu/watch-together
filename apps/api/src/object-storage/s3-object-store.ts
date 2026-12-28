import { AwsClient } from 'aws4fetch';
import { S3ObjectStore as SharedS3ObjectStore } from '../../../../packages/object-storage/s3-object-store.js';

export type S3ObjectStore = SharedS3ObjectStore;
export const S3ObjectStore = {
  fromEnvironment: () => SharedS3ObjectStore.fromEnvironment(AwsClient),
};
