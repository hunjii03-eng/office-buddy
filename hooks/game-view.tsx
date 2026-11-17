import type { ClientModule, ClientSurface } from 'claude-code'

import { pickLocale, systemLocale, translate } from './i18n.ts'

// 그림은 패널이 그리고, 이 칸은 클릭해서 키보드 입력만 받아 패널로 넘긴다
const KeyboardArea: ClientModule<{ locale?: string }> = (props, surface: ClientSurface) => {
  const { Text } = surface.elements
  const language = props?.locale ? pickLocale([props.locale]) : systemLocale()

  if (surface.state === undefined) {
    surface.onKey(({ key }) => {
      if (key === 'up' || key === 'w' || key === ' ') surface.post({ control: 'launch' })
      if (key === 'left' || key === 'a') surface.post({ control: 'left' })
      if (key === 'right' || key === 'd') surface.post({ control: 'right' })
    })
    surface.onPointer(({ type }) => {
      if (type === 'down') surface.setState(true)
    })
    surface.setState(false)
  }

  return (
    <Text dimColor>
      {translate(language, surface.state === true ? '키보드 조종 중이에요. ← →로 피하고 스페이스로 발사해요' : '여기를 클릭하면 키보드로 조종해요')}
    </Text>
  )
}

export default KeyboardArea
