/**
 * SURVIVAL HORIZON - TOP DOWN ENGINE
 * FEATURE: ZANAHORIAS PARA ATRAER Y COFRES
 */

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

let cw, ch;
function resize() {
  cw = window.innerWidth;
  ch = window.innerHeight;
  canvas.width = cw;
  canvas.height = ch;
}
window.addEventListener('resize', resize);
resize();

// === MAPA Y MUNDO ===
const WORLD_SIZE = 3000;
const TILE_SIZE = 60; 

let mouseWorldX = 0;
let mouseWorldY = 0;
let lastUpdate = Date.now();

// === COLISIONES GLOBALES ===
function isColliding(nextX, nextY, w, h, isZombie = false) {
    for(let obj of gameObjects) {
      if (obj.type === 'piso' || obj.type === 'pig' || obj.type === 'sheep' || obj.type === 'trampa' || obj.type === 'zombie') continue; 
      
      // Puertas abiertas no bloquean paso
      if (obj.type === 'puerta' && obj.isOpen) continue;

      let hitW = obj.size, hitH = obj.size, hitX = obj.x, hitY = obj.y;
      if (obj.type === 'tree') { hitW = obj.size * 0.3; hitH = obj.size * 0.3; hitX = obj.x + (obj.size - hitW)/2; hitY = obj.y + obj.size - hitH; }
      if (nextX < hitX + hitW && nextX + w > hitX && nextY < hitY + hitH && nextY + h > hitY) return true;
    }
    return false;
}

// === JUGADOR ===
const player = {
  x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, width: 36, height: 36, speed: 5, color: '#3498db',
  health: 100, hunger: 100, gameTime: 8, gameDay: 1,
  inventory: { wood: 0, stone: 0, meat: 0, cookedMeat: 0, wool: 0, carrot: 0 },
  hotbar: [
    { type: 'hand', icon: '🖐️', durability: Infinity, maxDurability: Infinity },
    null, null, null, null
  ],
  selectedSlot: 0,
  actionTimer: 0, messageTimer: 0, messageText: "",
  isSleeping: false, sleepTimer: 0, holdingCarrot: false,
  
  update() {
    if (isMenuOpen || currentChest || this.isSleeping) return;

    let dx = 0, dy = 0;
    if (keys['w'] || keys['ArrowUp']) dy -= 1;
    if (keys['s'] || keys['ArrowDown']) dy += 1;
    if (keys['a'] || keys['ArrowLeft']) dx -= 1;
    if (keys['d'] || keys['ArrowRight']) dx += 1;

    // Herramientas Hotbar
    if(keys['Digit1']) this.selectSlot(0);
    if(keys['Digit2']) this.selectSlot(1);
    if(keys['Digit3']) this.selectSlot(2);
    if(keys['Digit4']) this.selectSlot(3);
    if(keys['Digit5']) this.selectSlot(4);
    
    if (dx !== 0 && dy !== 0) { const length = Math.sqrt(dx*dx + dy*dy); dx /= length; dy /= length; }
    
    const newX = this.x + dx * this.speed;
    const newY = this.y + dy * this.speed;

    if (!isColliding(newX, this.y, this.width, this.height)) this.x = Math.max(0, Math.min(newX, WORLD_SIZE - this.width));
    if (!isColliding(this.x, newY, this.width, this.height)) this.y = Math.max(0, Math.min(newY, WORLD_SIZE - this.height));
    
    if(this.actionTimer > 0) this.actionTimer--;
    if(this.messageTimer > 0) this.messageTimer--;
  },

  draw(ctx, camX, camY) {
    if(this.isSleeping) return; 
    const rx = this.x - camX; const ry = this.y - camY;

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(rx + this.width/2, ry + this.height, this.width/1.5, this.height/4, 0, 0, Math.PI*2); ctx.fill();
    // Cuerpo
    ctx.fillStyle = this.color; ctx.beginPath(); ctx.roundRect(rx, ry, this.width, this.height, 8); ctx.fill();
    // Ojos
    ctx.fillStyle = 'white'; ctx.fillRect(rx + 8, ry + 8, 6, 6); ctx.fillRect(rx + 22, ry + 8, 6, 6);

    // Herramienta animada
    if(this.actionTimer > 0) {
        ctx.save();
        ctx.translate(rx + this.width, ry + this.height/2);
        const swing = Math.sin((this.actionTimer / 15) * Math.PI) * 1.5; ctx.rotate(swing);
        
        const tool = this.hotbar[this.selectedSlot];
        if (tool && tool.type !== 'hand') {
            ctx.font = '24px Inter';
            ctx.textAlign = 'center';
            ctx.fillText(tool.icon, 10, 5);
        } else {
            // Animacion de "mano" (golpe simple)
            ctx.fillStyle = '#7f8c8d'; ctx.fillRect(0, -15, 6, 30); ctx.fillStyle = '#ecf0f1'; ctx.fillRect(-5, -15, 16, 8); 
        }
        ctx.restore();
    } else if (this.holdingCarrot) {
        // Dibujar sosteniendo zanahoria
        ctx.font = '24px Inter';
        ctx.fillText('🥕', rx + this.width, ry + this.height/2 + 5);
    }

    if(this.messageTimer > 0) {
        ctx.fillStyle = '#f1c40f'; ctx.font = 'bold 16px Inter'; ctx.textAlign = 'center';
        ctx.fillText(this.messageText, rx + this.width/2, ry - 10 - (30 - this.messageTimer)); 
    }
  },

  selectSlot(idx) {
    if (this.selectedSlot === idx) return;
    this.selectedSlot = idx;
    
    // Update UI
    const slots = document.querySelectorAll('.hotbar-slot');
    slots.forEach((s, i) => {
        if(i === idx) s.classList.add('active');
        else s.classList.remove('active');
    });

    const item = this.hotbar[idx];
    if (item) {
        this.messageText = `Equipado: ${item.icon}`;
        this.messageTimer = 30;
    }
  },

  interact() {
     if(this.actionTimer > 0 || this.isSleeping) return;
     this.actionTimer = 15;
     
     const currentTool = this.hotbar[this.selectedSlot];

     const center = {x: this.x + this.width/2, y: this.y + this.height/2};
     
     let nearest = null; let minDist = Infinity;
     for(let [i, obj] of gameObjects.entries()) {
         if(obj.type === 'piso' || obj.type === 'trampa') continue;
         const objCenter = {x: obj.x + obj.size/2, y: obj.y + obj.size/2};
         const dist = Math.hypot(center.x - objCenter.x, center.y - objCenter.y);
         if(dist < 80 && dist < minDist) { minDist = dist; nearest = {idx: i, obj}; }
     }
     if(nearest) {
         const target = nearest.obj;
         if (target.type === 'fogata') {
             if (this.inventory.meat > 0) {
                 this.inventory.meat--; this.inventory.cookedMeat++; target.hitTimer = 15; 
                 this.messageText = "¡Carne Cocinada!"; this.messageTimer = 40; updateInventoryUI();
             } else { this.messageText = "Necesitas Carne Cruda"; this.messageTimer = 40; }
             return; 
         }
         if (target.type === 'cofre') { openChestUI(target); return; }
         if (target.type === 'puerta') {
             target.isOpen = !target.isOpen;
             this.messageText = target.isOpen ? "Puerta Abierta" : "Puerta Cerrada";
             this.messageTimer = 30;
             return;
         }
         if (target.type === 'cama') {
             if (this.gameTime > 18 || this.gameTime < 5) {
                 this.isSleeping = true; this.sleepTimer = 60; 
                 this.messageText = "Zzz..."; this.messageTimer = 100;
             } else { this.messageText = "Solo en la noche"; this.messageTimer = 60; }
             return;
         }
         hitObject(nearest.idx);
     }
  },

  comerkCarnita() {
      if (this.inventory.cookedMeat > 0) {
          this.inventory.cookedMeat--;
          this.hunger = Math.min(100, this.hunger + 60); this.health = Math.min(100, this.health + 40);
          this.messageText = "¡Qué rico! 🍗"; this.messageTimer = 40; updateInventoryUI();
          document.getElementById('hunger-bar').style.width = this.hunger + '%';
          document.getElementById('health-bar').style.width = this.health + '%';
      }
  },
  
  toggleEquipCarrot() {
      if(this.inventory.carrot > 0) {
          this.holdingCarrot = !this.holdingCarrot;
          this.messageText = this.holdingCarrot ? "🥕 Zanahoria en mano" : "Guardada";
          this.messageTimer = 40;
          document.getElementById('carrot-slot').style.borderColor = this.holdingCarrot ? '#00ffaa' : 'rgba(255,255,255,0.1)';
      } else {
          this.holdingCarrot = false; this.messageText = "No tienes 🥕"; this.messageTimer = 40;
          document.getElementById('carrot-slot').style.borderColor = 'rgba(255,255,255,0.1)';
      }
  }
};


