import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import nock from 'nock'
import { demo } from '../src/graph.ts'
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
    async put(key, data) {
      objects.set(key, data)
    },
  }
  return { bucket, objects }
}
const empty = () => ({ projects: [], skip: [], base: {} })
test('双端增量同步、并发编辑和冲突副本可继续编辑，无变更不写入', async () => {
  const { bucket, objects } = store()
  const start = await synchronize(bucket, { ...empty(), projects: [demo(true)] })
  const second = await synchronize(bucket, empty())
  assert.deepEqual(start.projects, second.projects)
  start.projects[0].nodes[1].text = '甲'
  second.projects[0].nodes[1].text = '乙'
  const a = await synchronize(bucket, { skip: [], projects: start.projects, base: start.base })
  const b = await synchronize(bucket, { skip: [], projects: second.projects, base: second.base })
  assert.equal(b.conflicts, 1)
  assert.equal(objects.size, 3)
  assert.deepEqual(b.projects.map((p) => p.nodes[1].text).sort(), ['甲', '乙'].sort())
  const a2 = await synchronize(bucket, { skip: [], projects: a.projects, base: a.base })
  assert.deepEqual(b.projects, a2.projects)
  a2.projects[1].nodes[2].text = '副本修改'
  const a3 = await synchronize(bucket, { skip: [], projects: a2.projects, base: a2.base })
  assert.equal(a3.uploaded, 1)
  const b2 = await synchronize(bucket, { skip: [], projects: b.projects, base: b.base })
  assert.equal(b2.projects[1].nodes[2].text, '副本修改')
  assert.equal(b2.uploaded, 0)
  assert.equal(objects.size, 4)
  const removed = await synchronize(bucket, { skip: [], projects: [b2.projects[0]], base: b2.base })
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
test('默认仅在内存保存凭据，配置和错误不回传密钥', async () => {
  const home = mkdtempSync(join(tmpdir(), 'bk-config-'))
  const { bucket } = store()
  try {
    const handle = cloud(home, async () => bucket)
    const path = join(home, 'cloud.json')
    const result = await handle({ action: 'save', config: cfg })
    assert.ok(!JSON.stringify(result).includes(cfg.secret))
    assert.ok(!existsSync(path))
    await handle({ action: 'save', config: { ...cfg, remember: true } })
    assert.equal(statSync(path).mode & 0o777, 0o600)
    assert.deepEqual(await cloud(home)({ action: 'status' }), {
      config: { ...('config' in result ? result.config : {}), remember: true },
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
    const reload = cloud(home, async () => {
      calls++
      if (offline) throw Error('network')
      return bucket
    })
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
    assert.deepEqual(await cloud(home)({ action: 'status' }), resumed)
    await reload({ action: 'disconnect', binding })
    assert.deepEqual(await reload({ action: 'forget', binding }), { config: null })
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
    (cos ? '腾讯云 COS' : '阿里云 OSS') + ' 官方 SDK 发起列举、上传和下载请求（拦截 HTTPS）',
    async () => {
      nock.disableNetConnect()
      const home = mkdtempSync(join(tmpdir(), 'bk-api-'))
      try {
        const config = cos
          ? cfg
          : { ...cfg, provider: 'oss', bucket: 'example', region: 'oss-cn-hangzhou' }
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
          .times(3)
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
        const pull = await handler({ action: 'sync', binding, payload: empty() })
        assert.ok('downloaded' in pull && pull.downloaded === 1, JSON.stringify(scope.pendingMocks()))
        assert.deepEqual(pull.projects[0], project)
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
      throw { statusCode: 403, error: { Code: 'AccessDenied', Message: 'secret' } }
    }
    const result = await handler({ action: 'sync', binding, payload: { ...empty(), projects: [p] } })
    assert.ok('error' in result && result.error?.includes('cos:PutObject'))
    bucket.put = put
    await handler({ action: 'sync', binding, payload: { ...empty(), projects: [p] } })
    bucket.get = async () => {
      throw { code: 'ETIMEDOUT' }
    }
    const timeout = await handler({ action: 'sync', binding, payload: empty() })
    assert.ok(
      'error' in timeout && timeout.error?.includes('GetObject') && timeout.error.includes('超时'),
    )
  } finally {
    rmSync(home, { force: true, recursive: true })
  }
})
