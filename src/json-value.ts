/** JSON 值类型（DSH 0.2.x 起 dsh-tools 不再导出 JsonValue，本地定义保持结构兼容）。 */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue }
