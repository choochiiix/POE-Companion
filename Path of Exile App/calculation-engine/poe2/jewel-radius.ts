export type JewelNode = { id: string; type: string; x: number; y: number; ascendancyId?: string };

// Pinned 1.0.0 tree coordinates. Small radius 1000 from reference/Data.lua,
// distance multiplier 0.84 from src/Data/Misc.lua at 3d6df1a6600976d50131baa5698e606f31e51db5.
export function smallJewelMembers(socket: JewelNode, allocated: readonly JewelNode[]) {
  if (socket.type !== 'jewelSocket' || !allocated.some(node => node.id === socket.id)) return [];
  return allocated.filter(node => {
    if (node.ascendancyId || !['small', 'attribute', 'notable'].includes(node.type)) return false;
    const distanceSquared = (node.x - socket.x) ** 2 + (node.y - socket.y) ** 2;
    return distanceSquared > 0 && distanceSquared <= (1000 * 0.84) ** 2;
  });
}
