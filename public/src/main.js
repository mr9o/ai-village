// AI Village — Main Game & Simulation Engine con TheGreatClock e i 6 Direttori Operativi

const VILLAGE_OBSTACLES = [
  { id: 'obs_townhall', x: 1260, y: 640, width: 230, height: 120, label: 'Municipio' },
  { id: 'obs_archive', x: 740, y: 550, width: 200, height: 110, label: 'Archivio / Ricerca' },
  { id: 'obs_watchtower', x: 1880, y: 390, width: 140, height: 110, label: 'Torre del Vento' },
  { id: 'obs_market', x: 1740, y: 840, width: 180, height: 100, label: 'Bazar / Zecca' },
  { id: 'obs_telegraph', x: 1060, y: 700, width: 160, height: 95, label: 'Posta Centrale' },
  { id: 'obs_chalet', x: 1560, y: 950, width: 170, height: 90, label: 'Chalet Trading' },
  { id: 'obs_cyber_villa', x: 820, y: 1020, width: 190, height: 100, label: 'Atelier AI News' }
];

const VILLAGE_ZONES = [
  { id: 'town_hall', name: 'Municipio (TheGreatClock)', x: 1376, y: 768, icon: '🕰️', desc: 'Chief of Staff HQ', nodeId: 'town_hall_door' },
  { id: 'house_inbox', name: 'Posta Centrale (Barnaby il Postino)', x: 1150, y: 780, icon: '✉️', desc: 'Direzione Inbox & Email', nodeId: 'plaza_west' },
  { id: 'house_money', name: 'La Zecca (Silas Sterling)', x: 1820, y: 920, icon: '💰', desc: 'Direzione Finanze & Bilancio', nodeId: 'market_entrance' },
  { id: 'house_research', name: 'Cenacolo (Eleanor Vance)', x: 850, y: 650, icon: '📜', desc: 'Direzione Ricerca Accademica', nodeId: 'archive_door' },
  { id: 'house_weather', name: 'Torre dei Venti (Caelum Breeze)', x: 1950, y: 480, icon: '🌤️', desc: 'Direzione Meteo & Clima', nodeId: 'watchtower_door' },
  { id: 'house_trading', name: 'Chalet Trading (Cassian Vance)', x: 1650, y: 1020, icon: '📈', desc: 'Direzione Trading & Mercati', nodeId: 'market_center' },
  { id: 'house_ainews', name: 'Atelier AI (Nova Turing)', x: 920, y: 1100, icon: '🤖', desc: 'Direzione Frontiera AI', nodeId: 'west_house_door' }
];

class VillageScene extends Phaser.Scene {
  constructor() {
    super({ key: 'VillageScene' });
    this.agents = new Map();
    this.selectedAgentId = 'the_great_clock';
    
    this.isDragging = false;
    this.dragStartPoint = { x: 0, y: 0 };
    this.showZones = true;
    this.showObstacles = false;
    this.isEditorMode = false;
    this.editorSubTool = 'move';
    this.isDraggingNode = false;
    
    this.editorSelectedNodeId = null;
    this.shiftKeyDown = false;
    this.editorGraphics = null;
    this.previewGraphics = null;
    this.obstaclesGraphics = null;
    this.editorNodeSprites = new Map();

    this.ws = null;
    this.isConnected = false;
    this.departmentsData = {};
  }

  preload() {
    this.load.image('village_map', 'assets/village_map.jpg');
    // Gli agenti arrivano dal server (unica fonte: server/teamHierarchy.json)
    this.load.json('world', '/api/world');
  }

  create() {
    const worldWidth = 2752;
    const worldHeight = 1536;

    this.roadManager = new window.RoadNetworkManager();

    this.mapSprite = this.add.image(0, 0, 'village_map').setOrigin(0, 0);
    this.physics.world.setBounds(0, 0, worldWidth, worldHeight);

    this.obstaclesGraphics = this.add.graphics().setDepth(12);
    this.drawObstacles();

    this.agentsData = Object.values(this.cache.json.get('world')?.agents ?? {});
    this.agentsData.forEach(agent => {
      this.generatePixelCharacterTexture(agent);
    });

    this.editorGraphics = this.add.graphics().setDepth(15);
    this.previewGraphics = this.add.graphics().setDepth(16);

    this.zonesContainer = this.add.container().setDepth(22);
    this.createZoneMarkers();

    this.agentsData.forEach(agentData => {
      this.spawnAgent(agentData);
    });

    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldWidth, worldHeight);
    const initialZoom = Math.max(this.scale.width / worldWidth, this.scale.height / worldHeight, 0.7);
    cam.setZoom(initialZoom);
    cam.centerOn(1376, 840);

    this.setupCameraAndMapEvents();
    this.populatePOIList();
    this.setupEditorUI();
    this.updateEditorView();
    this.initWebSocket();

    // Eventi pillole top bar
    document.getElementById('inbox-top-pill')?.addEventListener('click', () => {
      this.flyToLocation(1150, 780, 1.2);
      this.selectAgent('dir_inbox');
      const barnaby = this.agents.get('dir_inbox');
      if (barnaby) this.openAgentModal(barnaby.data);
    });

    document.getElementById('finance-top-pill')?.addEventListener('click', () => {
      this.flyToLocation(1820, 920, 1.2);
      this.selectAgent('dir_money');
      const silas = this.agents.get('dir_money');
      if (silas) this.openAgentModal(silas.data);
    });

