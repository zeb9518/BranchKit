import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import nock from 'nock'
import { demo } from '../src/domain/graph.ts'
import { credentialVault, type KeyStore } from '../server/credentials.ts'
import { cloud } from '../server/cloud.ts'
import { synchronize, type Bucket } from '../server/revisions.ts'

function store() {
  const objects = new Map<string, string>()
  const bucket: Bucket = {
    async list() {
      return Array.from(objects.keys())
    },
    async get(key) {
      return objects.get(key)!
    },
    async remove(key) {
      objects.delete(key)
    },
    async put(key, data) {
      objects.set(key, data)
    },
  }
  return { bucket, objects }
}
const empty = () => ({ projects: [], skip: [], base: {} })
test('双端增量同步、并发编辑和冲突副本可继续编辑，无变更不写入', async () => {
  const { bucket, objects } = store()
  const start = await synchronize(bucket, {
    ...empty(),
    projects: [demo(true)],
  })
  const second = await synchronize(bucket, empty())
  assert.deepEqual(start.projects, second.projects)
  start.projects[0].nodes[1].text = '甲'
  second.projects[0].nodes[1].text = '乙'
  const a = await synchronize(bucket, {
    skip: [],
    projects: start.projects,
    base: start.base,
  })
  const b = await synchronize(bucket, {
    skip: [],
    projects: second.projects,
    base: second.base,
  })
  assert.equal(b.conflicts, 1)
  assert.equal(objects.size, 3)
  assert.deepEqual(b.projects.map((p) => p.nodes[1].text).sort(), ['甲', '乙'].sort())
  const a2 = await synchronize(bucket, {
    skip: [],
    projects: a.projects,
    base: a.base,
  })
  assert.deepEqual(b.projects, a2.projects)
  a2.projects[1].nodes[2].text = '副本修改'
  const a3 = await synchronize(bucket, {
    skip: [],
    projects: a2.projects,
    base: a2.base,
  })
  assert.equal(a3.uploaded, 1)
  const b2 = await synchronize(bucket, {
    skip: [],
    projects: b.projects,
    base: b.base,
  })
  assert.equal(b2.projects[1].nodes[2].text, '副本修改')
  assert.equal(b2.uploaded, 0)
  assert.equal(objects.size, 4)
  const removed = await synchronize(bucket, {
    skip: [],
    projects: [b2.projects[0]],
    base: b2.base,
  })
  assert.equal(removed.projects.length, 1)
  assert.equal(objects.size, 4)
})
test('断网重试不重复写入，下载内容损坏时中止', async () => {
  const { bucket, objects } = store()
  const input = { ...empty(), projects: [demo()] }
  await assert.rejects(
    synchronize(
      {
        ...bucket,
        async put(k, data) {
          await bucket.put(k, data)
          throw Error('network')
        },
      },
      input,
    ),
  )
  assert.equal((await synchronize(bucket, input)).uploaded, 0)
  assert.equal(objects.size, 1)
  await assert.rejects(
    synchronize(
      {
        ...bucket,
        async get() {
          return 'wrong'
        },
      },
      empty(),
    ),
  )
})
const cfg = {
  provider: 'cos',
  bucket: 'example-1250000000',
  region: 'ap-guangzhou',
  prefix: 'branchkit',
  access: 'FAKEID',
  secret: 'TEST_ONLY',
  remember: false,
}
function testVault(home: string) {
  let value: Buffer | undefined
  const keys: KeyStore = {
    read: () => value,
    create: (key) => {
      value = key
    },
    remove: () => {
      value = undefined
    },
  }
  return credentialVault(home, keys)
}
test('默认仅在内存保存凭据，配置和错误不回传密钥', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-config-'))
  const { bucket } = store()
  try {
    const vault = testVault(home)
    const handle = cloud(home, async () => bucket, vault)
    const path = join(home, 'cloud.bin')
    const result = await handle({ action: 'save', config: cfg })
    assert.ok(!JSON.stringify(result).includes(cfg.secret))
    assert.ok(!existsSync(path))
    await handle({ action: 'save', config: { ...cfg, remember: true } })
    assert.equal(statSync(path).mode & 0o777, 0o600)
    assert.equal(existsSync(join(home, 'cloud.json')), false)
    for (const v of [cfg.secret, cfg.access, cfg.bucket])
      assert.equal(readFileSync(path).includes(v), false)
    assert.deepEqual(await cloud(home, undefined, vault)({ action: 'status' }), {
      config: {
        ...('config' in result ? result.config : {}),
        remember: true,
      },
    })
    assert.ok('config' in result && result.config)
    const binding = result.config.target
    assert.ok('error' in (await handle({ action: 'forget', binding })))
    assert.ok('error' in (await handle({ action: 'disconnect', binding: 'wrong' })))
    const paused = await handle({ action: 'disconnect', binding })
    assert.ok('config' in paused && paused.config?.paused)
    assert.ok(!JSON.stringify(paused).includes(cfg.secret))
    assert.ok(existsSync(path))
    let offline = true
    let calls = 0
    const reload = cloud(
      home,
      async () => {
        calls++
        if (offline) throw Error('network')
        return bucket
      },
      vault,
    )
    assert.deepEqual(await reload({ action: 'status' }), paused)
    assert.ok('error' in (await reload({ action: 'sync', binding, payload: empty() })))
    assert.equal(calls, 0)
    assert.ok('error' in (await reload({ action: 'reconnect', binding })))
    const afterFailure = await reload({ action: 'status' })
    assert.ok('config' in afterFailure)
    assert.deepEqual(afterFailure.config, paused.config)
    assert.ok('lastFailure' in afterFailure)
    offline = false
    const resumed = await reload({ action: 'reconnect', binding })
    assert.ok('config' in resumed && resumed.config?.paused === false)
    assert.equal(calls, 2)
    assert.deepEqual(await cloud(home, undefined, vault)({ action: 'status' }), resumed)
    await reload({ action: 'disconnect', binding })
    assert.deepEqual(await reload({ action: 'forget', binding }), {
      config: null,
    })
    assert.equal(existsSync(path), false)
    const bad = await cloud(home, async () => {
      throw Error(cfg.secret)
    })({ action: 'test', config: cfg })
    assert.ok(!JSON.stringify(bad).includes(cfg.secret))
  } finally {
    rmSync(home, { force: true, recursive: true })
  }
})
for (const cos of [true, false])
  test(
    (cos ? '腾讯云 COS' : '阿里云 OSS') + ' 官方 SDK 发起列举、上传、下载与删除请求（拦截 HTTPS）',
    async () => {
      nock.disableNetConnect()
      const home = mkdtempSync(join(tmpdir(), 'bk-api-'))
      try {
        const config = cos
          ? cfg
          : {
              ...cfg,
              provider: 'oss',
              bucket: 'example',
              region: 'oss-cn-hangzhou',
            }
        const host = cos
          ? 'https://example-1250000000.cos.ap-guangzhou.myqcloud.com'
          : 'https://example.oss-cn-hangzhou.aliyuncs.com'
        const project = demo(true)
        const memory = store()
        await synchronize(memory.bucket, { ...empty(), projects: [project] })
        const [path, body] = [...memory.objects][0]
        let key = ''
        const scope = nock(host)
        scope
          .get('/')
          .query(true)
          .times(4)
          .reply(
            200,
            () =>
              '<ListBucketResult><Name>' +
              config.bucket +
              '</Name><Prefix>branchkit/v1/</Prefix><IsTruncated>false</IsTruncated>' +
              (key
                ? '<Contents><Owner><ID>123</ID><DisplayName>example</DisplayName></Owner><Key>' +
                  key +
                  '</Key><Size>4000</Size><LastModified>2026-11-11T10:00:00.000Z</LastModified><ETag>"hash"</ETag></Contents>'
                : '') +
              '</ListBucketResult>',
            { 'Content-Type': 'application/xml' },
          )
        scope.put('/branchkit/v1/' + path).reply(200, '', { ETag: '"hash"' })
        scope.get('/branchkit/v1/' + path).reply(200, body, { 'Content-Type': 'application/json' })
        const handler = cloud(home)
        const first = await handler({ action: 'save', config })
        assert.ok('config' in first && first.config, JSON.stringify(scope.pendingMocks()))
        const binding = first.config.target
        const push = await handler({
          action: 'sync',
          binding,
          payload: { ...empty(), projects: [project] },
        })
        assert.ok('uploaded' in push && push.uploaded === 1, JSON.stringify(scope.pendingMocks()))
        key = 'branchkit/v1/' + path
        const pull = await handler({
          action: 'sync',
          binding,
          payload: empty(),
        })
        assert.ok('downloaded' in pull && pull.downloaded === 1, JSON.stringify(scope.pendingMocks()))
        assert.deepEqual(pull.projects[0], project)
        scope.put(/^\/branchkit\/v1\/history\/.*$/).reply(200, '', { ETag: '"hash"' })
        scope.delete('/branchkit/v1/' + path).reply(204)
        const purge = await handler({
          action: 'sync',
          binding,
          payload: { ...empty(), base: pull.base, changes: { [project.id]: 'purge' } },
        })
        assert.ok('purged' in purge && purge.purged.length === 1, JSON.stringify(purge))
        scope.done()
      } finally {
        nock.cleanAll()
        nock.enableNetConnect()
        rmSync(home, { force: true, recursive: true })
      }
    },
  )
