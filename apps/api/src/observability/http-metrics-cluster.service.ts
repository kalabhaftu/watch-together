import { Injectable, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisHttpMetricsStore, type HttpMetricsClusterBucket } from './http-metrics-cluster-redis.js';
import { HTTP_LATENCY_BOUNDS, httpLatencyBucket, httpP95UpperBound } from './http-metrics-latency.js';

const BUCKET_SECONDS = 10;
const WINDOW_SECONDS = 300;
const PENDING_SECONDS = 400;
const VALUE_COUNT = 4 + HTTP_LATENCY_BOUNDS.length + 1;

@Injectable()
export class HttpMetricsClusterService implements OnModuleInit, OnModuleDestroy {
  private readonly store = process.env.REDIS_URL?.trim()
    ? new RedisHttpMetricsStore(process.env.REDIS_URL.trim()) : undefined;
  private readonly pending = new Map<number, HttpMetricsClusterBucket>();
  private readonly sealed = new Map<string, HttpMetricsClusterBucket>();
  private timer?: ReturnType<typeof setInterval>;
  private flushing?: Promise<void>;
  private stopping = false;

  onModuleInit(): void {
    if (!this.store) return;
    this.timer = setInterval(() => { void this.flush(); }, BUCKET_SECONDS * 1_000);
    this.timer.unref();
  }

  record(second: number, durationMs: number, status: number): void {
    if (!this.store || this.stopping) return;
    const start = Math.floor(second / BUCKET_SECONDS) * BUCKET_SECONDS;
    let bucket = this.pending.get(start);
    if (!bucket) {
      // Bound memory during outages and discard buckets too old for the shared window.
      for (const key of this.pending.keys()) {
        if (key < second - PENDING_SECONDS || key > second + BUCKET_SECONDS) this.pending.delete(key);
      }
      for (const [id, item] of this.sealed) {
        if (item.start < second - PENDING_SECONDS) this.sealed.delete(id);
      }
      bucket = { id: randomUUID(), start, values: Array<number>(VALUE_COUNT).fill(0) };
      this.pending.set(start, bucket);
    }
    bucket.values[0]!++;
    if (status >= 400 && status < 500) bucket.values[1]!++;
    if (status >= 500) bucket.values[2]!++;
    bucket.values[3]! += durationMs;
    bucket.values[4 + httpLatencyBucket(durationMs)]!++;
  }

  private flush(includeCurrent = false): Promise<void> {
    if (!this.store || this.flushing) return this.flushing ?? Promise.resolve();
    const boundary = Math.floor(Date.now() / 1_000 / BUCKET_SECONDS) * BUCKET_SECONDS;
    for (const [start, bucket] of this.pending) {
      if (includeCurrent || start < boundary) {
        this.pending.delete(start);
        this.sealed.set(bucket.id, bucket);
      }
    }
    // Clock adjustments and prolonged outages must not grow the retry queue indefinitely.
    while (this.sealed.size > 80) this.sealed.delete(this.sealed.keys().next().value!);
    const batch = [...this.sealed.values()];
    if (!batch.length) return Promise.resolve();
    this.flushing = this.store.publish(batch).then((acknowledged) => {
      for (const id of acknowledged) this.sealed.delete(id);
    }).catch(() => {
      // Retain bounded sealed buckets for a later retry. Metrics must not delay requests.
    }).finally(() => { this.flushing = undefined; });
    return this.flushing;
  }

  async snapshot() {
    if (!this.store) throw new ServiceUnavailableException('Cluster metrics are not configured.');
    const end = Math.floor(Date.now() / 1_000 / BUCKET_SECONDS) * BUCKET_SECONDS;
    const start = end - WINDOW_SECONDS;
    const starts = Array.from({ length: WINDOW_SECONDS / BUCKET_SECONDS }, (_, i) => start + i * BUCKET_SECONDS);
    let rows: number[][];
    try { rows = await this.store.read(starts); }
    catch { throw new ServiceUnavailableException('Cluster metrics are temporarily unavailable.'); }
    const total = Array<number>(VALUE_COUNT).fill(0);
    const series = Array.from({ length: 5 }, () => Array<number>(VALUE_COUNT).fill(0));
    rows.forEach((values, index) => values.forEach((value, field) => {
      total[field]! += value;
      series[Math.floor(index / 6)]![field]! += value;
    }));
    const summarize = (values: number[]) => ({
      requests: values[0]!, clientErrors: values[1]!, serverErrors: values[2]!,
      meanMs: values[0] ? Math.round(values[3]! / values[0]! * 10) / 10 : null,
      p95UpperBoundMs: httpP95UpperBound(values.slice(4), values[0]!),
    });
    return {
      scope: 'cluster' as const, aggregation: 'best-effort' as const,
      windowSeconds: WINDOW_SECONDS, bucketSeconds: BUCKET_SECONDS,
      startAt: new Date(start * 1_000).toISOString(), endAt: new Date(end * 1_000).toISOString(),
      checkedAt: new Date().toISOString(), ...summarize(total),
      series: series.map((values, index) => ({
        startAt: new Date((start + index * 60) * 1_000).toISOString(),
        endAt: new Date((start + (index + 1) * 60) * 1_000).toISOString(),
        ...summarize(values),
      })),
    };
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    if (this.flushing) await this.flushing;
    await this.flush(true);
    this.store?.close();
  }
}