    document.getElementById('weather-top-pill')?.addEventListener('click', () => {
      this.flyToLocation(1950, 480, 1.2);
      this.selectAgent('dir_weather');
      const caelum = this.agents.get('dir_weather');
      if (caelum) this.openAgentModal(caelum.data);
    });
  }

  drawObstacles() {
    this.obstaclesGraphics.clear();
    if (!this.showObstacles) return;

    this.obstaclesGraphics.lineStyle(2, 0xef4444, 0.9);
    this.obstaclesGraphics.fillStyle(0xef4444, 0.25);

    VILLAGE_OBSTACLES.forEach(obs => {
      this.obstaclesGraphics.fillRect(obs.x, obs.y, obs.width, obs.height);
      this.obstaclesGraphics.strokeRect(obs.x, obs.y, obs.width, obs.height);
    });
  }

  generatePixelCharacterTexture(agent) {
    const frameW = 20;
    const frameH = 28;
    const canvas = document.createElement('canvas');
    canvas.width = frameW * 3;
    canvas.height = frameH * 4;
    const ctx = canvas.getContext('2d');

    const { body, hair, skin, legs } = agent.colors;

    for (let d = 0; d < 4; d++) {
      for (let f = 0; f < 3; f++) {
        const ox = f * frameW;
        const oy = d * frameH;
        const legOffset = (f === 1) ? 0 : (f === 0 ? -1 : 1);

        ctx.fillStyle = body;
        ctx.fillRect(ox + 5, oy + 11, 10, 9);

        ctx.fillStyle = legs;
        ctx.fillRect(ox + 6, oy + 20, 3, 5 + (d % 2 === 0 ? legOffset : 0));
        ctx.fillRect(ox + 11, oy + 20, 3, 5 - (d % 2 === 0 ? legOffset : 0));

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(ox + 5, oy + 25, 4, 3);
        ctx.fillRect(ox + 11, oy + 25, 4, 3);

        ctx.fillStyle = skin;
        ctx.fillRect(ox + 5, oy + 4, 10, 8);

        ctx.fillStyle = hair;
        ctx.fillRect(ox + 4, oy + 2, 12, 4);

        if (d === 3) {
          ctx.fillRect(ox + 5, oy + 5, 10, 5);
        } else if (d === 0) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ox + 7, oy + 7, 2, 2);
          ctx.fillRect(ox + 11, oy + 7, 2, 2);
        } else if (d === 1) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ox + 6, oy + 7, 2, 2);
        } else if (d === 2) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ox + 12, oy + 7, 2, 2);
        }
      }
    }

    this.textures.addSpriteSheet(agent.id, canvas, { frameWidth: frameW, frameHeight: frameH });

    const animConfig = [
      { key: `${agent.id}-walk-down`, frames: [0, 1, 2], rate: 7 },
      { key: `${agent.id}-walk-left`, frames: [3, 4, 5], rate: 7 },
      { key: `${agent.id}-walk-right`, frames: [6, 7, 8], rate: 7 },
      { key: `${agent.id}-walk-up`, frames: [9, 10, 11], rate: 7 }
    ];

    animConfig.forEach(cfg => {
      if (!this.anims.exists(cfg.key)) {
        this.anims.create({
          key: cfg.key,
          frames: this.anims.generateFrameNumbers(agent.id, { frames: cfg.frames }),
          frameRate: cfg.rate,
          repeat: -1
        });
      }
    });
  }

  spawnAgent(data) {
    const initialDepth = 25 + (data.y / 100);
    const container = this.add.container(data.x, data.y).setDepth(initialDepth);

    const sprite = this.add.sprite(0, 0, data.id, 1).setScale(1.85);
    sprite.setOrigin(0.5, 0.82);

    const shadow = this.add.ellipse(0, 3, 24, 10, 0x000000, 0.35);

    const selectRing = this.add.ellipse(0, 3, 32, 14, 0x6366f1, 0.6)
      .setStrokeStyle(2, 0x818cf8, 0.95)
      .setVisible(this.selectedAgentId === data.id);

    const nameLabel = this.add.text(0, -34, `${data.avatar} ${data.name}`, {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ffffff',
      backgroundColor: '#0f172af2',
      padding: { x: 6, y: 2 }
    }).setOrigin(0.5);

    const bubbleContainer = this.add.container(0, -64);
    const bubbleBg = this.add.rectangle(0, 0, 185, 28, 0xffffff, 0.96)
      .setStrokeStyle(1.5, 0x64748b)
      .setOrigin(0.5);
    const bubbleText = this.add.text(0, 0, data.thought.substring(0, 24) + '...', {
      fontSize: '10px',
      color: '#0f172a',
      fontFamily: 'system-ui',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 170 }
    }).setOrigin(0.5);

    bubbleContainer.add([bubbleBg, bubbleText]);

    container.add([shadow, selectRing, sprite, nameLabel, bubbleContainer]);
    container.setSize(40, 52);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerdown', (pointer) => {
      pointer.event.stopPropagation();
      this.selectAgent(data.id);
      this.openAgentModal(data);
    });

    const agentObj = {
      data,
      container,
      sprite,
      selectRing,
      bubbleContainer,
      bubbleText,
      isMoving: false,
      currentPath: [],
      currentPathIndex: 0
    };

    this.agents.set(data.id, agentObj);
  }

  selectAgent(agentId) {
    this.selectedAgentId = agentId;
    this.agents.forEach((ag, id) => {
      ag.selectRing.setVisible(id === agentId);
    });

    const current = this.agents.get(agentId);
    if (current) {
      document.getElementById('bar-agent-name').innerText = current.data.name;
      document.getElementById('bar-agent-avatar').innerText = current.data.avatar;
      document.getElementById('bar-agent-status').innerText = `${current.data.role} — ${current.data.status}`;
    }
  }

  sendAgentToCoordinates(agentId, targetX, targetY, destinationLabel = '', notifyServer = true) {
    const agentObj = this.agents.get(agentId);
    if (!agentObj) return false;

    if (notifyServer) {
      this.broadcastMoveCommand(agentId, targetX, targetY, destinationLabel);
    }

    const currentX = agentObj.container.x;
    const currentY = agentObj.container.y;

    const startNode = this.roadManager.pathfinder.findNearestNode(currentX, currentY);
    const goalNode = this.roadManager.pathfinder.findNearestNode(targetX, targetY);

    if (!startNode || !goalNode) return false;

    const nodePath = this.roadManager.pathfinder.findPath(startNode.id, goalNode.id);
    const fullWaypoints = [];

    if (Phaser.Math.Distance.Between(currentX, currentY, startNode.x, startNode.y) > 20) {
      fullWaypoints.push({ x: startNode.x, y: startNode.y, label: startNode.label });
    }

    if (nodePath && nodePath.length > 0) {
      nodePath.forEach(node => {
        fullWaypoints.push({ x: node.x, y: node.y, label: node.label });
      });
    }

    if (Phaser.Math.Distance.Between(goalNode.x, goalNode.y, targetX, targetY) > 20) {
      fullWaypoints.push({ x: targetX, y: targetY, label: destinationLabel || 'Destinazione' });
    }

    if (fullWaypoints.length === 0) {
      fullWaypoints.push({ x: targetX, y: targetY, label: destinationLabel || 'Destinazione' });
    }

    this.followWaypoints(agentObj, fullWaypoints, destinationLabel || goalNode.label);
    return true;
  }

  followWaypoints(agentObj, waypoints, finalLabel) {
    if (!waypoints || waypoints.length === 0) return;

    agentObj.isMoving = true;
    agentObj.currentPath = waypoints;
    agentObj.currentPathIndex = 0;

    const stepToNext = () => {
      if (agentObj.currentPathIndex >= agentObj.currentPath.length) {
        agentObj.isMoving = false;
        agentObj.sprite.stop();
        agentObj.sprite.setFrame(1);
        agentObj.bubbleText.setText(`Presso ${finalLabel.substring(0, 20)}`);
        agentObj.data.thought = `Attività in corso presso ${finalLabel}.`;
        agentObj.data.location = finalLabel;
        if (this.selectedAgentId === agentObj.data.id) {
          document.getElementById('bar-agent-status').innerText = `Presso ${finalLabel}`;
        }
        return;
      }

      const target = agentObj.currentPath[agentObj.currentPathIndex];
      const startX = agentObj.container.x;
      const startY = agentObj.container.y;
      const dist = Phaser.Math.Distance.Between(startX, startY, target.x, target.y);
      const duration = Math.max((dist / agentObj.data.speed) * 1000, 200);

      const dx = target.x - startX;
      const dy = target.y - startY;
      let animKey = `${agentObj.data.id}-walk-down`;

      if (Math.abs(dx) > Math.abs(dy)) {
        animKey = dx > 0 ? `${agentObj.data.id}-walk-right` : `${agentObj.data.id}-walk-left`;
      } else {
        animKey = dy > 0 ? `${agentObj.data.id}-walk-down` : `${agentObj.data.id}-walk-up`;
      }

      agentObj.sprite.play(animKey, true);
      agentObj.bubbleText.setText(`🚶 Verso: ${finalLabel.substring(0, 16)}...`);

      this.tweens.add({
        targets: agentObj.container,
        x: target.x,
        y: target.y,
        duration: duration,
        ease: 'Linear',
        onUpdate: () => {
          agentObj.container.setDepth(25 + (agentObj.container.y / 100));
        },
        onComplete: () => {
          agentObj.currentPathIndex++;
          stepToNext();
        }
      });
    };

    stepToNext();
  }

  createZoneMarkers() {
    this.zonesContainer.removeAll(true);
    VILLAGE_ZONES.forEach(zone => {
      const markerGroup = this.add.container(zone.x, zone.y);

      const circleBg = this.add.circle(0, 0, 32, 0x4f46e5, 0.28);
      const circleRing = this.add.circle(0, 0, 34, 0x818cf8, 0.7).setStrokeStyle(2, 0xa5b4fc, 0.9);

      const iconText = this.add.text(0, -6, zone.icon, { fontSize: '24px' }).setOrigin(0.5);
      const labelText = this.add.text(0, 28, zone.name.split('(')[0].trim(), {
        fontSize: '11px',
        fontFamily: 'system-ui',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#0f172af0',
        padding: { x: 6, y: 3 }
      }).setOrigin(0.5);

      this.tweens.add({
        targets: circleRing,
        scaleX: 1.25,
        scaleY: 1.25,
        alpha: 0.1,
        duration: 1800,
        repeat: -1
      });

      markerGroup.add([circleBg, circleRing, iconText, labelText]);
      markerGroup.setSize(70, 70);
      markerGroup.setInteractive({ useHandCursor: true });

      markerGroup.on('pointerdown', (pointer) => {
        if (this.isEditorMode) return;
        pointer.event.stopPropagation();
        this.sendAgentToCoordinates(this.selectedAgentId, zone.x, zone.y, zone.name, true);
      });

      this.zonesContainer.add(markerGroup);
    });
    this.zonesContainer.setVisible(this.showZones);
  }

  initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    const badge = document.getElementById('connection-status-badge');

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        if (badge) {
          badge.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
          badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1"></span> 7 CONNETTORI ATTIVI';
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleServerMessage(msg);
        } catch (e) {
          console.error(e);
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        if (badge) {
          badge.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30';
          badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400 mr-1"></span> RICONNESSIONE...';
        }
        setTimeout(() => this.initWebSocket(), 3000);
      };
    } catch (e) {
      console.warn(e);
    }
  }

  handleServerMessage(msg) {
    if (msg.type === 'WORLD_STATE') {
      const clockEl = document.getElementById('village-clock');
      if (clockEl) clockEl.innerText = msg.time;

      if (msg.departments) {
        this.departmentsData = msg.departments;
        this.updateTopHUDMetrics(msg.departments);

        // Se un modale è aperto, aggiorna in tempo reale i suoi dati
        const panel = document.getElementById('modal-department-panel');
        // Non ridisegnare mentre l'utente sta scrivendo in un campo del pannello
        const typing = panel && panel.contains(document.activeElement) && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);
        if (panel && !typing && !document.getElementById('agent-modal').classList.contains('pointer-events-none')) {
          this.renderDepartmentDashboard(this.selectedAgentId, panel);
        }
      }
    } else if (msg.type === 'AGENT_MOVED') {
      this.sendAgentToCoordinates(msg.agentId, msg.x, msg.y, msg.label, false);
    } else if (msg.type === 'WEATHER_CITY_SET' && !msg.ok) {
      const status = document.getElementById('weather-city-status');
      if (status) { status.textContent = msg.error; status.classList.remove('hidden'); }
    } else if (msg.type === 'AGENT_CHAT_REPLY') {
      const thoughtEl = document.getElementById('modal-agent-thought');
      if (thoughtEl) thoughtEl.innerText = `"${msg.reply}"`;

      const agent = this.agents.get(msg.agentId);
      if (agent) {
        agent.bubbleText.setText(msg.reply.substring(0, 30) + '...');
        agent.data.thought = msg.reply;
      }
    }
  }

  updateTopHUDMetrics(deps) {
    if (deps.dir_inbox) {
      const el = document.getElementById('inbox-top-count');
      if (el) {
        el.innerHTML = deps.dir_inbox.urgentCount > 0 
          ? `<span class="text-rose-400 font-bold">🔴 ${deps.dir_inbox.urgentCount} Urgente</span>`
          : `${deps.dir_inbox.unreadCount} nuove`;
      }
    }
    if (deps.dir_money) {
      const el = document.getElementById('finance-top-count');
      if (el) el.innerText = `Uscite mese: €${Math.round(deps.dir_money.usciteMese)}${deps.dir_money.scadenze.length ? ` · ⏰${deps.dir_money.scadenze.length}` : ''}`;
    }
    if (deps.dir_weather && deps.dir_weather.current) {
      const iconEl = document.getElementById('weather-top-icon');
      const tempEl = document.getElementById('weather-top-temp');
      if (iconEl) iconEl.innerText = deps.dir_weather.current.icon;
      if (tempEl) tempEl.innerText = `${deps.dir_weather.current.temp}°C`;
    }
  }

  // Renderizza il pannello specifico per CIASCUN Direttore
  renderDepartmentDashboard(agentId, container) {
    const deps = this.departmentsData;
    container.innerHTML = '';

    // 1. THEGREATCLOCK: Central Agenda & Chief Goals
    if (agentId === 'the_great_clock' && deps.the_great_clock) {
      const data = deps.the_great_clock;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
            <i data-lucide="calendar-check" class="w-4 h-4"></i> Agenda Giornaliera & Deleghe (Chief of Staff)
          </div>
          <span class="text-[11px] font-mono text-emerald-400 font-bold">${data.completedGoals}/${data.totalGoals} Obiettivi (${data.progressPercent}%)</span>
        </div>
        <div class="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
          <div class="bg-gradient-to-r from-amber-500 to-emerald-400 h-1.5 rounded-full" style="width: ${data.progressPercent}%"></div>
        </div>
        <p class="text-xs text-slate-300 italic">${data.chiefMessage}</p>
        <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
          ${data.goals.map(g => `
            <div class="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border ${g.done ? 'border-slate-800 opacity-60' : 'border-amber-500/30'} text-xs">
              <label class="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" class="goal-checkbox rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0" data-id="${esc(g.id)}" ${g.done ? 'checked' : ''}>
                <span class="${g.done ? 'line-through text-slate-400' : 'text-slate-100 font-medium'}">${esc(g.text)}</span>
              </label>
              <span class="text-[9px] px-2 py-0.5 rounded bg-slate-800 text-amber-300">${g.from.split('(')[0]}</span>
            </div>
          `).join('')}
        </div>
      `;
      container.querySelectorAll('.goal-checkbox').forEach(cb => {
        cb.addEventListener('change', (e) => {
          this.ws?.send(JSON.stringify({ type: 'TOGGLE_GOAL', goalId: e.target.getAttribute('data-id') }));
        });
      });
    }

    // 2. BARNABY IL POSTINO: posta in sola lettura, smistata e riassunta da Claude; bozze in .md, mai inviate
    else if (agentId === 'dir_inbox' && deps.dir_inbox) {
      const data = deps.dir_inbox;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const when = (iso) => new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const prioStyle = { urgente: 'bg-rose-500/30 text-rose-300', da_fare: 'bg-amber-500/20 text-amber-300', informativa: 'bg-blue-500/20 text-blue-300', newsletter: 'bg-slate-700 text-slate-400' };
      const agentName = { silas: 'Silas', clock: 'TheGreatClock', eleanor: 'Eleanor', nova: 'Nova', cassian: 'Cassian', caelum: 'Caelum' };
      const ck = data.check || { status: 'idle' };
      const view = this.inboxView || 'da_fare';
      const mailCard = (m) => {
        const a = m.analysis;
        return `
          <div class="p-2 rounded-lg border ${a?.priorita === 'urgente' ? 'border-rose-500/50 bg-rose-500/10' : 'border-slate-800 bg-slate-950/60'} text-[11px] space-y-0.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${a ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${prioStyle[a.priorita] || ''}">${esc(a.priorita.replace('_', ' '))}</span>` : ''}
              <strong class="text-white">${esc(m.subject)}</strong>
            </div>
            <p class="text-[10px] text-slate-500">${esc(m.from.name || m.from.address)} &lt;${esc(m.from.address)}&gt; · ${esc(m.casella)} · ${when(m.date)}</p>
            ${a ? `<p class="text-slate-300">${esc(a.riassunto)}</p>` : '<p class="text-slate-500 italic">Non ancora letta da Claude.</p>'}
            ${a?.scadenza ? `<p class="text-rose-300">⏰ ${esc(a.scadenza)}</p>` : ''}
            ${a?.delega ? `<p class="text-indigo-300">🤝 Per ${esc(agentName[a.delega.a] || a.delega.a)}: ${esc(a.delega.compito)}</p>` : ''}
            ${a?.bozza ? `<a href="/api/inbox/draft?file=${encodeURIComponent(a.bozza)}" target="_blank" class="inline-block mt-0.5 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-white">✍️ Bozza di risposta</a>` : ''}
          </div>`;
      };
      const group = (title, emails) => `
        <div class="space-y-1">
          <div class="text-[10px] font-bold text-indigo-300">${esc(title)} <span class="text-slate-500">(${emails.length})</span></div>
          ${emails.map(mailCard).join('')}
        </div>`;
      const views = {
        da_fare: ['Da fare', data.daFare.length ? data.daFare.map(mailCard).join('') : '<p class="text-[11px] text-slate-500 italic">Niente da fare.</p>'],
        conversazioni: ['Conversazioni', data.conversazioni.length ? data.conversazioni.map(t => group(t.oggetto, t.email)).join('') : '<p class="text-[11px] text-slate-500 italic">Nessuna conversazione con più email.</p>'],
        mittenti: ['Per mittente', data.mittenti.map(s => group(s.name ? `${s.name} <${s.address}>` : s.address, s.email)).join('')],
        tutte: ['Tutte', data.emails.map(mailCard).join('')]
      };
      const note = [
        ck.status === 'loading' ? 'Barnaby sta leggendo la posta…' : '',
        ck.error ? `⚠️ ${ck.error}.` : '',
        ck.nextAt ? `Prossimo controllo: ${when(ck.nextAt)}.` : ''
      ].filter(Boolean).join(' ');
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-indigo-300 uppercase tracking-wider">
            <i data-lucide="mail" class="w-4 h-4"></i> Posta Centrale (Barnaby il Postino)
          </div>
          <span class="text-[10px] text-slate-400 font-mono">${esc(data.caselle.join(' + ') || 'nessuna casella')} · sola lettura</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <div class="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">📰 Rassegna della posta</div>
          <button type="button" onclick="checkMail()" ${ck.status === 'loading' ? 'disabled' : ''} class="px-2 py-0.5 rounded-lg bg-indigo-800 hover:bg-indigo-700 disabled:opacity-50 text-[10px] font-bold text-white">Controlla ora</button>
        </div>
        ${data.rassegna ? `<p class="text-[11px] text-indigo-100/90 italic">${esc(data.rassegna.testo)} <span class="not-italic text-slate-500">(${when(data.rassegna.date)}, ${data.rassegna.email} email nuove)</span></p>` : '<p class="text-[11px] text-slate-500 italic">Nessuna rassegna ancora.</p>'}
        ${note ? `<p class="text-[10px] text-slate-500">${esc(note)}</p>` : ''}
        <div class="flex gap-1 flex-wrap">
          ${Object.entries(views).map(([k, [label]]) => `<button type="button" onclick="setInboxView('${k}')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${k === view ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">${label}</button>`).join('')}
        </div>
        <div class="space-y-1.5 max-h-80 overflow-y-auto custom-scrollbar">${views[view][1]}</div>
      `;
    }

    // 3. SILAS STERLING: finanza personale (movimenti letti da Claude da estratto conto, foto o testo dettato)
    else if (agentId === 'dir_money' && deps.dir_money) {
      const data = deps.dir_money;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const eur = (n) => `€${Number(n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const nomeMese = (m) => new Date(`${m}-01T12:00:00`).toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
      const giorno = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
      const BAR = '#059669'; // verde validato sullo sfondo scuro (contrasto >= 3:1)
      const job = data.job || { status: 'idle' };
      const sel = data.mesi.find(m => m.mese === this.financeMonth) || data.mesi[data.mesi.length - 1];
      const maxCat = Math.max(1, ...sel.perCategoria.map(c => c.totale));
      const maxMese = Math.max(1, ...data.mesi.map(m => m.uscite));
      const titolo = (t) => `<div class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">${t}</div>`;
      const vuoto = (t) => `<p class="text-[11px] text-slate-500 italic">${t}</p>`;
      const stato = (p) => p >= 100 ? ['#e5484d', '⛔ superato'] : p >= 80 ? ['#d97706', '⚠️ quasi al limite'] : ['#16a34a', '✓ in linea'];

      // Infografica 1: dove vanno i soldi nel mese scelto (barre orizzontali, una serie)
      const perCategoria = sel.perCategoria.length ? sel.perCategoria.map(c => `
        <div class="grid grid-cols-[7.5rem_1fr_auto] items-center gap-2 text-[11px]" title="${esc(c.categoria)}: ${eur(c.totale)} (${Math.round(c.totale / sel.uscite * 100)}% delle uscite)">
          <span class="text-slate-300 truncate">${esc(c.categoria)}</span>
          <div class="h-3 rounded-r" style="width:${Math.max(2, c.totale / maxCat * 100)}%;background:${BAR}"></div>
          <span class="text-slate-200 font-mono">${eur(c.totale)} <span class="text-slate-500">${Math.round(c.totale / sel.uscite * 100)}%</span></span>
        </div>`).join('') : vuoto('Nessuna spesa in questo mese.');

      // Infografica 2: uscite degli ultimi mesi (colonne, una serie; clic = scegli il mese)
      const perMese = `
        <div class="flex items-end gap-1.5 h-24 pt-2 border-b border-slate-700">
          ${data.mesi.map(m => `
            <button type="button" onclick="setFinanceMonth('${m.mese}')" title="${nomeMese(m.mese)}: uscite ${eur(m.uscite)}, entrate ${eur(m.entrate)}"
              class="flex-1 h-full flex items-end justify-center rounded-t hover:bg-slate-800/60">
              <div class="w-full max-w-[2.5rem] rounded-t ${m.mese === sel.mese ? '' : 'opacity-50'}" style="height:${Math.max(2, m.uscite / maxMese * 100)}%;background:${BAR}"></div>
            </button>`).join('')}
        </div>
        <div class="flex gap-1.5">
          ${data.mesi.map(m => `<span class="flex-1 text-center text-[9px] ${m.mese === sel.mese ? 'text-white font-bold' : 'text-slate-500'}">${nomeMese(m.mese)}<br>${eur(Math.round(m.uscite))}</span>`).join('')}
        </div>`;

      const budget = data.budget.length ? data.budget.map(b => {
        const [col, txt] = stato(b.perc);
        return `
          <div class="text-[11px] space-y-0.5">
            <div class="flex justify-between gap-2"><span class="text-slate-200">${esc(b.categoria)}</span>
              <span class="text-slate-300 font-mono">${eur(b.speso)} / ${eur(b.limite)} · ${b.perc}% <span class="text-slate-400">${txt}</span></span></div>
            <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full" style="width:${Math.min(100, b.perc)}%;background:${col}"></div></div>
          </div>`;
      }).join('') : vuoto('Nessun limite impostato.');

      const abbonamenti = data.abbonamenti.length ? data.abbonamenti.map(a => `
        <div class="flex justify-between gap-2 p-1.5 rounded-lg text-[11px] ${a.giorni !== null && a.giorni >= 0 && a.giorni <= 7 ? 'bg-amber-500/10 border border-amber-500/40' : 'bg-slate-950/60 border border-slate-800'}">
          <span class="text-slate-200">${esc(a.esercente)} <span class="text-slate-500">· ${esc(a.periodo)}</span></span>
          <span class="text-slate-300 font-mono whitespace-nowrap">${eur(a.importo)} · ${a.prossimo
            ? (a.giorni < 0 ? `atteso il ${giorno(a.prossimo)}` : a.giorni === 0 ? 'oggi' : `tra ${a.giorni} g (${giorno(a.prossimo)})`)
            : `ultimo ${giorno(a.ultimo)}`}</span>
        </div>`).join('') : vuoto('Nessun pagamento ricorrente riconosciuto ancora (servono almeno due mesi di movimenti).');

      const servizi12Mesi = data.servizi.reduce((s, x) => s + x.speso12Mesi, 0);
      const disdetti = data.servizi.filter(s => s.forseDisdetto).length;
      const servizi = data.servizi.length ? data.servizi.map(s => `
        <div class="flex justify-between gap-2 p-1.5 rounded-lg text-[11px] bg-slate-950/60 border border-slate-800 ${s.forseDisdetto ? 'opacity-60' : ''}" title="${s.addebiti} addebiti, ${eur(s.speso12Mesi)} negli ultimi 12 mesi${s.forseDisdetto && s.periodo === 'da verificare' ? '. Se si paga una volta l\'anno è normale' : ''}">
          <span class="text-slate-200 min-w-0 truncate">${esc(s.esercente)} <span class="text-slate-500">· ${s.forseDisdetto ? `⚠️ forse disdetto, nessun addebito da ${s.mesiFermo} ${s.mesiFermo === 1 ? 'mese' : 'mesi'}` : esc(s.periodo)}</span></span>
          <span class="text-slate-300 font-mono whitespace-nowrap">${eur(s.importo)} · ultimo ${giorno(s.ultimo)}</span>
        </div>`).join('') : vuoto('Nessun servizio in abbonamento trovato nei movimenti.');

      const obiettivi = data.obiettivi.length ? data.obiettivi.map(o => `
        <div class="text-[11px] space-y-0.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-slate-200">${esc(o.nome)}</span>
            <span class="flex items-center gap-1 text-slate-300 font-mono">
              <input type="number" min="0" step="10" value="${o.risparmiato}" onchange="setFinanceGoal('${o.id}', this.value)" title="Quanto hai messo da parte"
                class="w-20 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-right text-white"> / ${eur(o.target)} · ${o.perc}%
              <button type="button" onclick="delFinanceGoal('${o.id}')" class="px-1 text-slate-500 hover:text-rose-400" title="Elimina obiettivo">✕</button>
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full" style="width:${o.perc}%;background:${BAR}"></div></div>
        </div>`).join('') : vuoto('Nessun obiettivo ancora.');

      const movimenti = data.movimenti.length ? data.movimenti.map(m => `
        <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
          <div class="min-w-0">
            <span class="text-white">${esc(m.esercente)}</span>
            <span class="text-[10px] text-slate-500 block truncate">${giorno(m.data)} · ${esc(m.categoria)} · ${esc(m.descrizione)}</span>
          </div>
          <span class="flex items-center gap-1 font-mono ${m.importo > 0 ? 'text-emerald-300' : 'text-slate-200'}">${m.importo > 0 ? '+' : '−'}${eur(Math.abs(m.importo))}
            <button type="button" onclick="delFinanceMov('${m.id}')" class="px-1 text-slate-500 hover:text-rose-400" title="Elimina movimento">✕</button></span>
        </div>`).join('') : vuoto('Nessun movimento: carica l\'estratto conto o scrivi una spesa.');

      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-wider">
            <i data-lucide="wallet" class="w-4 h-4"></i> Finanze — Silas Sterling
          </div>
          <span class="text-[10px] text-slate-400 font-mono">${nomeMese(data.meseCorrente)}: −${eur(data.usciteMese)} · +${eur(data.entrateMese)}</span>
        </div>
        <div class="space-y-1.5">
          ${titolo('➕ Aggiungi movimenti')}
          <div class="flex gap-2 flex-wrap">
            <button type="button" onclick="uploadFinance()" ${job.status === 'loading' ? 'disabled' : ''} class="px-2 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-[11px] font-bold text-white">📎 Estratto conto o foto</button>
            <form class="flex gap-1.5 flex-1 min-w-[12rem]" onsubmit="event.preventDefault(); sendFinanceText();">
              <input id="finance-text" type="text" placeholder="Scrivi o detta: ieri benzina 50 euro" class="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white placeholder-slate-500">
              <button type="submit" ${job.status === 'loading' ? 'disabled' : ''} class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[11px] font-bold text-white">Aggiungi</button>
            </form>
          </div>
          ${job.messaggio ? `<p class="text-[10px] ${job.status === 'error' ? 'text-rose-300' : 'text-slate-400'}">${job.status === 'loading' ? '⏳ ' : job.status === 'error' ? '⚠️ ' : '✓ '}${esc(job.messaggio)}</p>` : ''}
        </div>
        <a href="/finanze" target="_blank" rel="noopener" class="block p-2 rounded-lg bg-emerald-900/30 border border-emerald-700/50 hover:bg-emerald-900/50 text-[11px] text-emerald-200 font-bold">📈 Dashboard della settimana <span class="font-normal text-slate-400">· infografica aggiornata ogni lunedì</span></a>
        ${data.scadenze.length ? `<p class="text-[11px] text-amber-200 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">⏰ In scadenza: ${data.scadenze.map(a => `${esc(a.esercente)} ${eur(a.importo)} ${a.giorni === 0 ? 'oggi' : `tra ${a.giorni} g`}`).join(' · ')}</p>` : ''}
        <div class="space-y-1.5">
          ${titolo(`📊 Dove vanno i soldi — ${nomeMese(sel.mese)} (${eur(sel.uscite)})`)}
          ${perCategoria}
          ${perMese}
        </div>
        <div class="space-y-1.5">
          ${titolo(`🎯 Budget di ${nomeMese(data.meseCorrente)}`)}
          ${budget}
          <form class="flex gap-1.5" onsubmit="event.preventDefault(); setFinanceBudget();">
            <select id="finance-budget-cat" class="flex-1 min-w-0 px-1 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white">
              ${data.categorie.map(c => `<option>${esc(c)}</option>`).join('')}
            </select>
            <input id="finance-budget-val" type="number" min="0" step="10" placeholder="€/mese (0 = togli)" class="w-28 min-w-0 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white placeholder-slate-500">
            <button type="submit" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-white">Imposta</button>
          </form>
        </div>
        <div class="space-y-1.5">
          ${titolo(`📺 Servizi a cui sei abbonato (${data.servizi.length - disdetti} attivi${disdetti ? ` + ${disdetti} forse disdetti` : ''} · ${eur(servizi12Mesi)} in 12 mesi)`)}
          <div class="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">${servizi}</div>
        </div>
        <div class="space-y-1.5">
          ${titolo('🔁 Pagamenti ricorrenti e scadenze')}
          <div class="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">${abbonamenti}</div>
        </div>
        <div class="space-y-1.5">
          ${titolo('🏦 Obiettivi di risparmio')}
          ${obiettivi}
          <form class="flex gap-1.5" onsubmit="event.preventDefault(); addFinanceGoal();">
            <input id="finance-goal-name" type="text" placeholder="Es. Fondo emergenza" class="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white placeholder-slate-500">
            <input id="finance-goal-target" type="number" min="0" step="100" placeholder="Obiettivo €" class="w-24 min-w-0 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white placeholder-slate-500">
            <button type="submit" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-white">Aggiungi</button>
          </form>
        </div>
        <div class="space-y-1.5">
          ${titolo(`🧾 Movimenti (${data.totaleMovimenti})`)}
          <div class="space-y-1 max-h-60 overflow-y-auto custom-scrollbar">${movimenti}</div>
        </div>
      `;
    }

    // 4. ELEANOR VANCE: Academic Research
    else if (agentId === 'dir_research' && deps.dir_research) {
      const data = deps.dir_research;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const when = (iso) => new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const rl = data.readingList || { status: 'idle', items: [] };
      const rv = data.review || { status: 'idle' };
      const listBody = rl.items?.length ? `
        ${rl.sintesi ? `<p class="text-[11px] text-amber-200/90 italic">${esc(rl.sintesi)}</p>` : ''}
        <div class="space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
          ${Object.entries(data.categories || {}).map(([cat, label]) => `
            <div class="text-[10px] font-bold text-amber-300 uppercase tracking-wider pt-1">${esc(label)}</div>
            ${rl.items.filter(p => p.categoria === cat).map(p => `
              <div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
                ${/^https:\/\//.test(p.url || '') ? `<a href="${esc(p.url)}" target="_blank" rel="noopener" class="font-semibold text-white hover:underline">${esc(p.titolo)}</a>` : `<span class="font-semibold text-white">${esc(p.titolo)}</span>`}
                <p class="text-[10px] text-slate-500">${esc(p.autori)} · ${esc(p.fonte)} · ${esc(p.data)}</p>
                <p class="text-slate-300 mt-0.5">${esc(p.sintesi)}</p>
              </div>`).join('')}`).join('')}
        </div>`
        : `<p class="text-[11px] text-slate-500 italic">Nessuna lista di lettura ancora: premi "Aggiorna ora".</p>`;
      const listNote = [
        rl.status === 'loading' ? 'Eleanor sta leggendo arXiv e le riviste…' : '',
        rl.status === 'error' ? `Lista non riuscita: ${rl.error}.` : '',
        rl.updatedAt ? `Aggiornata il ${when(rl.updatedAt)}.` : '',
        rl.nextAt ? `Prossima: ${when(rl.nextAt)}.` : ''
      ].filter(Boolean).join(' ');
      const reviewNote = [
        rv.status === 'loading' ? `Eleanor sta scrivendo la revisione (${rv.writer})…` : '',
        rv.status === 'error' ? `Revisione non riuscita: ${rv.error}.` : '',
        rv.updatedAt ? `Ultima: ${when(rv.updatedAt)}.` : 'Nessuna revisione ancora.',
        rv.nextAt ? `Prossima: ${when(rv.nextAt)}, scritta con ${rv.writer}.` : ''
      ].filter(Boolean).join(' ');
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
            <i data-lucide="book-open" class="w-4 h-4"></i> Cenacolo della Ricerca (Eleanor Vance)
          </div>
          <span class="text-[10px] text-slate-400 font-mono">arXiv + riviste Q1</span>
        </div>
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">📚 Lista di lettura del giorno</div>
            <button type="button" onclick="refreshResearch()" ${rl.status === 'loading' ? 'disabled' : ''} class="px-2 py-0.5 rounded-lg bg-amber-800 hover:bg-amber-700 disabled:opacity-50 text-[10px] font-bold text-white">Aggiorna ora</button>
          </div>
          ${listBody}
          ${listNote ? `<p class="text-[10px] text-slate-500">${esc(listNote)}</p>` : ''}
        </div>
        <div class="space-y-1.5 pt-1">
          <div class="flex items-center justify-between">
            <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">📝 Revisione settimanale</div>
            <div class="flex gap-1.5">
              ${rv.file ? `<a href="/api/research/review" target="_blank" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-white">Apri</a>` : ''}
              <button type="button" onclick="writeResearchReview()" ${rv.status === 'loading' ? 'disabled' : ''} class="px-2 py-0.5 rounded-lg bg-amber-800 hover:bg-amber-700 disabled:opacity-50 text-[10px] font-bold text-white">Scrivi ora</button>
            </div>
          </div>
          <p class="text-[10px] text-slate-500">${esc(reviewNote)}</p>
        </div>
      `;
    }

    // 5. CAELUM BREEZE: Weather & Bio-rhythms
    else if (agentId === 'dir_weather' && deps.dir_weather) {
      const data = deps.dir_weather;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const digest = data.sitesDigest || { status: 'idle', items: [] };
      const yesterday = data.yesterdayDigest;
      const yesterdayBody = yesterday?.items?.length
        ? yesterday.items.map(it => `
          <div class="flex justify-between gap-2 text-[11px] text-slate-400">
            <span><strong class="text-slate-300">${esc(it.site)}:</strong> ${esc(it.previsione)}</span>
            <span class="whitespace-nowrap">${it.min ?? '–'}° / ${it.max ?? '–'}°</span>
          </div>`).join('')
        : '<p class="text-[11px] text-slate-500 italic">Nessuna previsione salvata per ieri.</p>';
      const digestBody =
        digest.status === 'loading' ? '<p class="text-[11px] text-slate-400 italic">Caelum sta consultando i siti meteo…</p>' :
        digest.status === 'error' ? `<p class="text-[11px] text-rose-300">Rassegna non disponibile: ${esc(digest.error)}</p>` :
        digest.status === 'ok' ? digest.items.map(it => `
          <div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
            <div class="flex justify-between gap-2">
              ${/^https:\/\//.test(it.url || '') ? `<a href="${esc(it.url)}" target="_blank" rel="noopener" class="font-bold text-sky-300 hover:underline">${esc(it.site)}</a>` : `<span class="font-bold text-sky-300">${esc(it.site)}</span>`}
              <span class="text-white font-semibold whitespace-nowrap">${it.min ?? '–'}° / ${it.max ?? '–'}°</span>
            </div>
            <p class="text-slate-300 mt-0.5">${esc(it.previsione)}</p>
          </div>`).join('') : '';
      const hhmm = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      const digestNote = [
        digest.status === 'ok' && digest.updatedAt ? `Aggiornata alle ${hhmm(digest.updatedAt)}.` : '',
        digest.nextAt ? `Prossima rassegna alle ${hhmm(digest.nextAt)} (o subito, cercando una località).` : ''
      ].join(' ').trim();
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-sky-400 uppercase tracking-wider">
            <i data-lucide="cloud-sun" class="w-4 h-4"></i> Meteo — Caelum Breeze · ${esc(data.city)}
          </div>
          ${data.region ? `<span class="text-xs text-slate-400">${esc(data.region)}</span>` : ''}
        </div>
        <form class="flex gap-2" onsubmit="event.preventDefault(); setWeatherCity();">
          <input id="weather-city-input" type="text" placeholder="Cerca un paese o una città"
            class="flex-1 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500">
          <button type="submit" class="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-bold text-white">Cerca</button>
          <button type="button" onclick="setWeatherCity('Roma')" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200">Roma</button>
        </form>
        <p id="weather-city-status" class="text-[11px] text-slate-400 hidden"></p>
        <div class="flex items-center justify-between p-3 rounded-xl bg-sky-950/30 border border-sky-500/30">
          <div class="flex items-center gap-3">
            <span class="text-4xl">${data.current.icon}</span>
            <div>
              <span class="text-2xl font-bold text-white">${data.current.temp}°C</span>
              <p class="text-xs text-sky-200">${data.current.condition} (Percepiti: ${data.current.feelsLike}°C)</p>
            </div>
          </div>
          <div class="text-right text-[11px] text-slate-300">
            <p>Umidità: <strong>${data.current.humidity}%</strong></p>
            <p>Pressione: <strong>${data.current.pressure} hPa</strong></p>
            <p>Vento: <strong>${data.current.windSpeed} km/h</strong></p>
          </div>
        </div>
        <p class="text-[11px] text-slate-200 italic p-2.5 rounded-lg bg-slate-950/80 border border-slate-800">
          <strong>🌿 Consiglio Bio-Climatico:</strong> ${data.caelumRecommendation}
        </p>
        <div class="grid grid-cols-6 gap-1 text-center pt-1">
          ${(data.hourlyForecast || data.forecast || []).map(f => `
            <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-[10px]">
              <span class="text-slate-400 block">${f.hour}</span>
              <span class="text-base my-0.5 block">${f.icon}</span>
              <span class="font-bold text-white">${f.temp}°</span>
            </div>
          `).join('')}
        </div>
        <div class="pt-2 space-y-1.5">
          <div class="text-[11px] font-bold text-sky-400 uppercase tracking-wider">📋 Previsioni di oggi dai siti meteo</div>
          ${digestBody}
          ${digestNote ? `<p class="text-[10px] text-slate-500">${esc(digestNote)}</p>` : ''}
        </div>
        <div class="pt-2 space-y-1">
          <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">🗓️ Previsioni di ieri${yesterday?.city ? ` · ${esc(yesterday.city)}` : ''}</div>
          ${yesterdayBody}
        </div>
      `;
    }

    // 6. CASSIAN VANCE: Trading & Markets (LIVE CoinGecko)
    else if (agentId === 'dir_trading' && deps.dir_trading) {
      const data = deps.dir_trading;
      const fg = data.fearGreed || {};
      const liveTag = data.liveActive
        ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">● LIVE</span>`
        : `<span class="text-[9px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 font-semibold">DEMO</span>`;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const when = (iso) => new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const chg = (n) => `<span class="font-bold ${(n || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${(n || 0) >= 0 ? '+' : ''}${n ?? 0}%</span>`;
      const md = data.marketDigest || { status: 'idle', items: [] };
      const catColor = { crypto: 'text-amber-300', borse: 'text-sky-300', macro: 'text-purple-300', materie: 'text-orange-300' };
      const marketsBody = (data.markets || []).map(m => `
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px]">
          <span class="text-white font-semibold">${esc(m.name)}</span>
          <span class="font-mono text-slate-200">${esc(m.price)} <span class="text-[9px] text-slate-500">${esc(m.currency)}</span> ${chg(m.change)}</span>
        </div>`).join('');
      const digestBody = md.items?.length ? `
        ${md.sintesi ? `<p class="text-[11px] text-rose-100/90 italic">${esc(md.sintesi)}</p>` : ''}
        <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
          ${md.items.map(n => `
            <div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
              <div class="flex justify-between gap-2">
                ${/^https:\/\//.test(n.url || '') ? `<a href="${esc(n.url)}" target="_blank" rel="noopener" class="font-semibold text-white hover:underline">${esc(n.titolo)}</a>` : `<span class="font-semibold text-white">${esc(n.titolo)}</span>`}
                <span class="text-[9px] uppercase whitespace-nowrap ${catColor[n.categoria] || 'text-slate-400'}">${esc(n.categoria)}</span>
              </div>
              <p class="text-slate-400 mt-0.5"><span class="text-slate-500">${esc(n.fonte)} ·</span> ${esc(n.perche)}</p>
            </div>`).join('')}
        </div>` : '';
      const digestNote = [
        md.status === 'loading' ? 'Cassian sta leggendo le notizie…' : '',
        md.status === 'error' ? `Rassegna non riuscita: ${md.error}.` : '',
        md.updatedAt ? `Aggiornata il ${when(md.updatedAt)}.` : (md.status === 'idle' ? 'Nessuna rassegna ancora.' : ''),
        md.nextAt ? `Prossima: ${when(md.nextAt)}.` : ''
      ].filter(Boolean).join(' ');
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-rose-400 uppercase tracking-wider">
            <i data-lucide="trending-up" class="w-4 h-4"></i> Chalet dei Mercati (Cassian Vance) ${liveTag}
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded font-mono" style="background:${fg.color}22;color:${fg.color};border:1px solid ${fg.color}44">
            F&G: ${fg.value} — ${fg.label || 'N/D'}
          </span>
        </div>
        <p class="text-[11px] text-slate-300 italic p-2 rounded-lg bg-slate-950/80 border border-slate-800">${data.marketSentiment || ''}</p>
        <div class="space-y-1.5">
          ${(data.watchlist || []).map(w => `
            <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
              <div>
                <span class="font-bold text-white text-sm">${esc(w.symbol)}</span>
                <span class="text-[10px] text-slate-400 block">${esc(w.name)} • Cap: ${esc(w.marketCapB || 'N/D')}</span>
              </div>
              <div class="text-right">
                <span class="font-bold text-white font-mono block text-sm">${esc(w.price || 'N/D')}</span>
                <span class="text-[10px] font-mono block">${esc(w.priceEur || '')}</span>
                <span class="text-[10px] block mt-0.5">${chg(w.change24h)} 24h</span>
              </div>
            </div>
          `).join('')}
        </div>
        ${marketsBody ? `
        <div class="space-y-1">
          <div class="text-[11px] font-bold text-rose-400 uppercase tracking-wider">Borse, cambi e materie prime</div>
          ${marketsBody}
          <p class="text-[9px] text-slate-500">Variazione rispetto alla chiusura precedente.</p>
        </div>` : ''}
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <div class="text-[11px] font-bold text-rose-400 uppercase tracking-wider">📰 Rassegna di Cassian</div>
            <button type="button" onclick="refreshTrading()" ${md.status === 'loading' ? 'disabled' : ''} class="px-2 py-0.5 rounded-lg bg-rose-800 hover:bg-rose-700 disabled:opacity-50 text-[10px] font-bold text-white">Aggiorna ora</button>
          </div>
          ${digestBody}
          ${digestNote ? `<p class="text-[10px] text-slate-500">${esc(digestNote)}</p>` : ''}
        </div>
      `;
    }

    // 7. NOVA TURING: AI News & Frontier (LIVE HuggingFace + arXiv)
    else if (agentId === 'dir_ainews' && deps.dir_ainews) {
      const data = deps.dir_ainews;
      const liveTag = data.liveActive
        ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">● LIVE</span>`
        : `<span class="text-[9px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 font-semibold">DEMO</span>`;
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const when = (iso) => new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const nd = data.newsDigest || { status: 'idle', items: [] };
      const catColor = { aziende: 'text-purple-300', tech: 'text-sky-300', ricerca: 'text-indigo-300', scienza: 'text-emerald-300', materiali: 'text-amber-300' };
      const newsBody = nd.items?.length ? `
        ${nd.sintesi ? `<p class="text-[11px] text-purple-200/90 italic">${esc(nd.sintesi)}</p>` : ''}
        <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
          ${nd.items.map(n => `
            <div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
              <div class="flex justify-between gap-2">
                ${/^https:\/\//.test(n.url || '') ? `<a href="${esc(n.url)}" target="_blank" rel="noopener" class="font-semibold text-white hover:underline">${esc(n.titolo)}</a>` : `<span class="font-semibold text-white">${esc(n.titolo)}</span>`}
                <span class="text-[9px] uppercase whitespace-nowrap ${catColor[n.categoria] || 'text-slate-400'}">${esc(n.categoria)}</span>
              </div>
              <p class="text-slate-400 mt-0.5"><span class="text-slate-500">${esc(n.fonte)} ·</span> ${esc(n.perche)}</p>
            </div>`).join('')}
        </div>`
        : `<div class="p-2.5 rounded-lg bg-purple-950/20 border border-purple-500/20 text-[11px] text-purple-200/90 italic whitespace-pre-line">${(data.novaDigest || '').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>`;
      const newsNote = [
        nd.status === 'loading' ? 'Nova sta leggendo le fonti…' : '',
        nd.status === 'error' ? `Rassegna non riuscita: ${nd.error}.` : '',
        nd.updatedAt ? `Aggiornata il ${when(nd.updatedAt)}.` : '',
        nd.nextAt ? `Prossima: ${when(nd.nextAt)}.` : ''
      ].filter(Boolean).join(' ');
      container.innerHTML = `
        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
          <div class="flex items-center gap-2 text-xs font-bold text-purple-400 uppercase tracking-wider">
            <i data-lucide="cpu" class="w-4 h-4"></i> Atelier dell'Innovazione AI (Nova Turing) ${liveTag}
          </div>
          <span class="text-[10px] text-purple-300 font-mono">Hydrogen + Flash Advisor</span>
        </div>
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <div class="text-[11px] font-bold text-purple-400 uppercase tracking-wider">📰 Rassegna di Nova</div>
            <button type="button" onclick="refreshAiNews()" ${nd.status === 'loading' ? 'disabled' : ''} class="px-2 py-0.5 rounded-lg bg-purple-800 hover:bg-purple-700 disabled:opacity-50 text-[10px] font-bold text-white">Aggiorna ora</button>
          </div>
          ${newsBody}
          ${newsNote ? `<p class="text-[10px] text-slate-500">${esc(newsNote)}</p>` : ''}
        </div>

        ${(data.trendingModels && data.trendingModels.length) ? `
        <div class="pt-1">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider pb-1 flex items-center gap-1.5">
            <i data-lucide="flame" class="w-3 h-3 text-orange-400"></i> HuggingFace Trending Now
          </div>
          <div class="space-y-1 max-h-32 overflow-y-auto custom-scrollbar">
            ${(data.trendingModels || []).slice(0, 5).map(m => `
              <div class="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                <div>
                  <span class="font-semibold text-white">${m.name}</span>
                  <span class="text-[10px] text-slate-400 block">${m.author} • ${m.pipeline}</span>
                </div>
                <div class="text-right text-[10px]">
                  <span class="text-rose-300">❤️ ${(m.likes || 0).toLocaleString()}</span>
                  <span class="text-slate-500 block">↓ ${m.downloads ? (m.downloads/1000).toFixed(0)+'K' : 'N/D'}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

        ${(data.latestPapers && data.latestPapers.length) ? `
        <div class="pt-1">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider pb-1 flex items-center gap-1.5">
            <i data-lucide="file-text" class="w-3 h-3 text-indigo-400"></i> arXiv AI — Ultimi Paper
          </div>
          <div class="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
            ${(data.latestPapers || []).map(p => `
              <div class="p-2 rounded-xl bg-slate-950/70 border border-slate-800 space-y-0.5 text-xs">
                <span class="font-semibold text-indigo-200 block leading-tight">${p.title}</span>
                <span class="text-[10px] text-slate-400">${p.authors} • ${p.published}</span>
                <p class="text-[10px] text-slate-300">${p.summary}</p>
              </div>
            `).join('')}
          </div>
        </div>` : ''}
      `;
    }

    // Deleghe ricevute da Barnaby (dalle email): solo da leggere, nessuna azione automatica
    const deleghe = deps[agentId]?.delegheDaBarnaby;
    if (deleghe?.length) {
      const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      container.insertAdjacentHTML('beforeend', `
        <div class="pt-2 space-y-1">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <i data-lucide="mail" class="w-3 h-3 text-sky-400"></i> Da verificare — deleghe di Barnaby
          </div>
          ${deleghe.map(d => `
            <div class="p-2 rounded-xl bg-slate-950/70 border ${d.urgente ? 'border-rose-500/40' : 'border-slate-800'} text-xs">
              <span class="text-slate-100">${esc(d.compito || d.oggetto)}</span>
              <span class="text-[10px] text-slate-500 block">Email: ${esc(d.oggetto)}</span>
            </div>`).join('')}
        </div>`);
    }

    if (window.lucide) window.lucide.createIcons();
  }

  broadcastMoveCommand(agentId, x, y, label) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'COMMAND_MOVE',
        agentId,
        x: Math.round(x),
        y: Math.round(y),
        label
      }));
    }
  }

  sendChatMessage(agentId, text) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'CHAT_MESSAGE',
        agentId,
        text
      }));
    }
  }

  isShiftPressed(pointerEvent) {
    return !!(pointerEvent && (pointerEvent.shiftKey || pointerEvent.nativeEvent?.shiftKey)) || this.shiftKeyDown;
  }

  setupCameraAndMapEvents() {
    const cam = this.cameras.main;

    window.addEventListener('keydown', (e) => {
      // ESC chiude il modale senza bloccare il drag
      if (e.key === 'Escape') {
        if (typeof closeAgentModal === 'function') closeAgentModal();
        return;
      }

      if (e.key === 'Shift') {
        this.shiftKeyDown = true;
        this.updateInstructionHint();
      }

      if (this.isEditorMode && this.editorSelectedNodeId) {
        const node = this.roadManager.nodes[this.editorSelectedNodeId];
        if (!node) return;

        const step = e.shiftKey ? 10 : 2;
        let moved = false;

        if (e.key === 'ArrowLeft') { node.x -= step; moved = true; }
        else if (e.key === 'ArrowRight') { node.x += step; moved = true; }
        else if (e.key === 'ArrowUp') { node.y -= step; moved = true; }
        else if (e.key === 'ArrowDown') { node.y += step; moved = true; }
        else if (e.key === 'Delete' || e.key === 'Backspace') {
          this.roadManager.removeNode(this.editorSelectedNodeId);
          this.editorSelectedNodeId = null;
          this.updateEditorView();
          return;
        }

        if (moved) {
          e.preventDefault();
          this.roadManager.updateNodePosition(this.editorSelectedNodeId, node.x, node.y);
          const sprite = this.editorNodeSprites.get(this.editorSelectedNodeId);
          if (sprite) {
            sprite.x = node.x;
            sprite.y = node.y;
          }
          this.redrawEditorLines();
          this.updateSelectedNodeUI();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') {
        this.shiftKeyDown = false;
        this.updateInstructionHint();
        this.previewGraphics.clear();
      }
    });

    this.input.on('dragstart', (pointer, gameObject) => {
      if (!this.isEditorMode || !gameObject.nodeId) return;
      if (this.editorSubTool === 'connect' || this.isShiftPressed(pointer.event)) return;

      this.isDraggingNode = true;
      this.isDragging = false;
      this.editorSelectedNodeId = gameObject.nodeId;
      this.updateSelectedNodeUI();
      this.updateEditorNodeStyles();
      this.redrawEditorLines();
    });

    this.input.on('drag', (pointer, gameObject, dragX, dragY) => {
      if (!this.isEditorMode || !gameObject.nodeId) return;
      if (this.editorSubTool === 'connect' || this.isShiftPressed(pointer.event)) return;

      const gx = Math.round(dragX);
      const gy = Math.round(dragY);

      gameObject.x = gx;
      gameObject.y = gy;

      const node = this.roadManager.nodes[gameObject.nodeId];
      if (node) {
        node.x = gx;
        node.y = gy;
      }

      const coordsEl = document.getElementById('selected-node-coords');
      if (coordsEl) coordsEl.innerText = `X: ${gx}, Y: ${gy}`;

      this.redrawEditorLines();
    });

    this.input.on('dragend', (pointer, gameObject) => {
      if (!this.isEditorMode || !gameObject.nodeId) return;
      this.isDraggingNode = false;
      this.roadManager.saveNodes();
      this.updateSelectedNodeUI();
    });

    this.input.on('pointerdown', (pointer) => {
      const worldPoint = cam.getWorldPoint(pointer.x, pointer.y);
      const wx = Math.round(worldPoint.x);
      const wy = Math.round(worldPoint.y);

      document.getElementById('coord-x').innerText = wx;
      document.getElementById('coord-y').innerText = wy;

      if (this.isEditorMode) {
        if (!this.isDraggingNode && pointer.leftButtonDown() && this.editorSubTool === 'move' && !this.isShiftPressed(pointer.event)) {
          const nearest = this.roadManager.pathfinder.findNearestNode(wx, wy);
          if (!nearest || Math.hypot(nearest.x - wx, nearest.y - wy) > 28) {
            const newNode = this.roadManager.addNode(wx, wy);
            this.editorSelectedNodeId = newNode.id;
            this.updateEditorView();
          }
        }
        return;
      }

      if (pointer.leftButtonDown()) {
        this.isDragging = true;
        this.dragStartPoint.x = pointer.x;
        this.dragStartPoint.y = pointer.y;
      }
    });

    this.input.on('pointermove', (pointer) => {
      const worldPoint = cam.getWorldPoint(pointer.x, pointer.y);
      const wx = Math.round(worldPoint.x);
      const wy = Math.round(worldPoint.y);

      document.getElementById('coord-x').innerText = wx;
      document.getElementById('coord-y').innerText = wy;

      if (this.isEditorMode && this.editorSelectedNodeId && (this.editorSubTool === 'connect' || this.isShiftPressed(pointer.event))) {
        const selNode = this.roadManager.nodes[this.editorSelectedNodeId];
        if (selNode) {
          this.previewGraphics.clear();
          this.previewGraphics.lineStyle(2.5, 0xf59e0b, 0.85);
          this.previewGraphics.lineBetween(selNode.x, selNode.y, wx, wy);
        }
      } else {
        this.previewGraphics.clear();
      }

      if (this.isDragging && !this.isEditorMode && !this.isDraggingNode) {
        const dx = (pointer.x - this.dragStartPoint.x) / cam.zoom;
        const dy = (pointer.y - this.dragStartPoint.y) / cam.zoom;
        cam.scrollX -= dx;
        cam.scrollY -= dy;
        this.dragStartPoint.x = pointer.x;
        this.dragStartPoint.y = pointer.y;
      }
    });

    this.input.on('pointerup', (pointer) => {
      if (this.isDragging && !this.isEditorMode && !this.isDraggingNode) {
        const distMoved = Math.hypot(pointer.x - this.dragStartPoint.x, pointer.y - this.dragStartPoint.y);
        if (distMoved < 8) {
          const worldPoint = cam.getWorldPoint(pointer.x, pointer.y);
          this.sendAgentToCoordinates(this.selectedAgentId, worldPoint.x, worldPoint.y, 'Punto sulla mappa', true);
        }
        this.isDragging = false;
      }
      this.isDraggingNode = false;
    });

    this.input.on('wheel', (pointer, gameObjects, deltaX, deltaY) => {
      const zoomFactor = deltaY > 0 ? 0.9 : 1.1;
      const newZoom = Phaser.Math.Clamp(cam.zoom * zoomFactor, 0.4, 2.5);
      cam.setZoom(newZoom);
    });

    document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * 1.25, 0.4, 2.5));
    });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * 0.8, 0.4, 2.5));
    });
    document.getElementById('btn-reset-cam')?.addEventListener('click', () => {
      this.flyToLocation(1376, 840, 0.85);
    });
    document.getElementById('btn-toggle-zones')?.addEventListener('click', () => {
      this.showZones = !this.showZones;
      this.zonesContainer.setVisible(this.showZones);
    });
  }

  handleNodeClick(nodeId, pointer) {
    const isShift = this.isShiftPressed(pointer.event);
    const shouldConnect = (this.editorSubTool === 'connect' || isShift);

    if (shouldConnect) {
      if (this.editorSelectedNodeId && this.editorSelectedNodeId !== nodeId) {
        this.roadManager.toggleConnection(this.editorSelectedNodeId, nodeId);
        this.flashConnectionFeedback(this.editorSelectedNodeId, nodeId);
        this.editorSelectedNodeId = nodeId;
        this.redrawEditorLines();
        this.updateEditorNodeStyles();
        this.updateSelectedNodeUI();
        return;
      }
    }

    this.editorSelectedNodeId = nodeId;
    this.updateEditorNodeStyles();
    this.updateSelectedNodeUI();
  }

  flashConnectionFeedback(idA, idB) {
    const nodeA = this.roadManager.nodes[idA];
    const nodeB = this.roadManager.nodes[idB];
    if (!nodeA || !nodeB) return;

    const flashLine = this.add.graphics().setDepth(18);
    flashLine.lineStyle(6, 0x10b981, 1);
    flashLine.lineBetween(nodeA.x, nodeA.y, nodeB.x, nodeB.y);

    this.tweens.add({
      targets: flashLine,
      alpha: 0,
      duration: 500,
      onComplete: () => flashLine.destroy()
    });
  }

  setupEditorUI() {
    const toggleBtn = document.getElementById('btn-toggle-editor');
    const editorPanel = document.getElementById('editor-panel');
    const doneBtn = document.getElementById('btn-editor-done');
    const resetBtn = document.getElementById('btn-editor-reset');
    const exportBtn = document.getElementById('btn-editor-export');
    const deleteNodeBtn = document.getElementById('btn-delete-node');

    const toolMoveBtn = document.getElementById('tool-move');
    const toolConnectBtn = document.getElementById('tool-connect');

    const setEditorState = (active) => {
      this.isEditorMode = active;
      this.showObstacles = active;
      this.drawObstacles();

      if (active) {
        editorPanel.classList.remove('hidden');
        toggleBtn.classList.add('bg-amber-500', 'text-slate-950');
        toggleBtn.classList.remove('bg-amber-500/20', 'text-amber-300');
        document.getElementById('click-mode-hint').innerText = 'Editor attivo (Rettangoli rossi = ostacoli edifici)';
      } else {
        editorPanel.classList.add('hidden');
        toggleBtn.classList.remove('bg-amber-500', 'text-slate-950');
        toggleBtn.classList.add('bg-amber-500/20', 'text-amber-300');
        document.getElementById('click-mode-hint').innerText = 'Invia Agente lungo la strada';
        this.editorSelectedNodeId = null;
        this.previewGraphics.clear();
      }
      this.updateEditorView();
    };

    toolMoveBtn?.addEventListener('click', () => {
      this.editorSubTool = 'move';
      toolMoveBtn.classList.add('bg-amber-500', 'text-slate-950');
      toolMoveBtn.classList.remove('text-slate-300', 'hover:bg-slate-800');
      toolConnectBtn.classList.remove('bg-amber-500', 'text-slate-950');
      toolConnectBtn.classList.add('text-slate-300', 'hover:bg-slate-800');
      this.updateInstructionHint();
      this.previewGraphics.clear();
      this.updateEditorNodeStyles();
    });

    toolConnectBtn?.addEventListener('click', () => {
      this.editorSubTool = 'connect';
      toolConnectBtn.classList.add('bg-amber-500', 'text-slate-950');
      toolConnectBtn.classList.remove('text-slate-300', 'hover:bg-slate-800');
      toolMoveBtn.classList.remove('bg-amber-500', 'text-slate-950');
      toolMoveBtn.classList.add('text-slate-300', 'hover:bg-slate-800');
      this.updateInstructionHint();
      this.updateEditorNodeStyles();
    });

    toggleBtn?.addEventListener('click', () => setEditorState(!this.isEditorMode));
    doneBtn?.addEventListener('click', () => setEditorState(false));

    deleteNodeBtn?.addEventListener('click', () => {
      if (this.editorSelectedNodeId) {
        this.roadManager.removeNode(this.editorSelectedNodeId);
        this.editorSelectedNodeId = null;
        this.updateEditorView();
      }
    });

    resetBtn?.addEventListener('click', () => {
      if (confirm('Vuoi davvero ripristinare la rete stradale originale?')) {
        this.roadManager.resetToDefault();
        this.editorSelectedNodeId = null;
        this.updateEditorView();
      }
    });

    exportBtn?.addEventListener('click', () => {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(this.roadManager.exportJSON());
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", "village_roads.json");
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    });
  }

  updateInstructionHint() {
    const titleEl = document.getElementById('instruction-title');
    const descEl = document.getElementById('instruction-desc');
    const isShift = this.shiftKeyDown;

    if (this.editorSubTool === 'connect' || isShift) {
      if (titleEl) titleEl.innerHTML = '<span>🔗</span> Modalità Collega: Clicca 2 Nodi';
      if (descEl) descEl.innerText = this.editorSelectedNodeId
        ? '1° Nodo selezionato! Clicca sul 2° nodo per tracciare o rimuovere la strada.'
        : 'Clicca sul primo nodo per iniziare a collegarlo.';
    } else {
      if (titleEl) titleEl.innerHTML = '<span>✋</span> Modalità Sposta: Trascina i nodi';
      if (descEl) descEl.innerText = 'Trascina qualsiasi nodo col mouse. Le zone rosse indicano gli edifici invalicabili.';
    }
  }

  redrawEditorLines() {
    this.editorGraphics.clear();
    if (!this.isEditorMode) return;

    const nodes = this.roadManager.nodes;
    this.editorGraphics.lineStyle(3.5, 0x38bdf8, 0.75);
    const drawnEdges = new Set();

    for (const id in nodes) {
      const nodeA = nodes[id];
      (nodeA.connections || []).forEach(neighborId => {
        const nodeB = nodes[neighborId];
        if (!nodeB) return;

        const edgeKey = [id, neighborId].sort().join('--');
        if (!drawnEdges.has(edgeKey)) {
          drawnEdges.add(edgeKey);
          this.editorGraphics.moveTo(nodeA.x, nodeA.y);
          this.editorGraphics.lineTo(nodeB.x, nodeB.y);
        }
      });
    }
    this.editorGraphics.strokePath();
  }

  updateEditorNodeStyles() {
    for (const [id, container] of this.editorNodeSprites) {
      const isSelected = this.editorSelectedNodeId === id;
      const isConnectMode = (this.editorSubTool === 'connect' || this.shiftKeyDown);
      
      const circle = container.getByName('circle');
      const label = container.getByName('label');

      if (circle) {
        if (isSelected) {
          circle.setFillStyle(isConnectMode ? 0x10b981 : 0xf59e0b, 1);
          circle.setStrokeStyle(3, 0xffffff, 1);
          circle.setRadius(13);
        } else {
          circle.setFillStyle(0x0284c7, 0.95);
          circle.setStrokeStyle(2, 0xffffff, 0.9);
          circle.setRadius(10);
        }
      }

      if (label) {
        label.setColor(isSelected ? '#fbbf24' : '#e2e8f0');
      }
    }
  }

  updateEditorView() {
    this.editorGraphics.clear();
    this.previewGraphics.clear();

    this.editorNodeSprites.forEach(item => item.destroy());
    this.editorNodeSprites.clear();

    const nodes = this.roadManager.nodes;
    const nodeCount = Object.keys(nodes).length;
    document.getElementById('editor-node-count').innerText = nodeCount;

    this.updateSelectedNodeUI();
    this.updateInstructionHint();

    if (!this.isEditorMode) return;

    this.redrawEditorLines();

    for (const id in nodes) {
      const node = nodes[id];
      const isSelected = this.editorSelectedNodeId === id;

      const nodeContainer = this.add.container(node.x, node.y).setDepth(25);
      nodeContainer.nodeId = id;

      const circle = this.add.circle(0, 0, isSelected ? 13 : 10, isSelected ? 0xf59e0b : 0x0284c7, 0.95)
        .setStrokeStyle(2.5, isSelected ? 0xfef08a : 0xffffff, 1)
        .setName('circle');

      const label = this.add.text(0, -20, node.label.split('(')[0].trim(), {
        fontSize: '10px',
        fontFamily: 'system-ui',
        fontStyle: 'bold',
        color: isSelected ? '#fbbf24' : '#e2e8f0',
        backgroundColor: '#0f172af0',
        padding: { x: 5, y: 2 }
      }).setOrigin(0.5).setName('label');

      nodeContainer.add([circle, label]);
      nodeContainer.setInteractive(new Phaser.Geom.Circle(0, 0, 22), Phaser.Geom.Circle.Contains, { useHandCursor: true });
      this.input.setDraggable(nodeContainer);

      nodeContainer.on('pointerdown', (pointer) => {
        pointer.event.stopPropagation();
        if (pointer.rightButtonDown()) {
          this.roadManager.removeNode(id);
          this.editorSelectedNodeId = null;
          this.updateEditorView();
          return;
        }
        this.handleNodeClick(id, pointer);
      });

      this.editorNodeSprites.set(id, nodeContainer);
    }
  }

  updateSelectedNodeUI() {
    const box = document.getElementById('selected-node-box');
    if (!box) return;

    if (!this.isEditorMode || !this.editorSelectedNodeId) {
      box.classList.add('hidden');
      return;
    }

    const node = this.roadManager.nodes[this.editorSelectedNodeId];
    if (!node) {
      box.classList.add('hidden');
      return;
    }

    box.classList.remove('hidden');
    document.getElementById('selected-node-title').innerText = node.label.split('(')[0].trim();
    document.getElementById('selected-node-coords').innerText = `X: ${node.x}, Y: ${node.y}`;
    document.getElementById('selected-node-conns').innerText = (node.connections || []).length;
  }

  flyToLocation(x, y, targetZoom = null) {
    const cam = this.cameras.main;
    cam.pan(x, y, 900, 'Power2');
    if (targetZoom) {
      cam.zoomTo(targetZoom, 900, 'Power2');
    }
  }

  populatePOIList() {
    const container = document.getElementById('poi-list');
    if (!container) return;
    container.innerHTML = '';

    VILLAGE_ZONES.forEach(zone => {
      const btn = document.createElement('button');
      btn.className = 'flex items-center justify-between p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700/50 transition text-left text-slate-200 group';
      btn.innerHTML = `
        <div class="flex items-center gap-2">
          <span class="text-base">${zone.icon}</span>
          <span class="text-xs font-medium group-hover:text-amber-300 transition">${zone.name.split('(')[0]}</span>
        </div>
        <span class="text-[10px] text-slate-500 font-mono">📍 ${zone.x},${zone.y}</span>
      `;
      btn.addEventListener('click', () => {
        this.flyToLocation(zone.x, zone.y, 1.15);
        this.sendAgentToCoordinates(this.selectedAgentId, zone.x, zone.y, zone.name, true);
      });
      container.appendChild(btn);
    });
  }

  openAgentModal(agentData) {
    const modal = document.getElementById('agent-modal');
    const card = document.getElementById('agent-modal-card');
    const panel = document.getElementById('modal-department-panel');
    if (!modal) return;

    document.getElementById('modal-agent-name').innerText = agentData.name;
    document.getElementById('modal-agent-role').innerText = `${agentData.role} • ${agentData.domain || 'Dipartimento'}`;
    document.getElementById('modal-agent-model-tag').innerText = agentData.model.split('(')[0].trim();
    document.getElementById('modal-agent-avatar').innerText = agentData.avatar;
    document.getElementById('modal-agent-status').innerText = agentData.status;
    document.getElementById('modal-agent-loc').innerText = `📍 ${agentData.location || 'Nel Villaggio'}`;
    document.getElementById('modal-agent-thought').innerText = `"${agentData.thought}"`;

    if (panel) {
      this.renderDepartmentDashboard(agentData.id, panel);
    }

    modal.classList.remove('opacity-0', 'pointer-events-none');
    card.classList.remove('scale-95');
    card.classList.add('scale-100');

    setTimeout(() => {
      document.getElementById('agent-input')?.focus();
    }, 200);
  }
}