test('连接失败显示腾讯云的 HTTP 状态、错误码、具体操作和匹配的目录，不泄露原始报文', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-error-'))
  nock.disableNetConnect()
  try {
    const handler = cloud(home)
    const host = 'https://example-1250000000.cos.ap-guangzhou.myqcloud.com'
    for (const [code, reason] of [
      ['AccessDenied', 'cos:GetBucket'],
      ['InvalidAccessKeyId', '密钥 ID'],
      ['SignatureDoesNotMatch', '签名不匹配'],
    ]) {
      const scope = nock(host)
        .get('/')
        .query((q) => q.prefix === 'branchkit/v1/')
        .reply(
          403,
          '<Error><Code>' +
            code +
            '</Code><Message>' +
            cfg.secret +
            '</Message><Resource>' +
            cfg.access +
            '</Resource></Error>',
          { 'Content-Type': 'application/xml' },
        )
      const res = await handler({ action: 'test', config: cfg })
      assert.ok('error' in res && res.error)
      assert.ok(
        res.error.includes(code) && res.error.includes(reason) && res.error.includes('HTTP 403'),
        res.error,
      )
      if (code === 'AccessDenied') assert.ok(res.error.includes('branchkit%2Fv1%2F'))
      assert.ok(!res.error.includes(cfg.secret) && !res.error.includes(cfg.access))
      scope.done()
    }
  } finally {
    nock.cleanAll()
    nock.enableNetConnect()
    rmSync(home, { force: true, recursive: true })
  }
})
test('测试连接可通过，后续写入被拒明确指向 PutObject，下载超时指向 GetObject', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-rw-'))
  try {
    const { bucket } = store()
    const handler = cloud(home, async () => bucket)
    const config = await handler({ action: 'save', config: cfg })
    assert.ok('config' in config && config.config)
    const binding = config.config.target
    const p = demo()
    const put = bucket.put
    bucket.put = async () => {
      throw {
        statusCode: 403,
        error: { Code: 'AccessDenied', Message: 'secret' },
      }
    }
    const result = await handler({
      action: 'sync',
      binding,
      payload: { ...empty(), projects: [p] },
    })
    assert.ok('error' in result && result.error?.includes('cos:PutObject'))
    bucket.put = put
    await handler({
      action: 'sync',
      binding,
      payload: { ...empty(), projects: [p] },
    })
    bucket.get = async () => {
      throw { code: 'ETIMEDOUT' }
    }
    const timeout = await handler({
      action: 'sync',
      binding,
      payload: empty(),
    })
    assert.ok(
      'error' in timeout && timeout.error?.includes('GetObject') && timeout.error.includes('超时'),
    )
  } finally {
    rmSync(home, { force: true, recursive: true })
  }
})

