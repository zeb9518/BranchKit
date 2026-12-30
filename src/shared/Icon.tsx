export function Icon({
  title,
  children,
  onClick,
  disabled,
  active,
}: {
  title: string
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  active?: boolean
}) {
  const key = (
    {
      选择: 'V',
      平移画布: 'H · 按住空格临时平移',
      自动布局: 'L',
      快捷指令: '⌘ / Ctrl + K',
      放大: '+',
      缩小: '−',
      多选对齐: 'Shift + 点击',
    } as Record<string, string>
  )[title]
  return (
    <button
      aria-pressed={active}
      className={'icon ' + (active ? 'active' : '')}
      title={key ? title + ' (' + key + ')' : title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
