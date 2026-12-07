// AI Village — Struttura della Rete Stradale e Waypoints

const DEFAULT_ROAD_NODES = {
  // Centro & Piazza
  "plaza_center": { id: "plaza_center", x: 1376, y: 880, label: "Piazza Centrale", connections: ["town_hall_door", "plaza_north", "plaza_south", "plaza_east", "plaza_west"] },
  "town_hall_door": { id: "town_hall_door", x: 1376, y: 768, label: "Ingresso Municipio", connections: ["plaza_center", "town_hall_inside"] },
  "town_hall_inside": { id: "town_hall_inside", x: 1376, y: 710, label: "Interno Municipio", connections: ["town_hall_door"] },
  "plaza_north": { id: "plaza_north", x: 1376, y: 640, label: "Sentiero Nord", connections: ["plaza_center", "north_cross"] },
  "north_cross": { id: "north_cross", x: 1376, y: 520, label: "Bivio Settentrionale", connections: ["plaza_north", "north_east_path", "north_west_path"] },
  "plaza_south": { id: "plaza_south", x: 1376, y: 1040, label: "Piazza Sud", connections: ["plaza_center", "south_bridge"] },
  "south_bridge": { id: "south_bridge", x: 1376, y: 1200, label: "Ponte del Fiume", connections: ["plaza_south"] },

  // Ala Ovest (Biblioteca, Archivio, Case)
  "plaza_west": { id: "plaza_west", x: 1150, y: 880, label: "Viale Ovest", connections: ["plaza_center", "west_cross"] },
  "west_cross": { id: "west_cross", x: 980, y: 880, label: "Incrocio Archivio", connections: ["plaza_west", "archive_path", "west_house_path"] },
  "archive_path": { id: "archive_path", x: 880, y: 760, label: "Sentiero Archivio", connections: ["west_cross", "archive_door"] },
  "archive_door": { id: "archive_door", x: 850, y: 650, label: "Ingresso Archivio", connections: ["archive_path"] },
  "north_west_path": { id: "north_west_path", x: 1050, y: 520, label: "Sentiero Collinare Ovest", connections: ["north_cross", "archive_door"] },
  "west_house_path": { id: "west_house_path", x: 950, y: 1000, label: "Viale Residenziale", connections: ["west_cross", "west_house_door"] },
  "west_house_door": { id: "west_house_door", x: 920, y: 1100, label: "Ingresso Dimora", connections: ["west_house_path"] },

  // Ala Est (Mercato, Torre di Guardia)
  "plaza_east": { id: "plaza_east", x: 1580, y: 880, label: "Viale Est", connections: ["plaza_center", "market_cross"] },
  "market_cross": { id: "market_cross", x: 1750, y: 880, label: "Incrocio Mercato", connections: ["plaza_east", "market_entrance", "east_north_road"] },
  "market_entrance": { id: "market_entrance", x: 1820, y: 920, label: "Ingresso Bazar", connections: ["market_cross", "market_center"] },
  "market_center": { id: "market_center", x: 1820, y: 980, label: "Piazza del Mercato", connections: ["market_entrance", "market_stalls"] },
  "market_stalls": { id: "market_stalls", x: 1980, y: 980, label: "Bancarelle Artigiani", connections: ["market_center"] },
  "east_north_road": { id: "east_north_road", x: 1750, y: 680, label: "Strada della Torre", connections: ["market_cross", "watchtower_path", "north_east_path"] },
  "north_east_path": { id: "north_east_path", x: 1580, y: 520, label: "Sentiero Bosco Est", connections: ["north_cross", "east_north_road"] },
  "watchtower_path": { id: "watchtower_path", x: 1900, y: 580, label: "Salita alla Torre", connections: ["east_north_road", "watchtower_door"] },
  "watchtower_door": { id: "watchtower_door", x: 1950, y: 480, label: "Postazione Torre", connections: ["watchtower_path"] }
};

class RoadNetworkManager {
  constructor() {
    this.storageKey = 'ai_village_road_network';
    this.nodes = this.loadNodes();
    this.pathfinder = new GraphAStar(this.nodes);
  }

  loadNodes() {
    try {
      const saved = localStorage.getItem(this.storageKey);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Impossibile caricare da localStorage, uso configurazione default', e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_ROAD_NODES));
  }

  saveNodes() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.nodes));
      this.pathfinder.setNodes(this.nodes);
      console.log('Rete stradale salvata con successo!');
    } catch (e) {
      console.error('Errore nel salvare la rete stradale:', e);
    }
  }

  resetToDefault() {
    this.nodes = JSON.parse(JSON.stringify(DEFAULT_ROAD_NODES));
    this.saveNodes();
    return this.nodes;
  }

  addNode(x, y, label = '') {
    const id = `node_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    this.nodes[id] = {
      id,
      x: Math.round(x),
      y: Math.round(y),
      label: label || `Punto (${Math.round(x)}, ${Math.round(y)})`,
      connections: []
    };
    this.saveNodes();
    return this.nodes[id];
  }

  removeNode(id) {
    if (!this.nodes[id]) return false;

    // Rimuovi collegamenti reciproci
    for (const otherId in this.nodes) {
      const idx = this.nodes[otherId].connections.indexOf(id);
      if (idx !== -1) {
        this.nodes[otherId].connections.splice(idx, 1);
      }
    }

    delete this.nodes[id];
    this.saveNodes();
    return true;
  }

  toggleConnection(idA, idB) {
    if (!this.nodes[idA] || !this.nodes[idB] || idA === idB) return;

    const connsA = this.nodes[idA].connections;
    const connsB = this.nodes[idB].connections;

    const idxA = connsA.indexOf(idB);
    const idxB = connsB.indexOf(idA);

    if (idxA !== -1) {
      // Disconnetti
      connsA.splice(idxA, 1);
      if (idxB !== -1) connsB.splice(idxB, 1);
    } else {
      // Connetti bidirezionale
      connsA.push(idB);
      if (idxB === -1) connsB.push(idA);
    }

    this.saveNodes();
  }

  updateNodePosition(id, x, y) {
    if (this.nodes[id]) {
      this.nodes[id].x = Math.round(x);
      this.nodes[id].y = Math.round(y);
      this.saveNodes();
    }
  }

  exportJSON() {
    return JSON.stringify(this.nodes, null, 2);
  }

  importJSON(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      this.nodes = parsed;
      this.saveNodes();
      return true;
    } catch (e) {
      console.error('JSON non valido:', e);
      return false;
    }
  }
}

window.RoadNetworkManager = RoadNetworkManager;