test('旧版配置加密迁移，密文损坏时关闭连接，不输出凭据', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-vault-'))
  try {
    const vault = testVault(home)
    const old = join(home, 'cloud.json')
    writeFileSync(old, JSON.stringify({ ...cfg, remember: true }))
    const status = () => cloud(home, undefined, vault)({ action: 'status' })
    const result = await status()
    assert.ok('config' in result && result.config?.remember)
    assert.equal(existsSync(old), false)
    const path = join(home, 'cloud.bin')
    const file = readFileSync(path)
    file[file.length - 1] ^= 1
    writeFileSync(path, file)
    const bad = await status()
    assert.ok('loadError' in bad && bad.config === null)
    assert.ok(!JSON.stringify(bad).includes(cfg.secret))
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
test('钥匙串不可用时加密保存失败，不回退到明文，保留原会话', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-locked-'))
  try {
    const locked = credentialVault(home, {
      read: () => {
        throw Error(cfg.secret)
      },
      create() {},
      remove() {},
    })
    const handle = cloud(home, async () => store().bucket, locked)
    const before = await handle({ action: 'save', config: cfg })
    const failure = await handle({
      action: 'save',
      config: { ...cfg, remember: true },
    })
    assert.ok('error' in failure && !JSON.stringify(failure).includes(cfg.secret))
    assert.equal(locked.exists(), false)
    assert.equal(existsSync(join(home, 'cloud.json')), false)
    const status = await handle({ action: 'status' })
    assert.ok('config' in status && 'config' in before)
    assert.deepEqual(status.config, before.config)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('回收站与恢复跨设备同步，永久删除只留版本关系，离线编辑保留副本', async () => {
  const { bucket, objects } = store()
  const p = demo(),
    id = p.id
  const first = await synchronize(bucket, { ...empty(), projects: [p] })
  const discard = { projects: [], skip: [id], base: first.base, changes: { [id]: 'trash' as const } }
  const a = await synchronize(bucket, discard)
  assert.deepEqual(a.trashed, [p])
  const b = await synchronize(bucket, { ...empty(), projects: [p], base: first.base })
  assert.deepEqual(b.projects, [])
  assert.deepEqual(b.trashed, [p])
  assert.deepEqual((await synchronize(bucket, empty())).trashed, [p])
  const restore = await synchronize(bucket, {
    ...empty(),
    base: b.base,
    projects: b.trashed,
    changes: { [id]: 'restore' },
  })
  assert.deepEqual(restore.projects, [p])
  const back = await synchronize(bucket, { projects: [], skip: [id], base: a.base })
  assert.deepEqual(back.projects, [p])
  objects.set('assets/chunks/shared.json', 'picture')
  objects.set(id + '/readme.json', 'unknown')
  const purge = { ...empty(), base: back.base, changes: { [id]: 'purge' as const } }
  const result = await synchronize(bucket, purge)
  assert.deepEqual(result.purged, [id])
  assert.equal(objects.get('assets/chunks/shared.json'), 'picture')
  assert.equal(objects.get(id + '/readme.json'), 'unknown')
  assert.equal(
    [...objects.values()].some((v) => v.includes(p.name)),
    false,
  )
  assert.equal(objects.size, 3)
  assert.deepEqual((await synchronize(bucket, empty())).projects, [])
  const stale = await synchronize(bucket, { ...empty(), projects: [p], base: first.base })
  assert.deepEqual(stale.projects, [])
  assert.equal(stale.uploaded, 0)
  const offline = { ...p, name: '离线修改' }
  const input = { ...empty(), projects: [offline], base: first.base }
  const edited = await synchronize(bucket, input)
  assert.equal(edited.projects.length, 1)
  assert.notEqual(edited.projects[0].id, id)
  assert.match(edited.projects[0].name, /离线修改/)
  assert.deepEqual((await synchronize(bucket, input)).projects, edited.projects)
})

test('旧版本无删除指令不删除，过期的永久删除不覆盖较新的云端修改', async () => {
  const { bucket, objects } = store()
  const p = demo()
  const first = await synchronize(bucket, { ...empty(), projects: [p] })
  const old = await synchronize(bucket, { ...empty(), base: first.base })
  assert.deepEqual(old.trashed, [p])
  assert.equal(objects.size, 1)
  const updated = { ...p, name: '新版本' }
  await synchronize(bucket, { ...empty(), projects: [updated], base: first.base })
  const result = await synchronize(bucket, {
    ...empty(),
    base: first.base,
    changes: { [p.id]: 'purge' },
  })
  assert.equal(result.blocked, 1)
  assert.deepEqual(result.projects, [updated])
  assert.equal(objects.size, 2)
})

test('连续编辑限制完整快照，历史压缩保留离线分支，删除分支不影响其他项目', async () => {
  const { bucket, objects } = store()
  const p = demo()
  const first = await synchronize(bucket, { ...empty(), projects: [p] })
  let current = first
  for (let i = 1; i <= 15; i++) {
    current = await synchronize(bucket, {
      ...empty(),
      projects: [{ ...p, name: '版本' + i }],
      base: current.base,
    })
    assert.ok(objects.size <= 4)
  }
  assert.equal([...objects.keys()].filter((k) => k.startsWith(p.id + '/')).length, 3)
  const pulled = await synchronize(bucket, { ...empty(), projects: [p], base: first.base })
  assert.equal(pulled.projects[0].name, '版本15')
  const forked = await synchronize(bucket, {
    ...empty(),
    projects: [{ ...p, name: '手稿' }],
    base: first.base,
  })
  assert.equal(forked.projects.length, 2)
  const [left, right] = forked.projects
  const removed = await synchronize(bucket, {
    ...empty(),
    projects: [left],
    base: forked.base,
    changes: { [right.id]: 'purge' },
  })
  assert.deepEqual(removed.projects, [left])
  assert.deepEqual((await synchronize(bucket, empty())).projects, [left])
})

test('清理中断可重试且不重新上传已删除的项目', async () => {
  const { bucket, objects } = store()
  const p = demo()
  const start = await synchronize(bucket, { ...empty(), projects: [p] })
  const request = { ...empty(), base: start.base, changes: { [p.id]: 'purge' as const } }
  await assert.rejects(
    synchronize(
      {
        ...bucket,
        remove: async () => {
          throw Error('network')
        },
      },
      request,
    ),
    /network/,
  )
  assert.deepEqual((await synchronize(bucket, empty())).projects, [])
  assert.equal((await synchronize(bucket, request)).cleaned, 1)
  assert.equal((await synchronize(bucket, request)).cleaned, 0)
  assert.equal(objects.size, 1)
  assert.ok([...objects.keys()][0].startsWith('history/'))
})

test('删除权限不足提示 DeleteObject，补充权限后重试清理', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-delete-'))
  try {
    const { bucket, objects } = store()
    const handler = cloud(home, async () => bucket)
    const config = await handler({ action: 'save', config: cfg })
    assert.ok('config' in config && config.config)
    const binding = config.config.target
    const p = demo()
    const first = await handler({ action: 'sync', binding, payload: { ...empty(), projects: [p] } })
    assert.ok('base' in first)
    const remove = bucket.remove
    bucket.remove = async () => {
      throw { statusCode: 403, code: 'AccessDenied', message: cfg.secret }
    }
    const req = {
      action: 'sync',
      binding,
      payload: { ...empty(), base: first.base, changes: { [p.id]: 'purge' } },
    }
    const error = await handler(req)
    assert.ok(
      'error' in error && error.error?.includes('cos:DeleteObject') && !error.error.includes(cfg.secret),
    )
    bucket.remove = remove
    const retry = await handler(req)
    assert.ok('cleaned' in retry && retry.cleaned === 1)
    assert.equal(objects.size, 1)
  } finally {
    rmSync(home, { force: true, recursive: true })
  }
})

test('同时移入回收站和永久删除时收敛为一次删除', async () => {
  const { bucket, objects } = store()
  const p = demo()
  const { base } = await synchronize(bucket, { ...empty(), projects: [p] })
  const snapshot = await bucket.list()
  const old = { ...bucket, list: async () => snapshot }
  await synchronize(old, { projects: [], skip: [p.id], base, changes: { [p.id]: 'trash' } })
  const purge = { ...empty(), base, changes: { [p.id]: 'purge' as const } }
  await synchronize(old, purge)
  const result = await synchronize(bucket, purge)
  assert.deepEqual(result.projects, [])
  assert.deepEqual(result.trashed, [])
  assert.deepEqual(result.purged, [p.id])
  assert.equal(objects.size, 1)
})
