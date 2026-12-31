import { referencedVariables } from './conditions.ts'
import type { Block, Project, Variable } from './graph.ts'

export type ProjectObject = { id: string; name: string; category: string }
export type ObjectData = Pick<Project, 'variables' | 'objects'>

// The graph and saved runs use stable variable IDs. Qualify only display names.
export function qualifiedVariables({ objects, variables }: ObjectData) {
  if (!objects?.length) return variables
  const owners = new Map(objects.map((o) => [o.id, o.name]))
  return variables.map((v) => (v.objectId ? { ...v, name: owners.get(v.objectId) + ' · ' + v.name } : v))
}

export function objectProblem({ objects = [], variables }: ObjectData) {
  const owners = new Set(objects.map((o) => o.id))
  if (owners.size !== objects.length) return '对象 ID 重复'
  if (new Set(objects.map((o) => o.name)).size !== objects.length) return '对象名称已存在'
  if (new Set(variables.map((v) => v.id)).size !== variables.length) return '变量 ID 重复'
  const names = new Set<string>()
  for (const v of variables) {
    if (v.objectId !== undefined && !owners.has(v.objectId)) return '找不到属性所属的对象'
    const key = (v.objectId ?? '') + '/' + v.name
    if (names.has(key))
      return (v.objectId ? '该对象已有同名属性' : '全局变量名已存在') + '「' + v.name + '」'
    names.add(key)
  }
}

export function setOwner(v: Variable, owner: string): Variable {
  const next = { ...v }
  if (owner) next.objectId = owner
  else delete next.objectId
  return next
}

export function moveAttributes(p: ObjectData, ids: Set<string>, owner: string) {
  const variables = p.variables.map((v) => (ids.has(v.id) ? setOwner(v, owner) : v))
  const problem = objectProblem({ ...p, variables })
  if (problem) throw Error(problem)
  return variables
}

// A node may read the same attribute through several ports or rules.
export function attributeReferences(nodes: Block[]) {
  const refs = new Map<string, Block[]>()
  for (const node of nodes) {
    for (const id of new Set(referencedVariables(node))) {
      if (!refs.has(id)) refs.set(id, [])
      refs.get(id)!.push(node)
    }
  }
  return refs
}

export function objectGroups({ objects = [], variables }: ObjectData, query: string) {
  const byOwner = new Map<string, Variable[]>()
  for (const v of variables) {
    const key = v.objectId ?? ''
    if (!byOwner.has(key)) byOwner.set(key, [])
    byOwner.get(key)!.push(v)
  }
  const term = query.trim().toLowerCase()
  const matches = (name: string) => name.toLowerCase().includes(term)
  return [{ id: '', name: '全局变量', category: '' }, ...objects].flatMap((o) => {
    const list = byOwner.get(o.id) ?? []
    const all = matches(o.name) || matches(o.category)
    const visible = all ? list : list.filter((v) => matches(v.name))
    return all || visible.length ? [{ ...o, visible }] : []
  })
}

export function attributePath(text: string) {
  return text.replace(/\s*[.。．·]\s*/g, '.')
}

// Dotted names are only shorthand at creation time. References still use IDs.
export function attributeTarget(p: ObjectData, input: string, owner?: ProjectObject) {
  const text = input.trim()
  const parts = owner ? [text] : attributePath(text).split('.')
  const name = parts.at(-1)!.trim()
  const objectName = owner?.name ?? (parts.length > 1 ? parts[0].trim() : '')
  if (!name || parts.length > 2 || (parts.length === 2 && !objectName))
    return { error: '请填写完整的「对象.属性」或全局变量名' }
  if (name.length > 32 || objectName.length > 32) return { error: '对象名和属性名分别最多 32 个字符' }
  const object = owner ?? p.objects?.find((o) => o.name === objectName)
  const existing =
    !objectName || object
      ? p.variables.find((v) => v.objectId === object?.id && v.name === name)
      : undefined
  return { name, objectName, object, existing }
}

export type Definition = { variable: Variable; object?: ProjectObject }

export function applyDefinition(p: ObjectData, addition: Definition) {
  const { variable, object } = addition
  if (object) (p.objects ??= []).push(object)
  if (!p.variables.some((v) => v.id === variable.id)) p.variables.push(variable)
}
