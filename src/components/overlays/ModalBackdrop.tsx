export interface ModalBackdropProps {
  termWidth: number
  termHeight: number
  onClose: () => void
}

export function ModalBackdrop({ termWidth, termHeight, onClose }: ModalBackdropProps) {
  return (
    <box
      position="absolute"
      left={0}
      top={0}
      width={termWidth}
      height={termHeight}
      zIndex={19}
      onMouseDown={(event) => {
        event.stopPropagation()
        onClose()
      }}
    />
  )
}
