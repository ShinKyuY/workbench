import type { ClientModule } from 'claude-code'

// Lies over the pet's cells, draws nothing, and tells the hooks module where the pointer is over them.
const Pointer: ClientModule = (_props, surface) => {
  surface.onPointer(e => {
    if (e.type === 'leave') surface.post({ over: false })
    else surface.post({ over: true, x: e.fine?.x ?? e.x + 0.5, y: e.fine?.y ?? e.y + 0.5 })
  })
  const { Box } = surface.elements
  return <Box flexGrow={1} />
}

export default Pointer
