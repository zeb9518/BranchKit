import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { assetChunk, syncWorkspace } from '../server/cloudAssets.ts'
import { chunkSize, type Manifest } from '../src/assets/manifest.ts'
import { demo } from './fixture.ts'
import { type Project } from '../src/domain/graph.ts'
import type { Bucket } from '../server/revisions.ts'

function fixture() {
  const objects = new Map<string, string>()
  const writes: string[] = [],
    reads: string[] = []
  const bucket: Bucket = {
    list: async () => [...objects.keys()],
    get: async (key) => {
      reads.push(key)
      return objects.get(key)!
    },
    put: async (key, data) => {
      writes.push(key)
      objects.set(key, data)
    },
  }
  async function sync(assets: Manifest, projects: Project[] = []) {
    const r = await syncWorkspace(bucket, { assets, projects, skip: [], base: {} })
    assert.ok('assets' in r)
    return r.assets
  }
  return { sync, objects, writes, reads, bucket }
}
const hash = (data: string) => createHash('sha256').update(data).digest('hex')
const library = (): Manifest[number] => ({
  id: randomUUID(),
  name: '场景',
  version: 1,
  images: [],
  removed: [],
})
const image = (chunks: string[]) => ({
  id: randomUUID(),
  name: '山道',
  kind: 'background' as const,
  chunks,
})

test('超出桥接请求大小的素材分块同步，续传只请求缺块，重复图片和无修改同步不重复传输', async () => {
  const { sync, bucket, reads, writes } = fixture()
  const lib = library()
  const parts = ['A'.repeat(chunkSize), 'B'.repeat(chunkSize), 'C'.repeat(chunkSize)]
  const ids = parts.map(hash)
  lib.images.push(image(ids), image(ids))
  const payload = { assets: [lib], projects: [], base: {}, skip: [] }
  assert.deepEqual(await syncWorkspace(bucket, payload), { missing: ids })
  await assetChunk(bucket, { id: ids[0], data: parts[0] })
  assert.deepEqual(await syncWorkspace(bucket, payload), { missing: ids.slice(1) })
  assert.equal(writes.length, 1)
  for (let i = 1; i < parts.length; i++) await assetChunk(bucket, { id: ids[i], data: parts[i] })
  await sync([lib])
  assert.equal(writes.filter((k) => k.includes('/chunks/')).length, 3)
  writes.length = 0
  assert.deepEqual(await sync([lib]), [lib])
  assert.deepEqual(writes, [])
  assert.deepEqual(reads, [])
  assert.deepEqual(await sync([]), [lib])
  for (const [i, id] of ids.entries()) {
    const response = await assetChunk(bucket, { id })
    assert.equal(response.data === parts[i], true)
  }
  await assert.rejects(assetChunk(bucket, { id: ids[0], data: 'wrong' }), /校验失败/)
  await assert.rejects(assetChunk(bucket, { id: '../outside' }))
})

test('两端分别导入图片及改名后收敛，未使用图片的移除会同步，有节点引用的保留', async () => {
  const { sync, bucket } = fixture()
  const data = 'data:image/png;base64,YQ==',
    id = hash(data)
  await assetChunk(bucket, { id, data })
  const a = library()
  const [b] = await sync([a])
  const x = image([id]),
    y = image([id])
  a.images.push(x)
  b.name = '山河'
  b.version++
  b.images.push(y)
  await sync([a])
  const [both] = await sync([b])
  const [merged] = await sync([a])
  assert.equal(merged.name, '山河')
  assert.deepEqual(new Set(merged.images.map((i) => i.id)), new Set([x.id, y.id]))
  assert.equal(both.images.length, 2)
  await sync([{ ...both, images: [], removed: [x.id, y.id] }])
  assert.equal((await sync([a]))[0].images.length, 0)
  const p = demo()
  p.libraries = [a.id]
  p.nodes[1].media = { background: x.id }
  await sync([a], [p])
  assert.deepEqual((await sync([]))[0].images, [x])
})

test('图片记录损坏或编号冲突时停止合并，不覆盖已有数据', async () => {
  const { sync, objects, bucket } = fixture()
  const lib = library()
  const data = 'data:image/png;base64,YQ==',
    id = hash(data)
  await assetChunk(bucket, { id, data })
  const img = image([id])
  lib.images.push(img)
  await sync([lib])
  const key = [...objects.keys()].find((k) => k.includes('/images/'))!
  const original = objects.get(key)
  img.name = '冲突'
  await assert.rejects(sync([lib]), /相同但内容不同/)
  assert.equal(objects.get(key), original)
  objects.set(key, '{}')
  await assert.rejects(sync([]), /校验失败/)
})