// === SISTEMA DE INPUT ===
const keys = {};
window.addEventListener('keydown', e => {
    if(e.target.tagName === 'INPUT' || e.repeat) return;
    keys[e.code] = true; keys[e.key.toLowerCase()] = true; 

    if(e.code === 'Space' && !isMenuOpen && !buildMode && !currentChest) player.interact();
    if(e.key.toLowerCase() === 'b' && !currentChest) toggleBuildMenu();
    if(e.key.toLowerCase() === 'e' && !currentChest) player.comerkCarnita();
    if(e.key.toLowerCase() === 'c' && !currentChest) player.toggleEquipCarrot();

    if(e.code === 'Escape') {
        if(currentChest) closeChestUI();
        else if (buildMode) cancelBuildMode(); 
        else if (isMenuOpen) toggleBuildMenu();
    }
});

window.addEventListener('keyup', e => { keys[e.code] = false; keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', e => { 
    let camX = player.x - cw / 2 + player.width / 2; let camY = player.y - ch / 2 + player.height / 2;
    mouseWorldX = (e.clientX - canvas.getBoundingClientRect().left) + camX; mouseWorldY = (e.clientY - canvas.getBoundingClientRect().top) + camY; 
});
canvas.addEventListener('mousedown', e => {
    if (isMenuOpen || currentChest) return;
    if (buildMode) placeStructure(); else player.interact();
});

document.getElementById('btn-open-build').addEventListener('click', () => toggleBuildMenu());
document.getElementById('cooked-meat-slot').addEventListener('click', () => player.comerkCarnita());
document.getElementById('carrot-slot').addEventListener('click', () => player.toggleEquipCarrot());

// Click en Hotbar
document.querySelectorAll('.hotbar-slot').forEach(slot => {
    slot.addEventListener('click', () => {
        const idx = parseInt(slot.getAttribute('data-slot'));
        player.selectSlot(idx);
    });
});


