import { describe, it, expect } from 'vitest'
import {
  buildSyncPlan,
  matchesExcludePatterns,
  previewBatchRename,
  type SyncFileEntry,
} from '../sftp-sync'
import {
  computeTransferMetrics,
  formatSpeed,
  resolveConflictPath,
  type TransferQueueItem,
} from '../sftp-transfer-queue'
import { buildS3PresignedGetUrl } from '../../../electron/files-extended-handler'

describe('Files Tab Power Features', () => {
  describe('Directory Sync & Exclude Globs', () => {
    it('matches glob exclude patterns case-insensitively', () => {
      expect(matchesExcludePatterns('.git', ['.git', '*.tmp'])).toBe(true)
      expect(matchesExcludePatterns('cache.TMP', ['.git', '*.tmp'])).toBe(true)
      expect(matchesExcludePatterns('report.csv', ['.git', '*.tmp'])).toBe(false)
    })

    it('computes accurate upload/download/delete sync plan', () => {
      const local: SyncFileEntry[] = [
        { name: 'new.txt', type: 'file', size: 100, mtime: 2000 },
        { name: 'updated.txt', type: 'file', size: 300, mtime: 3000 },
        { name: 'same.txt', type: 'file', size: 50, mtime: 1000 },
        { name: 'ignore.tmp', type: 'file', size: 10, mtime: 5000 },
      ]
      const remote: SyncFileEntry[] = [
        { name: 'updated.txt', type: 'file', size: 200, mtime: 1000 },
        { name: 'same.txt', type: 'file', size: 50, mtime: 1000 },
        { name: 'extra.log', type: 'file', size: 99, mtime: 1000 },
      ]
      const plan = buildSyncPlan(local, remote, {
        direction: 'upload',
        deleteExtraneous: true,
        excludes: ['*.tmp'],
      })
      expect(plan.find((p) => p.name === 'ignore.tmp')).toBeUndefined()
      expect(plan.find((p) => p.name === 'new.txt')?.action).toBe('upload-new')
      expect(plan.find((p) => p.name === 'updated.txt')?.action).toBe('upload-newer')
      expect(plan.find((p) => p.name === 'same.txt')?.action).toBe('same')
      expect(plan.find((p) => p.name === 'extra.log')?.action).toBe('delete-remote')
    })
  })

  describe('Batch Regex Rename', () => {
    it('supports regex replace, prefix/suffix, padded counters, and conflict detection', () => {
      const out = previewBatchRename(['img_01.png', 'img_02.png'], {
        find: '^img_\\d+',
        replace: 'photo_{nnn}',
        useRegex: true,
        caseSensitive: false,
        prefix: '2026_',
        suffix: '_v2',
        startCounter: 5,
      })
      expect(out[0]?.next).toBe('2026_photo_005_v2.png')
      expect(out[1]?.next).toBe('2026_photo_006_v2.png')
      expect(out.every((o) => !o.conflict)).toBe(true)

      const conflicts = previewBatchRename(['a.txt', 'b.txt'], {
        find: '^[ab]',
        replace: 'same',
        useRegex: true,
        caseSensitive: false,
        prefix: '',
        suffix: '',
        startCounter: 1,
      })
      expect(conflicts.some((c) => c.conflict)).toBe(true)
    })
  })

  describe('Transfer Queue Metrics & Conflict Policies', () => {
    it('calculates progress, speed, and ETA accurately', () => {
      const item: TransferQueueItem = {
        id: 't1',
        direction: 'upload',
        name: 'big.bin',
        sourcePath: '/tmp/big.bin',
        destPath: '/remote/big.bin',
        loaded: 512 * 1024,
        total: 1024 * 1024,
        status: 'running',
        startedAt: 1000,
      }
      const m = computeTransferMetrics(item, 3000) // 2 sec elapsed -> 256 KB/s -> ETA 2s
      expect(m.percent).toBe(50)
      expect(m.bytesPerSec).toBe(262144)
      expect(m.etaSec).toBe(2)
      expect(formatSpeed(m.bytesPerSec)).toBe('256.0 KB/s')
    })

    it('resolves conflict policies cleanly', () => {
      expect(resolveConflictPath('/dir/a.txt', 'skip')).toBeNull()
      expect(resolveConflictPath('/dir/a.txt', 'overwrite')).toBe('/dir/a.txt')
      const kept = resolveConflictPath('/dir/a.txt', 'keep-both')
      expect(kept).toMatch(/^\/dir\/a_\d{6}\.txt$/)
    })
  })

  describe('Pure-Crypto AWS SigV4 S3 Presigner', () => {
    it('generates valid AWS4-HMAC-SHA256 presigned GET URLs for AWS and custom endpoints', () => {
      const url = buildS3PresignedGetUrl({
        bucket: 'my-bucket',
        key: 'folder/report 1.csv',
        region: 'eu-west-1',
        accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
        secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
        expiresInSec: 900,
      })
      expect(url).toContain('https://my-bucket.s3.eu-west-1.amazonaws.com/folder/report%201.csv?')
      expect(url).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256')
      expect(url).toContain('X-Amz-Expires=900')
      expect(url).toMatch(/X-Amz-Signature=[0-9a-f]{64}/)

      const minio = buildS3PresignedGetUrl({
        bucket: 'logs',
        key: 'app.log',
        region: 'us-east-1',
        accessKeyId: 'minioadmin',
        secretAccessKey: 'minioadmin',
        endpoint: 'http://127.0.0.1:9000',
        forcePathStyle: true,
        expiresInSec: 600,
      })
      expect(minio).toContain('http://127.0.0.1:9000/logs/app.log?')
      expect(minio).toMatch(/X-Amz-Signature=[0-9a-f]{64}/)
    })
  })
})
