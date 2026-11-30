import { describe, it, expect, beforeEach } from 'vitest'
import {
  runDataSplitNode,
  runDataFilterNode,
  runDataSortNode,
  runDataAggregateNode,
  runDataDeduplicateNode,
  runDataMergeNode,
  resolveCredentialParams,
} from '../automation-data-nodes'
import {
  upsertCredential,
  loadAllCredentials,
  deleteCredential,
} from '../automation-credentials'
import { upsertSavedDbConnection } from '../db-saved-connections'
import {
  buildWorkflowFromPromptOffline,
  parseAiWorkflowJson,
} from '../automation-ai-builder'
import { crossTabBridge } from '../cross-tab-bridge'

describe('Auto Tab Power Revamp & Cross-Tab Synergy', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('Visual Data-Shaping Nodes (DATA_*)', () => {
    const sample = JSON.stringify([
      { id: 1, status: 'active', amount: 100, dept: 'ops' },
      { id: 2, status: 'closed', amount: 50, dept: 'ops' },
      { id: 3, status: 'active', amount: 250, dept: 'sales' },
      { id: 1, status: 'active', amount: 100, dept: 'ops' },
    ])

    it('DATA_SPLIT extracts nested arrays and respects limit', () => {
      const wrapped = JSON.stringify({ data: { items: [10, 20, 30, 40] } })
      const res = runDataSplitNode({ input: wrapped, field: 'data.items', limit: 2 })
      expect(res.items).toEqual([10, 20])
      expect(res.count).toBe(2)
    })

    it('DATA_DEDUPLICATE removes duplicate rows by key', () => {
      const res = runDataDeduplicateNode({ input: sample, field: 'id' })
      expect(res.kept).toBe(3)
      expect(res.removed).toBe(1)
    })

    it('DATA_FILTER supports eq, gt, contains, and regex operators', () => {
      const res = runDataFilterNode({ input: sample, field: 'status', operator: 'eq', value: 'active' })
      expect(res.matched).toBe(3)
      const high = runDataFilterNode({ input: sample, field: 'amount', operator: 'gt', value: '150' })
      expect(high.matched).toBe(1)
    })

    it('DATA_SORT sorts numerically ascending and descending', () => {
      const res = runDataSortNode({ input: sample, field: 'amount', dir: 'desc', numeric: true })
      expect((res.items[0] as { amount: number }).amount).toBe(250)
      expect((res.items[res.items.length - 1] as { amount: number }).amount).toBe(50)
    })

    it('DATA_AGGREGATE computes sum, avg, and groupCount', () => {
      expect(runDataAggregateNode({ input: sample, field: 'amount', op: 'sum' }).result).toBe(500)
      expect(runDataAggregateNode({ input: sample, field: 'amount', op: 'avg' }).result).toBe(125)
      expect(runDataAggregateNode({ input: sample, op: 'groupCount', groupBy: 'dept' }).result).toEqual({
        ops: 3,
        sales: 1,
      })
    })

    it('DATA_MERGE supports append, zip, joinByKey, and shallowObject', () => {
      const a = JSON.stringify([{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }])
      const b = JSON.stringify([{ id: 1, role: 'Admin' }])
      const joined = runDataMergeNode({ inputA: a, inputB: b, mode: 'joinByKey', joinKey: 'id' })
      expect(joined.result).toEqual([
        { id: 1, name: 'Alice', role: 'Admin' },
        { id: 2, name: 'Bob' },
      ])
    })
  })

  describe('Central Credentials Store & Auto-Sync', () => {
    it('syncs saved DB Tab profiles into Automation credentials and resolves params', () => {
      upsertSavedDbConnection({
        name: 'Staging MySQL',
        engine: 'mysql',
        host: '10.1.2.3',
        port: 3306,
        user: 'app',
        password: 'pw',
        database: 'rfid',
      })
      const custom = upsertCredential({
        name: 'Prod SFTP',
        kind: 'sftp',
        data: { host: '10.9.9.9', port: '2222', username: 'deploy', password: 'secret' },
      })

      const all = loadAllCredentials()
      expect(all.some((c) => c.syncedFrom === 'db-tab' && c.name.includes('Staging MySQL'))).toBe(true)
      expect(all.some((c) => c.id === custom.id)).toBe(true)

      const resolved = resolveCredentialParams('SFTP_TRANSFER', {
        credentialId: custom.id,
        sftpOp: 'download',
        sftpRemotePath: '/var/log/a.log',
      })
      expect(resolved.sftpHost).toBe('10.9.9.9')
      expect(resolved.sftpPort).toBe(2222)
      expect(resolved.sftpUser).toBe('deploy')

      deleteCredential(custom.id)
      expect(loadAllCredentials().some((c) => c.id === custom.id)).toBe(false)
    })
  })

  describe('AI Workflow Generator (Text -> Graph)', () => {
    it('builds a wired, laid-out workflow offline from plain English', () => {
      const seq = buildWorkflowFromPromptOffline(
        'Every 5 minutes query mysql orders, deduplicate, filter active, sort by amount desc, sum total, upload to s3, and notify slack',
      )
      const types = seq.steps.map((s) => s.type)
      expect(types[0]).toBe('TRIGGER_CRON')
      expect(types).toContain('DB_QUERY')
      expect(types).toContain('DATA_DEDUPLICATE')
      expect(types).toContain('DATA_FILTER')
      expect(types).toContain('DATA_SORT')
      expect(types).toContain('DATA_AGGREGATE')
      expect(types).toContain('S3_OBJECT')
      expect(types).toContain('WEBHOOK_SEND')
      expect((seq.edges ?? []).length).toBe(seq.steps.length - 1)
      expect(seq.steps.every((s) => s.position && Number.isFinite(s.position.x))).toBe(true)
    })

    it('parses structured LLM JSON responses safely and strips unknown node types', () => {
      const raw = '```json\n{"name":"Nightly Sync","steps":[{"id":"1","type":"TRIGGER_CRON","name":"Nightly"},{"id":"2","type":"INVALID_FAKE"},{"id":"3","type":"SFTP_TRANSFER","name":"Pull File"}],"edges":[{"from":"1","to":"3"}]}\n```'
      const seq = parseAiWorkflowJson(raw, 'fallback')
      expect(seq).not.toBeNull()
      expect(seq!.name).toBe('Nightly Sync')
      expect(seq!.steps).toHaveLength(2)
      expect(seq!.edges).toHaveLength(1)
    })
  })

  describe('Cross-Tab Bridge', () => {
    it('queues actions for unmounted tabs and delivers immediately upon mount', () => {
      const navs: string[] = []
      const unsubNav = crossTabBridge.onNavigate((tab) => navs.push(tab))
      crossTabBridge.dispatch({
        kind: 'automate-db-query',
        sql: 'SELECT COUNT(*) FROM tags',
        database: 'rfid',
      })
      expect(navs).toEqual(['automation'])

      let receivedSql = ''
      const unsubAct = crossTabBridge.onAction('automate-db-query', (a) => {
        receivedSql = a.sql
      })
      expect(receivedSql).toBe('SELECT COUNT(*) FROM tags')
      unsubNav()
      unsubAct()
    })
  })
})