// ─── Funzione centralizzata di chiusura modale ───────────────────────────
function closeAgentModal() {
  const modal = document.getElementById('agent-modal');
  const card = document.getElementById('agent-modal-card');
  if (modal) {
    modal.classList.add('opacity-0', 'pointer-events-none');
    card.classList.remove('scale-100');
    card.classList.add('scale-95');
  }

  // FIX: Rilascia il puntatore di Phaser per evitare che il drag-mappa
  // rimanga "bloccato" dopo aver interagito col modal HTML.
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene && scene.input) {
    scene.input.manager.canvas.releasePointerCapture?.(1);
    // Simula pointerup su Phaser per azzerare lo stato interno del drag
    scene.input.emit('pointerup', scene.input.activePointer);
    scene.isDragging = false;
  }
}

document.getElementById('modal-close')?.addEventListener('click', closeAgentModal);

// Click sul backdrop scuro chiude il modale (fix Nova Turing e altri)
document.getElementById('agent-modal')?.addEventListener('click', (e) => {
  // Solo se il click è sul backdrop, NON sulla card interna
  if (e.target === document.getElementById('agent-modal')) {
    closeAgentModal();
  }
});

document.getElementById('btn-talk-agent')?.addEventListener('click', () => {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene) {
    const agent = scene.agents.get(scene.selectedAgentId);
    if (agent) scene.openAgentModal(agent.data);
  }
});

