import { spawnSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

export class CredentialError extends Error {}
export interface KeyStore {
  read(): Buffer | undefined
  create(key: Buffer): void
  remove(): void
}
const unavailable = '无法访问 macOS 钥匙串。请解锁钥匙串，或取消勾选加密保存。'

export function macKeychain(directory: string): KeyStore {
  const account = createHash('sha256').update(resolve(directory)).digest('hex')
  const fields = ['-s', 'com.branchkit.cloud.v1', '-a', account]
  function run(args: string[], input?: string) {
    if (process.platform !== 'darwin') throw new CredentialError(unavailable)
    const result = spawnSync('/usr/bin/security', args, {
      input,
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 4096,
    })
    if (result.status === 44 && !input) return undefined
    if (result.status !== 0) throw new CredentialError(unavailable)
    return result.stdout.trim()
  }
  return {
    read() {
      const value = run(['find-generic-password', ...fields, '-w'])
      if (value === undefined) return
      if (!/^[a-f0-9]{64}$/.test(value)) throw new CredentialError(unavailable)
      return Buffer.from(value, 'hex')
    },
    create(key) {
      // Only a random hex key enters the private stdin pipe. Never put secrets in argv or logs.
      run(['-i'], 'add-generic-password ' + fields.join(' ') + ' -w ' + key.toString('hex') + '\n')
      if (!this.read()?.equals(key)) throw new CredentialError(unavailable)
    },
    remove() {
      run(['delete-generic-password', ...fields])
    },
  }
}

// Binary envelope: version, 96-bit nonce, 128-bit authentication tag, ciphertext.
const header = Buffer.from('BKC1')
export function credentialVault(directory: string, keys: KeyStore = macKeychain(directory)) {
  const path = join(directory, 'cloud.bin')
  function checkDirectory() {
    if (lstatSync(directory).isSymbolicLink()) throw new CredentialError('配置目录不能是符号链接。')
  }
  return {
    exists: () => existsSync(path),
    load() {
      checkDirectory()
      const info = lstatSync(path)
      if (!info.isFile() || info.size < 33 || info.size > 16384)
        throw new CredentialError('加密配置文件异常。')
      const bytes = readFileSync(path)
      const key = keys.read()
      if (!key || !bytes.subarray(0, 4).equals(header))
        throw new CredentialError('无法解锁本机配置，请检查钥匙串或重新填写。')
      const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(4, 16), { authTagLength: 16 })
      decipher.setAAD(header)
      decipher.setAuthTag(bytes.subarray(16, 32))
      return JSON.parse(
        Buffer.concat([decipher.update(bytes.subarray(32)), decipher.final()]).toString('utf8'),
      ) as unknown
    },
    save(config: unknown) {
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      checkDirectory()
      let key = keys.read()
      if (!key) {
        key = randomBytes(32)
        keys.create(key)
      }
      const nonce = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, nonce, {
        authTagLength: 16,
      })
      cipher.setAAD(header)
      const data = Buffer.concat([cipher.update(JSON.stringify(config), 'utf8'), cipher.final()])
      const tmp = path + '.' + randomUUID()
      try {
        writeFileSync(tmp, Buffer.concat([header, nonce, cipher.getAuthTag(), data]), {
          mode: 0o600,
          flag: 'wx',
        })
        renameSync(tmp, path)
      } finally {
        rmSync(tmp, { force: true })
      }
    },
    forget() {
      if (!existsSync(path)) return
      checkDirectory()
      keys.remove()
      rmSync(path, { force: true })
    },
  }
}
