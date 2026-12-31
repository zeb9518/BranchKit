import { credentialVault, CredentialError } from './credentials.ts'
import { z } from 'zod'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { checkedBucket, CloudFailure, explainFailure } from './cloudErrors.ts'
import type { Bucket } from './revisions.ts'
import { assetChunk, syncWorkspace } from './cloudAssets.ts'

const settings = z
  .strictObject({
    provider: z.enum(['cos', 'oss']),
    bucket: z
      .string()
      .trim()
      .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/),
    region: z
      .string()
      .trim()
      .regex(/^[a-z]+(-[a-z0-9]+){1,6}$/)
      .max(55),
    prefix: z
      .string()
      .trim()
      .max(150)
      .regex(/^[\w-]+(\/[\w-]+)*$/),
    access: z.string().trim().min(1).max(256),
    secret: z.string().trim().min(1).max(512),
    remember: z.boolean(),
    paused: z.boolean().default(false),
  })
  .refine((c) => (c.provider === 'cos' ? /-\d+$/.test(c.bucket) : c.region.startsWith('oss-')))
type Settings = z.infer<typeof settings>
function target(c: Settings) {
  return createHash('sha256')
    .update(JSON.stringify([c.provider, c.bucket, c.region, c.prefix]))
    .digest('hex')
}
async function storage(c: Settings): Promise<Bucket> {
  const prefix = c.prefix + '/v1/'
  const keys = (rows: { key: string; size: number }[]) =>
    rows
      .filter((r) => r.key.startsWith(prefix))
      .map((r) => {
        if (r.size > 16 * 1024 * 1024) throw Error('large object')
        return r.key.slice(prefix.length)
      })
  if (c.provider === 'cos') {
    const { default: COS } = await import('cos-nodejs-sdk-v5')
    const client = new COS({
      SecretId: c.access,
      SecretKey: c.secret,
      Protocol: 'https:',
      Timeout: 15000,
    })
    const opt = { Region: c.region, Bucket: c.bucket }
    return {
      async list() {
        let Marker = ''
        const out: string[] = []
        do {
          const page = await client.getBucket({
            ...opt,
            Prefix: prefix,
            Marker,
            MaxKeys: 1000,
          })
          out.push(
            ...keys(
              (page.Contents ?? []).map((r) => ({
                key: r.Key,
                size: Number(r.Size),
              })),
            ),
          )
          if (String(page.IsTruncated) !== 'true') break
          if (!page.NextMarker || page.NextMarker === Marker) throw Error('invalid pagination')
          Marker = page.NextMarker
        } while (Marker)
        return out
      },
      async get(k) {
        return (await client.getObject({ ...opt, Key: prefix + k })).Body.toString('utf8')
      },
      async remove(k) {
        await client.deleteObject({ ...opt, Key: prefix + k })
      },
      async put(k, data) {
        await client.putObject({
          ...opt,
          Key: prefix + k,
          Body: Buffer.from(data),
          ContentType: 'application/json',
          ACL: 'private',
        })
      },
    }
  }
  const { default: OSS } = await import('ali-oss')
  const client = new OSS({
    region: c.region,
    bucket: c.bucket,
    accessKeyId: c.access,
    accessKeySecret: c.secret,
    secure: true,
    authorizationV4: true,
    timeout: 15000,
  })
  return {
    async list() {
      let marker = ''
      const out: string[] = []
      do {
        const page = await client.list({ prefix, marker, 'max-keys': 1000 }, {})
        out.push(...keys((page.objects ?? []).map((r) => ({ key: r.name, size: r.size }))))
        if (!page.isTruncated) break
        if (!page.nextMarker || page.nextMarker === marker) throw Error('invalid pagination')
        marker = page.nextMarker
      } while (marker)
      return out
    },
    async get(k) {
      return (await client.get(prefix + k)).content.toString('utf8')
    },
    async remove(k) {
      await client.delete(prefix + k)
    },
    async put(k, data) {
      await client.put(prefix + k, Buffer.from(data), {
        headers: {
          'Content-Type': 'application/json',
          'x-oss-object-acl': 'private',
        },
      })
    },
  }
}
export function cloud(home: string, connect = storage, vault = credentialVault(home)) {
  const legacy = join(home, 'cloud.json')
  let current: Settings | undefined
  let loadError: string | undefined
  try {
    if (vault.exists()) {
      current = settings.parse(vault.load())
    } else if (existsSync(legacy)) {
      const old = settings.parse(JSON.parse(readFileSync(legacy, 'utf8')))
      vault.save(old)
      current = old
    }
    if (current) rmSync(legacy, { force: true })
  } catch {
    loadError = existsSync(legacy)
      ? '旧版明文配置迁移未完成，原文件已保留。请检查钥匙串及文件权限。'
      : '无法解密本机配置。请检查钥匙串或重新填写云存储配置。'
  }
  function save(c: Settings) {
    if (c.remember) vault.save(c)
    else if (current?.remember) vault.forget()
    rmSync(legacy, { force: true })
    current = c
    loadError = undefined
    return status()
  }
  function status() {
    if (!current) return { config: null }
    const { provider, bucket, region, prefix, remember, paused } = current
    return {
      config: {
        provider,
        bucket,
        region,
        prefix,
        remember,
        paused,
        target: target(current),
      },
    }
  }
  const open = (c: Settings) => checkedBucket(c, () => connect(c))
  let lastFailure: string | undefined
  let busy = false
  return async (input: unknown) => {
    const { action, config, payload, binding } = z
      .strictObject({
        action: z.enum(['status', 'test', 'save', 'disconnect', 'reconnect', 'forget', 'sync', 'asset']),
        config: z.unknown().optional(),
        payload: z.unknown().optional(),
        binding: z.string().optional(),
      })
      .parse(input)
    if (action === 'status')
      return loadError
        ? { ...status(), loadError }
        : lastFailure
          ? { ...status(), lastFailure }
          : status()
    if (busy) return { error: '同步进行中，请稍后重试' }
    busy = true
    lastFailure = undefined
    let checkingProjects = false
    try {
      if (action !== 'save' && action !== 'test') {
        if (!current)
          return {
            error: '本机未保存连接。若开发服务已重启，未记住的密钥需要重新填写。',
          }
        if (target(current) !== binding) return { error: '存储桶配置已变更，请刷新后重试。' }
        if (action === 'disconnect') return save({ ...current, paused: true })
        if (action === 'reconnect') {
          await (await open(current)).list()
          return save({ ...current, paused: false })
        }
        if (action === 'forget') {
          if (!current.paused) return { error: '请先断开连接，再忘记配置。' }
          if (current.remember) vault.forget()
          rmSync(legacy, { force: true })
          current = undefined
          return status()
        }
        if (current.paused) return { error: '云存储已断开，请重新连接后再同步。' }
        checkingProjects = true
        const bucket = await open(current)
        return action === 'asset'
          ? await assetChunk(bucket, payload)
          : await syncWorkspace(bucket, payload)
      }
      const parsed = settings.safeParse(config)
      if (!parsed.success)
        return {
          error: '请检查存储桶名、地域、目录和密钥。腾讯云桶名需包含 APPID，阿里云地域以 oss- 开头。',
        }
      const c = parsed.data
      const list = await (await open(c)).list()
      if (action === 'test') return { count: list.length }
      return save({ ...c, paused: false })
    } catch (e) {
      lastFailure =
        e instanceof CloudFailure || e instanceof CredentialError
          ? e.message
          : explainFailure(e, checkingProjects ? 'sync' : 'local')
      return { error: lastFailure }
    } finally {
      busy = false
    }
  }
}