document.getElementById('btn-send-agent')?.addEventListener('click', handleAgentMessage);
document.getElementById('agent-input')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleAgentMessage();
});

// Pannello di Caelum: cambia la località del meteo (default Roma)
function setWeatherCity(name) {
  const input = document.getElementById('weather-city-input');
  const city = (name || input?.value || '').trim();
  if (!city) return;
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (!scene?.ws || scene.ws.readyState !== WebSocket.OPEN) return;
  if (input) { input.value = ''; input.blur(); }
  const status = document.getElementById('weather-city-status');
  if (status) { status.textContent = `Cerco "${city}"…`; status.classList.remove('hidden'); }
  scene.ws.send(JSON.stringify({ type: 'SET_WEATHER_CITY', city }));
}

// Pannello di Nova: rassegna delle notizie subito, fuori dagli orari automatici
function refreshAiNews() {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify({ type: 'REFRESH_AINEWS' }));
}

// Pannello di Cassian: rassegna dei mercati subito, fuori dagli orari automatici
function refreshTrading() {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify({ type: 'REFRESH_TRADING' }));
}

// Pannello di Eleanor: lista di lettura e revisione settimanale subito, fuori dagli orari automatici
function refreshResearch() {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify({ type: 'REFRESH_RESEARCH' }));
}
function writeResearchReview() {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify({ type: 'WRITE_RESEARCH_REVIEW' }));
}

