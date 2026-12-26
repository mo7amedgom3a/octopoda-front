import { DrawingNode } from '../drawing/DrawingNode'
import { ContainerNode } from './ContainerNode'
import { BoardNode, ZoneNode } from './DecorNodes'
import { ResourceNode } from './ResourceNode'

export const nodeTypes = {
  resource: ResourceNode,
  container: ContainerNode,
  zone: ZoneNode,
  board: BoardNode,
  drawing: DrawingNode,
}
