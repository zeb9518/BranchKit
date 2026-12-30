import { z } from 'zod'

// Leave room for JSON in the local bridge's 6.5 MB request limit.
export const chunkSize = 3 * 1024 * 1024
export const digestSchema = z.string().regex(/^[a-f0-9]{64}$/)
export const chunkSchema = z
  .string()
  .min(1)
  .max(chunkSize)
  .regex(/^[A-Za-z0-9+/=,:;\-]+$/)
export const uuid = z.string().uuid()
export const title = z.string().trim().min(1).max(40)
export const imageInfo = z.object({
  id: uuid,
  name: title,
  kind: z.enum(['background', 'portrait']),
})
export const imageRecord = imageInfo.extend({
  chunks: z.array(digestSchema).min(1).max(512),
})
export const libraryRecord = z.object({
  id: uuid,
  name: title,
  version: z.number().int().positive(),
  images: z.array(imageRecord),
  removed: z.array(uuid),
})
export const manifest = z.array(libraryRecord).superRefine((libs, ctx) => {
  const ids = new Set<string>()
  for (const lib of libs) {
    for (const { id } of [lib, ...lib.images]) {
      if (ids.has(id)) ctx.addIssue({ code: 'custom', message: '素材编号重复' })
      ids.add(id)
    }
  }
})
export type Manifest = z.infer<typeof manifest>