// Pannello di Barnaby: controllo della posta subito, e scelta della vista (da fare, conversazioni, mittenti, tutte)
function checkMail() {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify({ type: 'CHECK_MAIL' }));
}
function setInboxView(view) {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  const panel = document.getElementById('modal-department-panel');
  if (!scene || !panel) return;
  scene.inboxView = view;
  scene.renderDepartmentDashboard('dir_inbox', panel);
}

// Pannello di Silas: tutto passa dal WebSocket (anche i file, in base64), niente nuovi endpoint HTTP
function sendFinance(msg) {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene?.ws?.readyState === WebSocket.OPEN) scene.ws.send(JSON.stringify(msg));
}
function uploadFinance() {
  // L'input file sta fuori dal pannello, che si ridisegna ogni 4 secondi
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.csv,.txt,image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { alert('File troppo grande (massimo 15 MB).'); return; }
    const reader = new FileReader();
    reader.onload = () => sendFinance({ type: 'FIN_UPLOAD', name: file.name, data: String(reader.result).split(',')[1] });
    reader.readAsDataURL(file);
  };
  input.click();
}
function sendFinanceText() {
  const el = document.getElementById('finance-text');
  if (!el || !el.value.trim()) return;
  sendFinance({ type: 'FIN_TEXT', text: el.value.trim() });
  el.value = '';
  el.blur();
}
function setFinanceBudget() {
  const cat = document.getElementById('finance-budget-cat')?.value;
  const val = document.getElementById('finance-budget-val');
  if (!cat || !val) return;
  sendFinance({ type: 'FIN_BUDGET', categoria: cat, limite: Number(val.value) || 0 });
  val.value = '';
  val.blur();
}
function addFinanceGoal() {
  const nome = document.getElementById('finance-goal-name');
  const target = document.getElementById('finance-goal-target');
  if (!nome?.value.trim() || !(Number(target?.value) > 0)) return;
  sendFinance({ type: 'FIN_GOAL_ADD', nome: nome.value.trim(), target: Number(target.value) });
  nome.value = ''; target.value = '';
  document.activeElement?.blur();
}
function setFinanceGoal(id, valore) { sendFinance({ type: 'FIN_GOAL_SET', id, valore: Number(valore) || 0 }); }
function delFinanceGoal(id) { if (confirm('Eliminare questo obiettivo?')) sendFinance({ type: 'FIN_GOAL_DEL', id }); }
function delFinanceMov(id) { if (confirm('Eliminare questo movimento?')) sendFinance({ type: 'FIN_MOV_DEL', id }); }
function setFinanceMonth(mese) {
  const scene = window.villageGame?.scene?.keys?.VillageScene;
  const panel = document.getElementById('modal-department-panel');
  if (!scene || !panel) return;
  scene.financeMonth = mese;
  scene.renderDepartmentDashboard('dir_money', panel);
}

function handleAgentMessage() {
  const input = document.getElementById('agent-input');
  if (!input || !input.value.trim()) return;
  const msg = input.value.trim();
  input.value = '';

  const scene = window.villageGame?.scene?.keys?.VillageScene;
  if (scene) {
    const thoughtEl = document.getElementById('modal-agent-thought');
    if (thoughtEl) thoughtEl.innerText = 'Sta pensando…';
    scene.sendChatMessage(scene.selectedAgentId, msg);
  }
}

window.addEventListener('load', () => {
  const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: window.innerWidth,
    height: window.innerHeight,
    physics: {
      default: 'arcade',
      arcade: { gravity: { y: 0 } }
    },
    scene: [VillageScene],
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    render: {
      pixelArt: false,
      antialias: true
    }
  };

  window.villageGame = new Phaser.Game(config);
});