// === CONSTRUCCIÓN ===
const buildMenu = document.getElementById('build-menu');
let isMenuOpen = false; let buildMode = null; 

document.querySelectorAll('.build-item').forEach(item => {
    item.addEventListener('click', () => {
        buildMode = { type: item.getAttribute('data-type'), wood: parseInt(item.getAttribute('data-wood')||0), stone: parseInt(item.getAttribute('data-stone')||0), wool: parseInt(item.getAttribute('data-wool')||0) };
        toggleBuildMenu(); 
        document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected')); item.classList.add('selected');
    });
});
function toggleBuildMenu() { isMenuOpen = !isMenuOpen; if (isMenuOpen) { buildMenu.classList.remove('hidden'); cancelBuildMode(); } else buildMenu.classList.add('hidden'); }
function cancelBuildMode() { buildMode = null; document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected')); }
function placeStructure() {
    const snapSize = TILE_SIZE; const placedX = Math.floor(mouseWorldX / snapSize) * snapSize; const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;
    if (buildMode.type === 'remove') {
        const index = gameObjects.findLastIndex(o => o.x === placedX && o.y === placedY && (o.isPlayerBuilt || o.type==='cofre' || o.type==='puerta'));
        if (index > -1) {
            player.inventory.wood += 1;
            gameObjects.splice(index, 1); updateInventoryUI();
        }
        return;
    }
    if (player.inventory.wood < (buildMode.wood||0) || player.inventory.stone < (buildMode.stone||0) || (player.inventory.wool||0) < (buildMode.wool||0)) { cancelBuildMode(); return; }
    
    // Si es una herramienta, va al hotbar
    if (buildMode.type.includes('pick') || buildMode.type.includes('sword') || buildMode.type.includes('axe')) {
        let toolData = null;
        if (buildMode.type === 'wood_pick') toolData = { type: 'wood_pick', icon: '🪵🔨', durability: 30, maxDurability: 30 };
        if (buildMode.type === 'stone_pick') toolData = { type: 'stone_pick', icon: '🪨🔨', durability: 60, maxDurability: 60 };

        if (toolData) {
            // Buscar primer slot vacio (excepto el 0)
            let slot = -1;
            for(let i=1; i<5; i++) { if(!player.hotbar[i]) { slot = i; break; } }
            if (slot === -1) {
                player.messageText = "Hotbar LLENO"; player.messageTimer = 40; cancelBuildMode(); return;
            }
            player.hotbar[slot] = toolData;
            player.inventory.wood -= buildMode.wood; player.inventory.stone -= buildMode.stone;
            updateInventoryUI(); updateHotbarUI();
            player.messageText = "¡Crafteado!"; player.messageTimer = 40;
            cancelBuildMode();
            return;
        }
    }

    const newObj = { type: buildMode.type, x: placedX, y: placedY, size: snapSize, health: 10, isPlayerBuilt: true };
    if (buildMode.type === 'puerta') newObj.isOpen = false;
    
    gameObjects.push(newObj);
    player.inventory.wood -= buildMode.wood; player.inventory.stone -= buildMode.stone; player.inventory.wool -= buildMode.wool; updateInventoryUI();
}


// === SISTEMA DE COFRES ===
let currentChest = null;
const resNames = { wood: '🪵 Madera', stone: '🪨 Piedra', meat: '🥩 Cruda', cookedMeat: '🍖 Cocinada', wool: '🧶 Lana', carrot: '🥕 Zanahoria' };

function openChestUI(chestObj) {
    currentChest = chestObj;
    document.getElementById('chest-menu').classList.remove('hidden');
    renderChestUI();
}

function closeChestUI() {
    currentChest = null;
    document.getElementById('chest-menu').classList.add('hidden');
}
document.getElementById('btn-close-chest').addEventListener('click', closeChestUI);

window.transferItem = function(itemKey, direction) {
    if(direction === 'ptoC') {
        if(player.inventory[itemKey] > 0) {
            player.inventory[itemKey]--;
            currentChest.inventory[itemKey] = (currentChest.inventory[itemKey] || 0) + 1;
        }
    } else {
        if(currentChest.inventory[itemKey] > 0) {
            currentChest.inventory[itemKey]--;
            player.inventory[itemKey] = (player.inventory[itemKey] || 0) + 1;
        }
    }
    // Si metio su zanahoria y ya no le quedan, desequipar
    if(player.inventory.carrot <= 0 && player.holdingCarrot) player.toggleEquipCarrot();
    updateInventoryUI(); renderChestUI();
};

function renderChestUI() {
    if(!currentChest) return;
    const pSide = document.getElementById('chest-player-inv'); const cSide = document.getElementById('chest-box-inv');
    pSide.innerHTML = ''; cSide.innerHTML = '';
    
    Object.keys(resNames).forEach(k => {
        let pQty = player.inventory[k] || 0; let cQty = currentChest.inventory[k] || 0;
        
        if(pQty > 0) pSide.innerHTML += `<div><button onclick="transferItem('${k}', 'ptoC')" style="cursor:pointer; padding:3px 8px; font-weight:bold; background:#2ecc71; color:white; border:none; border-radius:4px; margin-right:8px;">&gt;</button> ${pQty} ${resNames[k]}</div>`;
        else pSide.innerHTML += `<div style="opacity:0.3;"><span style="display:inline-block; width:34px;"></span> 0 ${resNames[k]}</div>`;
        
        if(cQty > 0) cSide.innerHTML += `<div><button onclick="transferItem('${k}', 'Ctop')" style="cursor:pointer; padding:3px 8px; font-weight:bold; background:#e67e22; color:white; border:none; border-radius:4px; margin-right:8px;">&lt;</button> ${cQty} ${resNames[k]}</div>`;
        else cSide.innerHTML += `<div style="opacity:0.3;"><span style="display:inline-block; width:34px;"></span> 0 ${resNames[k]}</div>`;
    });
}


// === SISTEMA DE GUARDADO ===
let gameObjects = [];
function saveGame() {
    if(player.health <= 0) return; 
    const saveData = {
        player: { x: player.x, y: player.y, health: player.health, hunger: player.hunger, inventory: player.inventory, gameTime: player.gameTime, gameDay: player.gameDay },
        gameObjects: gameObjects
    };
    localStorage.setItem('survivalProgrammerSave', JSON.stringify(saveData));
}

function loadSaveOrInitWorld() {
    const saveState = localStorage.getItem('survivalProgrammerSave');
    if (saveState) {
        try {
            const data = JSON.parse(saveState); Object.assign(player, data.player); 
            player.inventory.meat = player.inventory.meat || 0; player.inventory.cookedMeat = player.inventory.cookedMeat || 0;
            player.inventory.wool = player.inventory.wool || 0; player.inventory.carrot = player.inventory.carrot || 0;
            player.gameTime = data.player.gameTime ?? 8; player.gameDay = data.player.gameDay ?? 1;
            player.hotbar = data.player.hotbar || [ { type: 'hand', icon: '🖐️', durability: Infinity, maxDurability: Infinity }, null, null, null, null ];
            gameObjects = data.gameObjects;
            
            updateInventoryUI(); updateHotbarUI(); return;
        } catch(e) { console.error("Save corrupt."); }
    }
    
    // Mundo Nuevo
    for(let i=0; i<400; i++) gameObjects.push({ type: 'tree', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 70+Math.random()*30, health: 4 });
    for(let i=0; i<200; i++) gameObjects.push({ type: 'rock', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 40+Math.random()*20, health: 6 });
    for(let i=0; i<50; i++) gameObjects.push({ type: 'pig', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0 });
    for(let i=0; i<30; i++) gameObjects.push({ type: 'sheep', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 35, health: 4, walkTimer: 0, destX: 0, destY: 0 });
    // Cofre Inicial al ladito de ti
    gameObjects.push({ type: 'cofre', x: player.x + 80, y: player.y, size: 40, health: 15, inventory: { wood: 50, stone: 20, meat: 0, cookedMeat: 5, wool: 0, carrot: 10 } });
    updateHotbarUI();
}
loadSaveOrInitWorld();
setInterval(saveGame, 5000);

function hitObject(idx) {
    const obj = gameObjects[idx];
    const tool = player.hotbar[player.selectedSlot];
    
    let damage = 1;

    // Bonos por herramienta
    if (tool && tool.type === 'wood_pick' && obj.type === 'rock') damage = 2;
    if (tool && tool.type === 'stone_pick' && obj.type === 'rock') damage = 4;
    if (tool && (tool.type === 'iron_sword' || tool.type === 'iron_axe') && obj.type === 'tree') damage = 5;
    if (tool && tool.type === 'iron_sword' && obj.type === 'zombie') damage = 10;

    obj.health -= damage;
    obj.hitTimer = 10;
    player.hunger -= 0.5;

    // Desgaste de herramienta
    if (tool && tool.durability !== Infinity) {
        tool.durability--;
        if (tool.durability <= 0) {
            player.hotbar[player.selectedSlot] = null;
            player.messageText = "¡Herramienta ROTA! 🛑";
            player.messageTimer = 50;
        }
        updateHotbarUI();
    }
    
    if(obj.health <= 0) {
        if(obj.type === 'tree') player.inventory.wood += Math.floor(Math.random() * 3) + 2;
        if(obj.type === 'rock') player.inventory.stone += Math.floor(Math.random() * 2) + 1;
        if(obj.type === 'muro') player.inventory.wood += 1;
        if(obj.type === 'muro_piedra') player.inventory.stone += 1;
        if(obj.type === 'puerta') player.inventory.wood += 2;
        if(obj.type === 'cofre') player.inventory.wood += 1;

        if(obj.type === 'zombie') {
            player.messageText = "¡Zombi exterminado!";
            player.messageTimer = 30;
        }

        if(obj.type === 'pig') {
            player.inventory.meat++; player.messageText = "🥩 ¡Lograste cazar!"; player.messageTimer = 40;
            setTimeout(() => { gameObjects.push({ type: 'pig', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0 }); }, 30000);
        }
        if(obj.type === 'sheep') {
            player.inventory.wool++; player.inventory.meat++; player.messageText = "🧶 Lana"; player.messageTimer = 40;
            setTimeout(() => { gameObjects.push({ type: 'sheep', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 35, health: 4, walkTimer: 0, destX: 0, destY: 0 }); }, 45000);
        }
        gameObjects.splice(idx, 1); updateInventoryUI();
    }
}

function updateHotbarUI() {
    const slots = document.querySelectorAll('.hotbar-slot');
    slots.forEach((s, i) => {
        const item = player.hotbar[i];
        const iconDiv = s.querySelector('.slot-icon');
        const durFill = s.querySelector('.durability-fill');
        
        if (item) {
            iconDiv.innerText = item.icon;
            s.setAttribute('data-has-tool', 'true');
            if (item.durability !== Infinity) {
                const pct = (item.durability / item.maxDurability) * 100;
                durFill.style.width = pct + '%';
                // Cambiar color segun durabilidad
                if (pct < 25) durFill.style.background = '#e74c3c';
                else if (pct < 50) durFill.style.background = '#f39c12';
                else durFill.style.background = '#2ecc71';
            } else {
                s.setAttribute('data-has-tool', 'false');
            }
        } else {
            iconDiv.innerText = '';
            s.setAttribute('data-has-tool', 'false');
        }
    });
}


function updateInventoryUI() {
    document.getElementById('wood-count').innerText = player.inventory.wood; document.getElementById('stone-count').innerText = player.inventory.stone;
    if(document.getElementById('meat-count')) {
        document.getElementById('wool-count').innerText = player.inventory.wool || 0;
        document.getElementById('meat-count').innerText = player.inventory.meat;
        document.getElementById('cooked-count').innerText = player.inventory.cookedMeat;
        document.getElementById('carrot-count').innerText = player.inventory.carrot || 0;
    }
}

function updateClockUI() {
    let rawHours = Math.floor(player.gameTime); let rawMins = Math.floor((player.gameTime - rawHours) * 60);
    let ampm = rawHours >= 12 ? 'PM' : 'AM'; let h = rawHours % 12; if (h === 0) h = 12;
    h = h.toString().padStart(2, '0'); let m = rawMins.toString().padStart(2, '0');
    document.getElementById('game-clock').innerText = `${h}:${m} ${ampm}`;
    document.getElementById('day-counter').innerText = `Día ${player.gameDay}`;
}

setInterval(() => {
    if(player.isSleeping) return; 

    player.gameTime += 0.15; 
    if (player.gameTime >= 24) { player.gameTime -= 24; player.gameDay++; }
    updateClockUI();

    // Spawn de Zombies en la noche (19:00 a 05:00)
    if(player.gameTime > 19 || player.gameTime < 5) {
        if(Math.random() < 0.25) { // Probabilidad de spawn
            const angle = Math.random() * Math.PI * 2;
            const dist = 500;
            const sx = player.x + Math.cos(angle) * dist;
            const sy = player.y + Math.sin(angle) * dist;
            if(sx > 0 && sx < WORLD_SIZE && sy > 0 && sy < WORLD_SIZE) {
                gameObjects.push({ type: 'zombie', x: sx, y: sy, size: 40, health: 4, hitTimer: 0 });
            }
        }
    }

    // Quemar zombies al amanecer
    if(player.gameTime >= 6 && player.gameTime < 18) {
        for(let i = gameObjects.length-1; i >= 0; i--) {
            if(gameObjects[i].type === 'zombie') {
                gameObjects[i].health -= 0.5;
                gameObjects[i].hitTimer = 10;
                if(gameObjects[i].health <= 0) gameObjects.splice(i, 1);
            }
        }
    }

    player.hunger = Math.max(0, player.hunger - 0.2);
    if(player.hunger === 0) player.health = Math.max(0, player.health - 2); 
    
    document.getElementById('hunger-bar').style.width = player.hunger + '%';
    document.getElementById('health-bar').style.width = player.health + '%';
    
    if(player.health <= 0) {
        // En lugar de borrar todo, vamos a "desmayarnos" y despertar en el centro al dia siguiente
        player.health = 100;
        player.hunger = 80;
        player.x = WORLD_SIZE / 2;
        player.y = WORLD_SIZE / 2;
        player.gameDay++;
        player.gameTime = 8; // Despertamos tarde
        
        player.messageText = "¡Lograste sobrevivir de milagro!";
        player.messageTimer = 100;
        
        saveGame();
        updateClockUI();
        document.getElementById('health-bar').style.width = '100%';
        alert("¡Has caído en combate! Pero lograste arrastrarte de vuelta a casa... (No perdiste tus cosas 🛡️)");
    }
}, 2000);

// === RENDER ===
function drawObject(ctx, obj, camX, camY) {
   if(obj.x + obj.size < camX || obj.x > camX + cw || obj.y + obj.size < camY || obj.y > camY + ch) return;
   const rx = obj.x - camX; const ry = obj.y - camY;
   
   ctx.save();
   if (obj.type !== 'piso') { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(rx + obj.size/2, ry + obj.size - 5, obj.size/2, obj.size/4, 0, 0, Math.PI*2); ctx.fill(); }
   if(obj.hitTimer && obj.hitTimer > 0) { ctx.translate(rx + obj.size/2, ry + obj.size/2); ctx.rotate(Math.sin(obj.hitTimer) * 0.1); ctx.translate(-(rx + obj.size/2), -(ry + obj.size/2)); obj.hitTimer--; }

   if(obj.type === 'tree') {
       ctx.fillStyle = '#6d4c41'; ctx.fillRect(rx + obj.size*0.4, ry + obj.size*0.6, obj.size*0.2, obj.size*0.4);
       ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(rx + obj.size/2, ry + obj.size*0.4, obj.size/2, 0, Math.PI*2); ctx.fill();
       ctx.fillStyle = '#388e3c'; ctx.beginPath(); ctx.arc(rx + obj.size/2 - 5, ry + obj.size*0.3, obj.size/2.5, 0, Math.PI*2); ctx.fill();
   } 
   else if (obj.type === 'rock') {
       ctx.fillStyle = '#7f8c8d'; ctx.beginPath(); ctx.moveTo(rx, ry + obj.size); ctx.lineTo(rx + obj.size*0.3, ry + obj.size*0.2); ctx.lineTo(rx + obj.size*0.7, ry + obj.size*0.1); ctx.lineTo(rx + obj.size, ry + obj.size*0.8); ctx.closePath(); ctx.fill();
       ctx.fillStyle = '#95a5a6'; ctx.beginPath(); ctx.moveTo(rx + obj.size*0.2, ry + obj.size*0.8); ctx.lineTo(rx + obj.size*0.4, ry + obj.size*0.3); ctx.lineTo(rx + obj.size*0.6, ry + obj.size*0.4); ctx.closePath(); ctx.fill();
   } 
   else if (obj.type === 'pig' || obj.type === 'sheep' || obj.type === 'zombie') {
       let px = obj.destX - obj.x; let py = obj.destY - obj.y; let length = Math.hypot(px, py);
       let distPlayer = Math.hypot(player.x - obj.x, player.y - obj.y);
       let speed = 0;
       
       if (obj.type === 'zombie') {
           // Seguir al jugador con fuerza
           const dx = (player.x + player.width/2) - (obj.x + obj.size/2);
           const dy = (player.y + player.height/2) - (obj.y + obj.size/2);
           const dist = Math.hypot(dx, dy);
           
           if (dist > 10) { // Solo si no esta encima
               px = dx;
               py = dy;
               length = dist;
               speed = 2.5; // Mas rapido para que se note
           }
           
           // Dano al jugador por contacto
           if (dist < 30 && (!player.hitCooldown || player.hitCooldown <= 0)) {
               player.health -= 15;
               player.hitCooldown = 25; // Medio segundo de invulnerabilidad
               player.messageText = "¡Me atacaron! 🧟";
               player.messageTimer = 30;
               // Update UI rapido para que se vea el bajon
               document.getElementById('health-bar').style.width = player.health + '%';
           }
           if (player.hitCooldown > 0) player.hitCooldown--;
       }
       else if(obj.type === 'pig' && player.holdingCarrot && distPlayer < 350) {
          // Zanahoria attraction override
          px = player.x - obj.x; py = player.y - obj.y; length = Math.hypot(px, py); speed = 1.0; 
          // Ojos/Corazones de amor si te persiguen
          if(Math.random() < 0.1) { ctx.font='16px Inter'; ctx.fillText('❤️', rx+obj.size/2, ry-10); }
       } else if(distPlayer < 100 && obj.type === 'pig') {
          px = obj.x - player.x; py = obj.y - player.y; length = Math.hypot(px, py); speed = 1.4;
       } else if(distPlayer < 80 && obj.type === 'sheep') {
          px = obj.x - player.x; py = obj.y - player.y; length = Math.hypot(px, py); speed = 0.9; 
       } else if (length > 5) {
          speed = 0.3; 
       }

       if (speed > 0 && length > 0) {
           const nextX = obj.x + (px/length) * speed; const nextY = obj.y + (py/length) * speed;
           if (!isColliding(nextX, obj.y, obj.size, obj.size*0.8, obj.type==='zombie')) obj.x = nextX;
           else if (obj.type !== 'zombie') { obj.walkTimer = 0; obj.destX = obj.x + (Math.random() - 0.5) * 200; }
           
           if (!isColliding(obj.x, nextY, obj.size, obj.size*0.8, obj.type==='zombie')) obj.y = nextY;
           else if (obj.type !== 'zombie') { obj.walkTimer = 0; obj.destY = obj.y + (Math.random() - 0.5) * 200; }
       }

       if (obj.type !== 'zombie') {
           obj.walkTimer--;
           if (obj.walkTimer <= 0) { obj.destX = Math.max(0, Math.min(obj.x + (Math.random() - 0.5) * 400, WORLD_SIZE-obj.size)); obj.destY = Math.max(0, Math.min(obj.y + (Math.random() - 0.5) * 400, WORLD_SIZE-obj.size)); obj.walkTimer = 90 + Math.random() * 150; }
       }

       if (!obj.hitTimer || obj.hitTimer <= 0) { for(let trap of gameObjects) { if(trap.type === 'trampa' && Math.hypot((obj.x+obj.size/2) - (trap.x+trap.size/2), (obj.y+obj.size/2) - (trap.y+trap.size/2)) < trap.size/2) { hitObject(gameObjects.indexOf(obj)); break; } } }

       const isMovingRight = px > 0;
       
       if (obj.type === 'pig') {
           ctx.fillStyle = '#ff9ff3'; ctx.beginPath(); ctx.roundRect(rx, ry, obj.size, obj.size*0.8, 8); ctx.fill(); 
           ctx.fillStyle = '#f368e0'; 
           if(isMovingRight) { ctx.fillRect(rx + obj.size - 8, ry + obj.size*0.3, 10, 12); ctx.fillStyle = '#222'; ctx.fillRect(rx + obj.size - 10, ry + 5, 4, 4); } 
           else { ctx.fillRect(rx - 2, ry + obj.size*0.3, 10, 12); ctx.fillStyle = '#222'; ctx.fillRect(rx + 6, ry + 5, 4, 4); }
       } else if (obj.type === 'zombie') {
           // Zombie: Verde podrido con ojos rojos
           ctx.fillStyle = '#27ae60'; ctx.beginPath(); ctx.roundRect(rx, ry, obj.size, obj.size*0.9, 4); ctx.fill(); 
           ctx.fillStyle = '#1e8449'; ctx.fillRect(rx, ry + obj.size*0.3, obj.size, 10); // Ropa rota
           ctx.fillStyle = '#ff0000'; ctx.fillRect(rx + (isMovingRight?25:5), ry + 8, 8, 8); // Ojos rojos
           if (player.gameTime >= 6 && player.gameTime < 18) {
               // Efecto quemado
               ctx.fillStyle = '#f39c12'; ctx.font='20px Inter'; ctx.fillText('🔥', rx+obj.size/2-10, ry-5);
           }
       } else {
           ctx.fillStyle = '#ecf0f1'; ctx.beginPath(); ctx.roundRect(rx, ry, obj.size, obj.size*0.8, 12); ctx.fill(); 
           ctx.fillStyle = '#bdc3c7'; ctx.beginPath(); ctx.arc(rx+obj.size/2, ry+obj.size*0.4, obj.size*0.4, 0, Math.PI*2); ctx.fill(); 
           ctx.fillStyle = '#2c3e50'; 
           if(isMovingRight) { ctx.fillRect(rx + obj.size - 5, ry + obj.size*0.2, 12, 12); ctx.fillStyle = 'white'; ctx.fillRect(rx + obj.size - 2, ry + 5, 4, 4); } 
           else { ctx.fillRect(rx - 7, ry + obj.size*0.2, 12, 12); ctx.fillStyle = 'white'; ctx.fillRect(rx - 2, ry + 5, 4, 4); }
       }
   }
   else if (obj.type === 'cofre') {
        ctx.fillStyle = '#e67e22'; ctx.beginPath(); ctx.roundRect(rx, ry+10, obj.size, obj.size-10, 4); ctx.fill();
        ctx.fillStyle = '#d35400'; ctx.fillRect(rx, ry+10, obj.size, 10);
        ctx.fillStyle = '#bdc3c7'; ctx.fillRect(rx+obj.size/2 - 4, ry+15, 8, 8); // Cerradura
   }
   else if (obj.type === 'muro') { ctx.fillStyle = '#8d6e63'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 4; ctx.strokeRect(rx, ry, obj.size, obj.size); } 
   else if (obj.type === 'muro_piedra') { ctx.fillStyle = '#546e7a'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#37474f'; ctx.lineWidth = 4; ctx.strokeRect(rx, ry, obj.size, obj.size); } 
   else if (obj.type === 'puerta') {
        ctx.fillStyle = '#5d4037'; ctx.fillRect(rx, ry, obj.size, obj.size);
        if(!obj.isOpen) {
            ctx.fillStyle = '#3e2723'; ctx.fillRect(rx + 5, ry + 5, obj.size-10, obj.size-10);
            ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(rx + (obj.size-15), ry + obj.size/2, 4, 0, Math.PI*2); ctx.fill(); // Pomo
        } else {
            ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 2; ctx.strokeRect(rx, ry, obj.size, obj.size);
            ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(rx+5, ry+5, obj.size-10, obj.size-10); // Hueco
        }
   }
   else if (obj.type === 'piso') { ctx.fillStyle = '#a1887f'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.strokeRect(rx, ry, obj.size, obj.size); } 
   else if (obj.type === 'trampa') {
        ctx.fillStyle = '#795548'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#3e2723'; ctx.strokeRect(rx, ry, obj.size, obj.size);
        ctx.fillStyle = '#9e9e9e'; 
        ctx.beginPath(); ctx.moveTo(rx+10, ry+obj.size-5); ctx.lineTo(rx+15, ry+10); ctx.lineTo(rx+20, ry+obj.size-5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(rx+25, ry+obj.size-5); ctx.lineTo(rx+30, ry+10); ctx.lineTo(rx+35, ry+obj.size-5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(rx+40, ry+obj.size-5); ctx.lineTo(rx+45, ry+10); ctx.lineTo(rx+50, ry+obj.size-5); ctx.fill();
   }
   else if (obj.type === 'fogata') {
        ctx.fillStyle = '#5d4037'; ctx.fillRect(rx + 15, ry + 40, 30, 10); ctx.fillRect(rx + 25, ry + 35, 10, 20);
        const flicker = Math.sin(Date.now() / 100) * 5;
        ctx.fillStyle = '#ff9800'; ctx.beginPath(); ctx.moveTo(rx + 30, ry + 15 + flicker); ctx.lineTo(rx + 15, ry + 40); ctx.lineTo(rx + 45, ry + 40); ctx.fill();
        ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.moveTo(rx + 30, ry + 25 + flicker); ctx.lineTo(rx + 20, ry + 40); ctx.lineTo(rx + 40, ry + 40); ctx.fill();
   }
   else if (obj.type === 'cama') {
        ctx.fillStyle = '#8d6e63'; ctx.fillRect(rx+5, ry+10, obj.size-10, obj.size-20); 
        ctx.fillStyle = '#e74c3c'; ctx.fillRect(rx+10, ry+15, obj.size-20, obj.size-30); 
        ctx.fillStyle = '#ecf0f1'; ctx.fillRect(rx+10, ry+15, 15, obj.size-30); 
   }
   ctx.restore();
}

function drawBackground(camX, camY) {
    ctx.fillStyle = '#689f38'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(0,0,0,0.05)'; ctx.lineWidth = 2;
    const startX = -(camX % TILE_SIZE); const startY = -(camY % TILE_SIZE);
    ctx.beginPath();
    for(let x=startX; x<cw; x+=TILE_SIZE) { ctx.moveTo(Math.floor(x), 0); ctx.lineTo(Math.floor(x), ch); }
    for(let y=startY; y<ch; y+=TILE_SIZE) { ctx.moveTo(0, Math.floor(y)); ctx.lineTo(cw, Math.floor(y)); }
    ctx.stroke(); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 10; ctx.strokeRect(-camX, -camY, WORLD_SIZE, WORLD_SIZE);
}

function gameLoop(timestamp) {
  player.update();
  let camX = player.x - cw / 2 + player.width / 2; let camY = player.y - ch / 2 + player.height / 2;
  
  ctx.clearRect(0, 0, cw, ch); drawBackground(camX, camY);
  
  const floors = gameObjects.filter(o => o.type === 'piso'); for(let fl of floors) drawObject(ctx, fl, camX, camY);

  const normalObjects = gameObjects.filter(o => o.type !== 'piso'); const renderables = [...normalObjects, {type: 'player', ...player}];
  renderables.sort((a, b) => (a.y + (a.size||a.height)) - (b.y + (b.size||b.height)));
  
  for(let res of renderables) {
      if(res.type === 'player') player.draw(ctx, camX, camY); else drawObject(ctx, res, camX, camY);
  }

  // DÍA Y NOCHE
  let darkness = 0;
  if(player.gameTime > 18) darkness = Math.min(0.9, (player.gameTime - 18) * 0.3); else if(player.gameTime < 6) darkness = Math.min(0.9, (6 - player.gameTime) * 0.3); else if(player.gameTime < 7) darkness = Math.max(0, 0.9 - ((player.gameTime - 6) * 0.9)); 

  if (darkness > 0 || player.isSleeping) {
      if (!window.lightCanvas) { window.lightCanvas = document.createElement('canvas'); window.lightCtx = window.lightCanvas.getContext('2d'); }
      if (window.lightCanvas.width !== cw || window.lightCanvas.height !== ch) { window.lightCanvas.width = cw; window.lightCanvas.height = ch; }
      const lCtx = window.lightCtx; lCtx.clearRect(0, 0, cw, ch); lCtx.globalCompositeOperation = 'source-over';
      
      if(player.isSleeping) {
          lCtx.fillStyle = `rgba(0, 0, 0, 1)`; player.sleepTimer--;
          if(player.sleepTimer <= 0) {
              player.isSleeping = false; player.gameTime = 6; player.gameDay++; player.health = 100; player.hunger = 100; updateClockUI(); saveGame();
          }
      } else { lCtx.fillStyle = `rgba(5, 5, 20, ${darkness})`; }
      lCtx.fillRect(0, 0, cw, ch);

      if(!player.isSleeping) {
          lCtx.globalCompositeOperation = 'destination-out';
          const px = player.x - camX + player.width/2; const py = player.y - camY + player.height/2;
          const gradPlayer = lCtx.createRadialGradient(px, py, 0, px, py, 180);
          gradPlayer.addColorStop(0, `rgba(255,255,255, 1)`); gradPlayer.addColorStop(1, `rgba(255,255,255, 0)`);
          lCtx.fillStyle = gradPlayer; lCtx.beginPath(); lCtx.arc(px, py, 180, 0, Math.PI*2); lCtx.fill();

          for(let obj of gameObjects) {
              if (obj.type === 'fogata') {
                  const flicker = Math.sin(Date.now()/150) * 15; const fx = obj.x - camX + obj.size/2; const fy = obj.y - camY + obj.size/2;
                  const gradFire = lCtx.createRadialGradient(fx, fy, 0, fx, fy, 300+flicker);
                  gradFire.addColorStop(0, `rgba(255,255,255, 1)`); gradFire.addColorStop(1, `rgba(255,255,255, 0)`);
                  lCtx.fillStyle = gradFire; lCtx.beginPath(); lCtx.arc(fx, fy, 300+flicker, 0, Math.PI*2); lCtx.fill();
              }
          }
      }

      ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(window.lightCanvas, 0, 0);
      if(player.isSleeping) { ctx.fillStyle = 'white'; ctx.font = 'bold 40px Inter'; ctx.textAlign = 'center'; ctx.fillText("Durmiendo... 💤", cw/2, ch/2); }
      ctx.restore();
  }

  // GHOST DE CONSTRUCCIÓN
  if (buildMode && !isMenuOpen && !currentChest) {
      const snapSize = TILE_SIZE; const placedX = Math.floor(mouseWorldX / snapSize) * snapSize; const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;
      ctx.save(); ctx.globalAlpha = 0.5;
      if (buildMode.type === 'remove') {
          ctx.fillStyle = '#ff4757'; ctx.fillRect(placedX - camX, placedY - camY, snapSize, snapSize); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath();
          ctx.moveTo(placedX - camX + 15, placedY - camY + 15); ctx.lineTo(placedX - camX + snapSize - 15, placedY - camY + snapSize - 15);
          ctx.moveTo(placedX - camX + snapSize - 15, placedY - camY + 15); ctx.lineTo(placedX - camX + 15, placedY - camY + snapSize - 15); ctx.stroke();
      } else {
          if (player.inventory.wood >= buildMode.wood && player.inventory.stone >= buildMode.stone && (player.inventory.wool||0) >= (buildMode.wool||0)) ctx.fillStyle = '#00ffaa'; 
          else ctx.fillStyle = '#ff4757'; 
          ctx.fillRect(placedX - camX, placedY - camY, snapSize, snapSize);
      }
      ctx.restore();
  }
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);
