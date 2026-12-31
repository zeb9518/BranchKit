import type { Bucket } from './revisions.ts'
type CloudAction = 'init' | 'list' | 'get' | 'put' | 'remove' | 'local' | 'sync'
type CloudTarget = { provider: 'cos' | 'oss'; prefix: string }

const steps = {
  init: '初始化云存储',
  list: '列举同步目录',
  get: '下载项目或素材',
  put: '上传项目或素材',
  remove: '清理云端项目版本',
  local: '保存本机配置',
  sync: '校验项目或素材版本',
}
const reasons: Record<string, string> = {
  InvalidAccessKeyId: '访问密钥 ID 无效或已停用，请核对 ID 和账号。',
  InvalidSecretId: '访问密钥 ID 无效或已停用，请核对 ID 和账号。',
  SignatureDoesNotMatch: '签名不匹配，请核对密钥是否成对、复制时是否遗漏字符，以及桶所在地域。',
  RequestTimeTooSkewed: '本机时间与云端偏差过大，请同步系统时间。',
  RequestExpired: '请求已过期，请检查系统时间再重试。',
  ExpiredToken: '临时凭证已过期，请更换有效凭证。',
  InvalidToken: '临时凭证无效，当前配置只支持长期密钥。',
  NoSuchBucket: '未找到存储桶，请核对完整桶名和所属地域。',
  NoSuchKey: '找不到项目对应的云端版本，请检查历史文件是否被移除。',
  PermanentRedirect: '存储桶地址有误，请使用桶实际所在的地域。',
  AuthorizationHeaderMalformed: '请核对存储桶与地域是否匹配。',
  ENOTFOUND: '无法解析存储桶域名，请检查地域拼写和本机 DNS。',
  EAI_AGAIN: '域名解析暂时失败，请稍后重试。',
  ECONNRESET: '连接被中断，请检查网络或代理设置。',
  ECONNREFUSED: '连接被拒绝，请检查网络或代理设置。',
  ETIMEDOUT: '请求超时，请检查网络后重试。',
  ESOCKETTIMEDOUT: '请求超时，请检查网络后重试。',
  TimeoutError: '请求超时，请检查网络后重试。',
  ConnectionTimeoutError: '连接超时，请检查网络后重试。',
  CERT_HAS_EXPIRED: '服务器证书已过期，请检查系统时间与代理。',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: '无法验证服务器证书，请检查网络代理和系统证书。',
  EACCES: '本机目录权限不足，请检查 BranchKit 数据目录。',
  ENOSPC: '本机磁盘空间不足。',
  AccessDenied: '',
  AccessForbidden: '',
}
const internal: Record<string, string> = {
  'large object': '同步目录中存在超过 16 MB 的文件，请检查目录是否只用于 BranchKit 项目。',
  'invalid history': '云端版本关系异常，请检查历史版本。',
  'ambiguous history': '云端出现重复分支标识，请检查历史版本。',
  'incomplete history': '云端项目历史缺少中间版本，请检查存储桶的生命周期规则或历史备份。',
  'missing delete': '当前存储服务不支持删除，请检查 DeleteObject 权限。',
  'missing base': '云端缺少本机上次同步使用的版本，请确认同步目录或恢复历史文件。',
  'corrupt version': '下载的项目与原版本不一致，已停止合并。请检查云端文件。',
  'invalid pagination': '云端未返回有效分页标记，请稍后重试。',
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}
// Never return SDK messages, request URLs, headers or credentials to the browser.
export function explainFailure(err: unknown, step: CloudAction, c?: CloudTarget) {
  const e = record(err)
  const nested = record(e.error)
  const http = [e.statusCode, e.status, record(e.res).status].find(
    (s) => typeof s === 'number' && s >= 300 && s <= 599,
  )
  const code = [nested.Code, e.code, nested.code, record(e.cause).code, e.name].find(
    (v): v is string => typeof v === 'string' && Object.hasOwn(reasons, v),
  )
  const label = step === 'local' || !c ? '' : c.provider === 'cos' ? '腾讯云 COS · ' : '阿里云 OSS · '
  const api =
    step === 'list'
      ? c?.provider === 'cos'
        ? 'GetBucket'
        : 'ListObjects'
      : step === 'get'
        ? 'GetObject'
        : step === 'put'
          ? 'PutObject'
          : step === 'remove'
            ? 'DeleteObject'
            : ''
  const detail = [api, http && 'HTTP ' + http, code].filter(Boolean).join(' / ')
  let hint = code ? reasons[code] : ''
  if (!hint && typeof e.message === 'string' && Object.hasOwn(internal, e.message))
    hint = internal[e.message]
  if (!hint && (http === 403 || code === 'AccessDenied' || code === 'AccessForbidden') && api && c) {
    const prefix = c.prefix + '/v1/'
    const permission = c.provider === 'cos' ? 'cos:' + api : 'oss:' + api
    hint = '访问被拒绝，请核对 ' + permission + ' 权限及目录 ' + prefix + '。'
    if (step === 'list' && c.provider === 'cos')
      hint += '若策略限制 cos:prefix，请核对 ' + encodeURIComponent(prefix) + '。'
  }
  if (!hint && http === 301) hint = reasons.PermanentRedirect
  if (!hint && http === 404) hint = step === 'get' ? reasons.NoSuchKey : reasons.NoSuchBucket
  if (!hint && typeof http === 'number' && http >= 500) hint = '云服务暂时不可用，请稍后重试。'
  if (!hint)
    hint =
      step === 'sync'
        ? '请检查项目、素材库和版本数据。'
        : step === 'local'
          ? '请检查本机目录权限及磁盘空间。'
          : '未收到可识别的错误码，请重试。'
  return label + steps[step] + '失败' + (detail ? '（' + detail + '）' : '') + '。' + hint
}
export async function checkedBucket(c: CloudTarget, open: () => Promise<Bucket>): Promise<Bucket> {
  const b = await checked('init', c, open)
  return {
    list: () => checked('list', c, () => b.list()),
    get: (key) => checked('get', c, () => b.get(key)),
    remove: b.remove && ((key) => checked('remove', c, () => b.remove!(key))),
    put: (key, data) => checked('put', c, () => b.put(key, data)),
  }
}
export class CloudFailure extends Error {}
async function checked<T>(step: CloudAction, c: CloudTarget, work: () => Promise<T>) {
  try {
    return await work()
  } catch (e) {
    throw new CloudFailure(explainFailure(e, step, c))
  }
}
