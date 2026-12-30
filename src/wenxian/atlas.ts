import { cast } from './world.ts'

// Coordinates are zero-based, row-major. Keep names stable in saved dialogue.
export type Pose = { label: string; sheet: string; cell: number }
export type Role = { name: string; role: string; bio: string; poses: Pose[] }
function pair(
  name: string,
  role: string,
  bio: string,
  group: string,
  row: number,
  labels: [string, string, string],
): Role {
  return {
    name,
    role,
    bio,
    poses: labels.map((label, i) => ({
      label,
      sheet: 'atlas-' + group + (i ? '-poses' : ''),
      cell: i ? row * 2 + i - 1 : row,
    })),
  }
}
function extra(name: string, role: string, bio: string, cell: number): Role {
  return { name, role, bio, poses: [{ label: '常态', sheet: 'atlas-encounters', cell }] }
}
export const roster: Role[] = [
  pair(
    cast.villager,
    '溪口村 · 守石人',
    '守在村口十六年，等一个能听见石头里叩门声的孩子。',
    'village',
    0,
    ['递纸', '捧信', '静听'],
  ),
  pair(cast.elder, '山中散仙', '常以白鹤为记。他走过的那条山路，藏在两张残页之间。', 'village', 1, [
    '沉思',
    '负伤',
    '展图',
  ]),
  pair(cast.master, '山门 · 掌教', '掌管山门名帖与玉印。考人时，她偏爱翻到书中空白的那页。', 'sect', 0, [
    '授业',
    '阅卷',
    '御剑',
  ]),
  pair(cast.friend, '行脚药师', '背篓里总有刚摘的山花。她扎的灯，连最急的水也打不翻。', 'river', 0, [
    '采药',
    '裹伤',
    '捧灯',
  ]),
  pair(cast.rival, '游侠剑客', '一柄剑，两只酒杯。说要与你分个高下，却从来记得给你留座。', 'river', 1, [
    '抱臂',
    '拔剑',
    '举杯',
  ]),
  extra('摊主', '坊市 · 百宝摊', '开匣要十枚灵石，若是识字，替他抄上几页书也成。', 1),
  extra('陆绫', '山门 · 值守弟子', '守着前山最后一座阵眼。撤离时，她把同行的名字一个个写在袖口。', 3),
  pair(cast.robber, '拦路散修', '常在山路上拦下过客，有时为灵石，有时只为半张旧纸。', 'wild', 0, [
    '拦路',
    '持刀',
    '掂钱',
  ]),
  pair(cast.demon, '禁书引路人', '没人看清过他的脸。他的灯里烧的，都是别人借来的光阴。', 'sect', 1, [
    '邀约',
    '执灯',
    '震怒',
  ]),
  pair(
    cast.fox,
    '雪岭灵狐',
    '额间一抹朱砂，颈下一声铃响。她学会人言后，还记得山林里的旧事。',
    'wild',
    1,
    ['端坐', '蜷伏', '欢喜'],
  ),
  extra('娘', '天门 · 守门人', '认得溪口村的桃花，也认得自家檐下那盏灯。', 0),
  extra('孩子', '溪口村 · 新徒', '从老桃树下跑来，怀里还抱着春天的第一枝花。', 2),
]
export const sheets = [...new Set(roster.flatMap((r) => r.poses.map((f) => f.sheet)))]
export function dimensions(sheet: string) {
  return { columns: 2, rows: sheet.endsWith('-poses') || sheet === 'atlas-encounters' ? 2 : 1 }
}
export function lookup(name?: string) {
  return roster.find((r) => r.name === name)
}
export function poseOf(role: Role, label?: string) {
  return role.poses.find((f) => f.label === label) ?? role.poses[0]
}
export function parseCue(line: string, fallback = '旁白') {
  const match = line.match(/^([^：:【\n]{1,40})(?:【([^】\n]{1,16})】)?[：:]\s*(.*)$/)
  return { speaker: match?.[1] ?? fallback, pose: match?.[2], text: match?.[3] ?? line }
}
// Scene defaults also animate previously saved scripts. Explicit dialogue cues always win.
const directions: Record<string, [string, string, string?]> = {
  test: ['许翁', '静听', '捧信'],
  page: ['许翁', '捧信'],
  letter: ['许翁', '捧信'],
  age: ['许翁', '捧信'],
  hurt: ['沈鹤年', '负伤'],
  secondLetter: ['沈鹤年', '展图'],
  aid: ['叶知微', '裹伤'],
  lamp: ['叶知微', '捧灯'],
  friend: ['叶知微', '捧灯'],
  eaves: ['叶知微', '捧灯'],
  duel: ['裴照', '拔剑'],
  portal: ['裴照', '拔剑'],
  'foe-2': ['裴照', '举杯'],
  school: ['云岫真人', '阅卷'],
  archive: ['云岫真人', '阅卷'],
  crisis: ['云岫真人', '御剑'],
  robber: ['断岳散人', '持刀', '掂钱'],
  'dark-1': ['无相客', '执灯'],
  'dark-2': ['无相客', '震怒'],
  'beast-2': ['白霜', '蜷伏', '欢喜'],
}
export function direction(id: string, speaker: string, index: number, reply = false) {
  const cue = directions[id]
  if (cue?.[0] !== speaker) return
  if (reply) return id === 'test' ? '捧信' : undefined
  return index > 0 && cue[2] ? cue[2] : cue[1]
}
