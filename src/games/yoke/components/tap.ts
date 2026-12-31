// 1 本目の指で画面をさわったまま、別の指でボタンを押したとき、iOS は click を出さないことがあるので、指を離したところで受ける
export const tap = (enabled: boolean, action: () => void) => ({
  disabled: !enabled,
  onClick: action,
  onPointerUp: (e: React.PointerEvent) => { if (enabled && !e.isPrimary) action(); },
});
