// AI Village — A* Pathfinding Engine su Grafo di Waypoint

class GraphAStar {
  constructor(nodes = {}) {
    this.nodes = nodes; // { [id]: { id, x, y, connections: [id, ...] } }
  }

  setNodes(nodes) {
    this.nodes = nodes;
  }

  // Trova il nodo più vicino a una coordinata (x, y)
  findNearestNode(x, y) {
    let nearest = null;
    let minDist = Infinity;

    for (const id in this.nodes) {
      const node = this.nodes[id];
      const dist = Math.hypot(node.x - x, node.y - y);
      if (dist < minDist) {
        minDist = dist;
        nearest = node;
      }
    }
    return nearest;
  }

  // Euristica euclidea
  heuristic(nodeA, nodeB) {
    return Math.hypot(nodeA.x - nodeB.x, nodeA.y - nodeB.y);
  }

  // Calcola il percorso ottimale da startId a goalId usando A*
  findPath(startId, goalId) {
    if (!this.nodes[startId] || !this.nodes[goalId]) {
      return null;
    }

    if (startId === goalId) {
      return [this.nodes[startId]];
    }

    const openSet = new Set([startId]);
    const cameFrom = new Map();

    const gScore = new Map();
    for (const id in this.nodes) gScore.set(id, Infinity);
    gScore.set(startId, 0);

    const fScore = new Map();
    for (const id in this.nodes) fScore.set(id, Infinity);
    fScore.set(startId, this.heuristic(this.nodes[startId], this.nodes[goalId]));

    while (openSet.size > 0) {
      // Trova il nodo in openSet con il più basso fScore
      let currentId = null;
      let lowestF = Infinity;

      for (const id of openSet) {
        const score = fScore.get(id);
        if (score < lowestF) {
          lowestF = score;
          currentId = id;
        }
      }

      if (currentId === goalId) {
        // Ricostruisci il percorso
        const totalPath = [this.nodes[currentId]];
        let curr = currentId;
        while (cameFrom.has(curr)) {
          curr = cameFrom.get(curr);
          totalPath.unshift(this.nodes[curr]);
        }
        return totalPath;
      }

      openSet.delete(currentId);
      const currentNode = this.nodes[currentId];

      for (const neighborId of (currentNode.connections || [])) {
        const neighborNode = this.nodes[neighborId];
        if (!neighborNode) continue;

        const edgeCost = Math.hypot(neighborNode.x - currentNode.x, neighborNode.y - currentNode.y);
        const tentativeGScore = gScore.get(currentId) + edgeCost;

        if (tentativeGScore < gScore.get(neighborId)) {
          cameFrom.set(neighborId, currentId);
          gScore.set(neighborId, tentativeGScore);
          fScore.set(neighborId, tentativeGScore + this.heuristic(neighborNode, this.nodes[goalId]));
          openSet.add(neighborId);
        }
      }
    }

    // Nessun percorso trovato
    return null;
  }
}

// Esporta globalmente
window.GraphAStar = GraphAStar;
