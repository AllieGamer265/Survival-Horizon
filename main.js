/**
 * SURVIVAL HORIZON - METAL AGE UPDATE
 * Hierro, Fraguas y Espadas
 */

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

let cw, ch;
function resize() {
  cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = cw; canvas.height = ch;
}
window.addEventListener('resize', resize);
resize();

// === MAPA Y MUNDO ===
const WORLD_SIZE = 3000;
const TILE_SIZE = 60; 

let mouseWorldX = 0;
let mouseWorldY = 0;

// === COLISIONES GLOBALES ===
function isColliding(nextX, nextY, w, h, isZombie = false) {
    for(let obj of gameObjects) {
      if (obj.type === 'piso' || obj.type === 'pig' || obj.type === 'sheep' || obj.type === 'trampa' || obj.type === 'zombie') continue; 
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
  inventory: { wood: 0, stone: 0, meat: 0, cookedMeat: 0, wool: 0, carrot: 0, iron: 0, ironBar: 0 },
  actionTimer: 0, messageTimer: 0, messageText: "",
  isSleeping: false, sleepTimer: 0, holdingCarrot: false,
  hasSword: false, // ¡NUEVO!
  
  update() {
    if (isMenuOpen || currentChest || this.isSleeping) return;
    let dx = 0, dy = 0;
    if (keys['w'] || keys['ArrowUp']) dy -= 1;
    if (keys['s'] || keys['ArrowDown']) dy += 1;
    if (keys['a'] || keys['ArrowLeft']) dx -= 1;
    if (keys['d'] || keys['ArrowRight']) dx += 1;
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

    // Arma (Mano)
    if(this.actionTimer > 0) {
        ctx.save();
        ctx.translate(rx + this.width, ry + this.height/2);
        const swing = Math.sin((this.actionTimer / 15) * Math.PI) * 1.5; ctx.rotate(swing);

        if(this.hasSword) {
            // ESPADA DE HIERRO BRILLANTE
            ctx.fillStyle = '#95a5a6'; ctx.fillRect(0, -25, 8, 50); 
            ctx.fillStyle = '#ecf0f1'; ctx.fillRect(-2, -25, 12, 5); 
            ctx.fillStyle = '#2c3e50'; ctx.fillRect(-4, 15, 16, 6); 
        } else {
            // Herramienta basica
            ctx.fillStyle = '#7f8c8d'; ctx.fillRect(0, -15, 6, 30); 
            ctx.fillStyle = '#ecf0f1'; ctx.fillRect(-5, -15, 16, 8); 
        }
        ctx.restore();
    } else if (this.holdingCarrot) {
        ctx.font = '24px Inter'; ctx.fillText('🥕', rx + this.width, ry + this.height/2 + 5);
    }

    if(this.messageTimer > 0) {
        ctx.fillStyle = '#f1c40f'; ctx.font = 'bold 16px Inter'; ctx.textAlign = 'center';
        ctx.fillText(this.messageText, rx + this.width/2, ry - 10 - (30 - this.messageTimer)); 
    }
  },

  interact() {
     if(this.actionTimer > 0 || this.isSleeping) return;
     this.actionTimer = 15;
     const center = {x: this.x + this.width/2, y: this.y + this.height/2};
     let nearest = null; let minDist = Infinity;
     for(let [i, obj] of gameObjects.entries()) {
         if(obj.type === 'piso' || obj.type === 'trampa') continue;
         const objCenter = {x: obj.x + obj.size/2, y: obj.y + obj.size/2};
         const dist = Math.hypot(center.x - objCenter.x, center.y - objCenter.y);
         if(dist < 90 && dist < minDist) { minDist = dist; nearest = {idx: i, obj}; }
     }
     if(nearest) {
         const target = nearest.obj;
         if (target.type === 'forge') {
             if (this.inventory.iron > 0) {
                 this.inventory.iron--; this.inventory.ironBar++; target.hitTimer = 15;
                 this.messageText = "¡Lingote fundido! 🥈"; this.messageTimer = 40; updateInventoryUI();
             } else { this.messageText = "Necesitas Mineral de Hierro 🌑"; this.messageTimer = 40; }
             return;
         }
         if (target.type === 'fogata') {
             if (this.inventory.meat > 0) {
                 this.inventory.meat--; this.inventory.cookedMeat++; target.hitTimer = 15; 
                 this.messageText = "¡Carne Cocinada!"; this.messageTimer = 40; updateInventoryUI();
             } else { this.messageText = "Necesitas Carne Cruda"; this.messageTimer = 40; }
             return; 
         }
         if (target.type === 'puerta') { target.isOpen = !target.isOpen; return; }
         if (target.type === 'cofre') { openChestUI(target); return; }
         if (target.type === 'cama') {
             if (this.gameTime > 18 || this.gameTime < 5) { this.isSleeping = true; this.sleepTimer = 60; this.messageText = "Zzz..."; this.messageTimer = 100; } 
             else { this.messageText = "Solo en la noche"; this.messageTimer = 60; }
             return;
         }
         hitObject(nearest.idx);
     }
  }
};

// === INPUTS ===
const keys = {};
window.addEventListener('keydown', e => {
    if(e.target.tagName === 'INPUT' || e.repeat) return;
    keys[e.code] = true; keys[e.key.toLowerCase()] = true; 
    if(e.code === 'Space' && !isMenuOpen && !buildMode && !currentChest) player.interact();
    if(e.key.toLowerCase() === 'b' && !currentChest) toggleBuildMenu();
    if(e.key.toLowerCase() === 'e' && !currentChest) player.comerkCarnita();
    if(e.key.toLowerCase() === 'c' && !currentChest) player.toggleEquipCarrot();
    if(e.code === 'Escape') { if(currentChest) closeChestUI(); else if (buildMode) cancelBuildMode(); else if (isMenuOpen) toggleBuildMenu(); }
});
window.addEventListener('keyup', e => { keys[e.code] = false; keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', e => { 
    let camX = player.x - cw / 2 + player.width / 2; let camY = player.y - ch / 2 + player.height / 2;
    mouseWorldX = (e.clientX - canvas.getBoundingClientRect().left) + camX; mouseWorldY = (e.clientY - canvas.getBoundingClientRect().top) + camY; 
});
canvas.addEventListener('mousedown', e => { if (isMenuOpen || currentChest) return; if (buildMode) placeStructure(); else player.interact(); });


// === CONSTRUCCIÓN ===
const buildMenu = document.getElementById('build-menu');
let isMenuOpen = false; let buildMode = null; 
document.querySelectorAll('.build-item').forEach(item => {
    item.addEventListener('click', () => {
        buildMode = { type: item.getAttribute('data-type'), wood: parseInt(item.getAttribute('data-wood')||0), stone: parseInt(item.getAttribute('data-stone')||0), wool: parseInt(item.getAttribute('data-wool')||0), ironBar: parseInt(item.getAttribute('data-ironBar')||0) };
        toggleBuildMenu(); 
        document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected')); item.classList.add('selected');
    });
});
function toggleBuildMenu() { isMenuOpen = !isMenuOpen; if (isMenuOpen) buildMenu.classList.remove('hidden'); else buildMenu.classList.add('hidden'); }
function cancelBuildMode() { buildMode = null; document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected')); }

function placeStructure() {
    const snapSize = TILE_SIZE; const placedX = Math.floor(mouseWorldX / snapSize) * snapSize; const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;
    if (buildMode.type === 'remove') {
        const index = gameObjects.findLastIndex(o => o.x === placedX && o.y === placedY && (o.isPlayerBuilt || o.type==='cofre' || o.type==='puerta' || o.type==='forge'));
        if (index > -1) { gameObjects.splice(index, 1); updateInventoryUI(); }
        return;
    }
    // Especial: Espada de hierro (Es un upgrade, no una mesa)
    if (buildMode.type === 'sword') {
        if (player.inventory.wood >= buildMode.wood && player.inventory.ironBar >= buildMode.ironBar) {
            player.inventory.wood -= buildMode.wood; player.inventory.ironBar -= buildMode.ironBar;
            player.hasSword = true; player.messageText = "¡Espada Forjada! ⚔️"; player.messageTimer = 60;
            updateInventoryUI(); cancelBuildMode(); return;
        }
    }
    
    if (player.inventory.wood < buildMode.wood || player.inventory.stone < buildMode.stone || player.inventory.wool < buildMode.wool || (player.inventory.ironBar||0) < (buildMode.ironBar||0)) return;
    const newObj = { type: buildMode.type, x: placedX, y: placedY, size: snapSize, health: 12, isPlayerBuilt: true };
    if (buildMode.type === 'puerta') newObj.isOpen = false;
    gameObjects.push(newObj);
    player.inventory.wood -= buildMode.wood; player.inventory.stone -= buildMode.stone; player.inventory.wool -= buildMode.wool; updateInventoryUI();
}

// === COFRES ===
let currentChest = null;
const resNames = { wood: '🪵 Madera', stone: '🪨 Piedras', iron: '🌑 Mineral', ironBar: '🥈 Lingote', meat: '🥩 Cruda', cookedMeat: '🍖 Cocinada', wool: '🧶 Lana', carrot: '🥕 Zanahoria' };
function openChestUI(chestObj) { currentChest = chestObj; document.getElementById('chest-menu').classList.remove('hidden'); renderChestUI(); }
function closeChestUI() { currentChest = null; document.getElementById('chest-menu').classList.add('hidden'); }
window.transferItem = function(itemKey, direction) {
    if(direction === 'ptoC') { if(player.inventory[itemKey] > 0) { player.inventory[itemKey]--; currentChest.inventory[itemKey] = (currentChest.inventory[itemKey] || 0) + 1; } } 
    else { if(currentChest.inventory[itemKey] > 0) { currentChest.inventory[itemKey]--; player.inventory[itemKey] = (player.inventory[itemKey] || 0) + 1; } }
    updateInventoryUI(); renderChestUI();
};
function renderChestUI() {
    if(!currentChest) return;
    const pSide = document.getElementById('chest-player-inv'); const cSide = document.getElementById('chest-box-inv');
    pSide.innerHTML = ''; cSide.innerHTML = '';
    Object.keys(resNames).forEach(k => {
        let pQty = player.inventory[k] || 0; let cQty = currentChest.inventory[k] || 0;
        if(pQty > 0) pSide.innerHTML += `<div><button onclick="transferItem('${k}', 'ptoC')" style="cursor:pointer; padding:2px 6px; background:#2ecc71; color:white; border:none; border-radius:4px;">&gt;</button> ${pQty} ${resNames[k]}</div>`;
        if(cQty > 0) cSide.innerHTML += `<div><button onclick="transferItem('${k}', 'Ctop')" style="cursor:pointer; padding:2px 6px; background:#e67e22; color:white; border:none; border-radius:4px;">&lt;</button> ${cQty} ${resNames[k]}</div>`;
    });
}


// === MUNDO Y GUARDADO ===
let gameObjects = [];
function saveGame() {
    if(player.health <= 0) return; 
    const saveData = { player, gameObjects };
    localStorage.setItem('survivalProgrammerSave', JSON.stringify(saveData));
}
function loadSaveOrInitWorld() {
    const saveState = localStorage.getItem('survivalProgrammerSave');
    if (saveState) {
        try {
            const data = JSON.parse(saveState); Object.assign(player, data.player); gameObjects = data.gameObjects;
            player.inventory.iron = player.inventory.iron || 0;
            player.inventory.ironBar = player.inventory.ironBar || 0;
            updateInventoryUI(); return;
        } catch(e) { console.error("Corrupt."); }
    }
    // Generar
    for(let i=0; i<400; i++) gameObjects.push({ type: 'tree', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 70+Math.random()*30, health: 4 });
    for(let i=0; i<150; i++) gameObjects.push({ type: 'rock', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 40+Math.random()*20, health: 6 });
    for(let i=0; i<60; i++) gameObjects.push({ type: 'ironRock', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 45+Math.random()*15, health: 10 }); // HIERRO
    for(let i=0; i<50; i++) gameObjects.push({ type: 'pig', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0 });
    for(let i=0; i<30; i++) gameObjects.push({ type: 'sheep', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 35, health: 4, walkTimer: 0, destX: 0, destY: 0 });
    gameObjects.push({ type: 'cofre', x: player.x + 80, y: player.y, size: 40, health: 15, inventory: { wood: 50, stone: 20, iron: 5, cookedMeat: 5, carrot: 10, ironBar: 0, wool: 0, meat: 0 } });
}
loadSaveOrInitWorld();
setInterval(saveGame, 5000);

function hitObject(idx) {
    const obj = gameObjects[idx];
    const dmg = player.hasSword ? 3 : 1;
    obj.health -= dmg; obj.hitTimer = 10; player.hunger -= 0.5;
    
    if(obj.health <= 0) {
        if(obj.type === 'tree') player.inventory.wood += 3;
        if(obj.type === 'rock') player.inventory.stone += 2;
        if(obj.type === 'ironRock') player.inventory.iron += Math.floor(Math.random()*2)+2;
        if(obj.type === 'pig') player.inventory.meat++;
        if(obj.type === 'sheep') { player.inventory.wool++; player.inventory.meat++; }
        gameObjects.splice(idx, 1); updateInventoryUI();
    }
}
function updateInventoryUI() {
    document.getElementById('wood-count').innerText = player.inventory.wood; document.getElementById('stone-count').innerText = player.inventory.stone;
    document.getElementById('iron-count').innerText = player.inventory.iron; document.getElementById('ironBar-count').innerText = player.inventory.ironBar;
    document.getElementById('wool-count').innerText = player.inventory.wool || 0; document.getElementById('meat-count').innerText = player.inventory.meat;
    document.getElementById('cooked-count').innerText = player.inventory.cookedMeat; document.getElementById('carrot-count').innerText = player.inventory.carrot || 0;
}
function updateClockUI() {
    let rawHours = Math.floor(player.gameTime); let rawMins = Math.floor((player.gameTime - rawHours) * 60);
    let ampm = rawHours >= 12 ? 'PM' : 'AM'; let h = (rawHours % 12)||12;
    document.getElementById('game-clock').innerText = `${h.toString().padStart(2,'0')}:${Math.floor(rawMins).toString().padStart(2,'0')} ${ampm}`;
    document.getElementById('day-counter').innerText = `Día ${player.gameDay}`;
}

setInterval(() => {
    if(player.isSleeping) return; 
    player.gameTime += 0.15; if (player.gameTime >= 24) { player.gameTime -= 24; player.gameDay++; }
    updateClockUI();
    // Spawn Zombies
    if(player.gameTime > 19 || player.gameTime < 5) {
        if(Math.random() < 0.2) {
            const angle = Math.random() * Math.PI*2; const dist=500;
            gameObjects.push({ type: 'zombie', x: player.x + Math.cos(angle)*dist, y: player.y + Math.sin(angle)*dist, size: 40, health: 5, hitTimer:0 });
        }
    }
    // Burn
    if(player.gameTime >= 6 && player.gameTime < 18) {
        for(let j=gameObjects.length-1; j>=0; j--) { if(gameObjects[j].type === 'zombie') { gameObjects[j].health -= 1; gameObjects[j].hitTimer=5; if(gameObjects[j].health<=0) gameObjects.splice(j,1); } }
    }
    player.hunger = Math.max(0, player.hunger - 0.2); if(player.hunger === 0) player.health = Math.max(0, player.health - 2); 
    document.getElementById('hunger-bar').style.width = player.hunger + '%'; document.getElementById('health-bar').style.width = player.health + '%';
    if(player.health <= 0) { player.health=100; player.hunger=80; player.x=WORLD_SIZE/2; player.y=WORLD_SIZE/2; player.gameDay++; player.gameTime=8; updateClockUI(); alert("¡Has caído! Pero lograste volver..."); }
}, 2000);

// === RENDER ===
function drawObject(ctx, obj, camX, camY) {
   if(obj.x + obj.size < camX || obj.x > camX + cw || obj.y + obj.size < camY || obj.y > camY + ch) return;
   const rx = obj.x - camX; const ry = obj.y - camY; ctx.save();
   if (obj.type !== 'piso') { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(rx + obj.size/2, ry + obj.size - 5, obj.size/2, obj.size/4, 0, 0, Math.PI*2); ctx.fill(); }
   if(obj.hitTimer && obj.hitTimer > 0) { ctx.translate(rx + obj.size/2, ry + obj.size/2); ctx.rotate(Math.sin(obj.hitTimer)*0.1); ctx.translate(-(rx + obj.size/2), -(ry + obj.size/2)); obj.hitTimer--; }

   if(obj.type === 'tree') {
       ctx.fillStyle = '#6d4c41'; ctx.fillRect(rx + obj.size*0.4, ry + obj.size*0.6, obj.size*0.2, obj.size*0.4);
       ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(rx + obj.size/2, ry + obj.size*0.4, obj.size/2, 0, Math.PI*2); ctx.fill();
   } else if (obj.type === 'rock') {
       ctx.fillStyle = '#7f8c8d'; ctx.beginPath(); ctx.moveTo(rx, ry + obj.size); ctx.lineTo(rx + obj.size*0.3, ry + obj.size*0.2); ctx.lineTo(rx + obj.size, ry + obj.size*0.8); ctx.closePath(); ctx.fill();
   } else if (obj.type === 'ironRock') {
       ctx.fillStyle = '#546e7a'; ctx.beginPath(); ctx.moveTo(rx, ry + obj.size); ctx.lineTo(rx + obj.size*0.3, ry + obj.size*0.2); ctx.lineTo(rx + obj.size, ry + obj.size*0.8); ctx.closePath(); ctx.fill();
       ctx.fillStyle = '#ecf0f1'; ctx.fillRect(rx+20, ry+20, 5, 5); ctx.fillRect(rx+35, ry+30, 8, 8); // Manchas de metal
   } else if (obj.type === 'zombie' || obj.type === 'pig' || obj.type === 'sheep') {
       let dx = player.x - obj.x, dy = player.y - obj.y, dist = Math.hypot(dx, dy), spd = 0;
       if (obj.type === 'zombie') { spd = 2.5; 
           if (dist < 30 && (!player.hitCooldown || player.hitCooldown <= 0)) { player.health -= 15; player.hitCooldown = 25; document.getElementById('health-bar').style.width = player.health + '%'; }
           if (player.hitCooldown > 0) player.hitCooldown--;
       } else if (obj.type === 'pig' && player.holdingCarrot && dist < 350) { spd = 1.0; } else if (dist < 100) { dx = -dx; dy = -dy; spd = 1.3; }
       if (spd > 0 && dist > 5) {
           const nx = obj.x + (dx/dist)*spd, ny = obj.y + (dy/dist)*spd;
           if (!isColliding(nx, obj.y, obj.size, obj.size*0.8, obj.type==='zombie')) obj.x = nx;
           if (!isColliding(obj.x, ny, obj.size, obj.size*0.8, obj.type==='zombie')) obj.y = ny;
       }
       ctx.fillStyle = (obj.type==='zombie') ? '#27ae60' : (obj.type==='pig') ? '#ff9ff3' : '#ecf0f1';
       ctx.beginPath(); ctx.roundRect(rx, ry, obj.size, obj.size*0.8, 8); ctx.fill();
       ctx.fillStyle = 'red'; if(obj.type==='zombie') ctx.fillRect(rx+(dx>0?25:5), ry+8, 8, 8);
   } else if (obj.type === 'forge') {
       ctx.fillStyle = '#37474f'; ctx.fillRect(rx, ry+10, obj.size, obj.size-10);
       ctx.fillStyle = '#ff5722'; ctx.beginPath(); ctx.arc(rx+obj.size/2, ry+obj.size-15, 10, 0, Math.PI*2); ctx.fill(); // Fuego interno
   } else if (obj.type === 'puerta') {
       ctx.fillStyle = '#5d4037'; ctx.fillRect(rx, ry, obj.size, obj.size);
       if(!obj.isOpen) { ctx.fillStyle = '#3e2723'; ctx.fillRect(rx+5, ry+5, obj.size-10, obj.size-10); ctx.fillStyle = '#f1c40f'; ctx.beginPath(); ctx.arc(rx+obj.size-12, ry+obj.size/2, 4, 0, Math.PI*2); ctx.fill(); }
   } else if (obj.type === 'cofre') { ctx.fillStyle = '#e67e22'; ctx.roundRect(rx, ry+10, obj.size, obj.size-10, 4); ctx.fill(); }
   else if (obj.type === 'piso') { ctx.fillStyle = '#a1887f'; ctx.fillRect(rx, ry, obj.size, obj.size); }
   ctx.restore();
}

function drawBackground(camX, camY) {
    ctx.fillStyle = '#689f38'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    const startX = -(camX % TILE_SIZE), startY = -(camY % TILE_SIZE); ctx.beginPath();
    for(let x=startX; x<cw; x+=TILE_SIZE) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
    for(let y=startY; y<ch; y+=TILE_SIZE) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
    ctx.stroke();
}

function gameLoop() {
  player.update();
  let camX = player.x - cw / 2 + player.width / 2, camY = player.y - ch / 2 + player.height / 2;
  ctx.clearRect(0, 0, cw, ch); drawBackground(camX, camY);
  const floors = gameObjects.filter(o => o.type === 'piso'); for(let fl of floors) drawObject(ctx, fl, camX, camY);
  const renderables = [...gameObjects.filter(o => o.type!=='piso'), {type: 'player', ...player}].sort((a,b)=>(a.y+ (a.size||a.height)) - (b.y+ (b.size||b.height)));
  for(let res of renderables) { if(res.type === 'player') player.draw(ctx, camX, camY); else drawObject(ctx, res, camX, camY); }

  // NOCHE MASK
  let d = 0; if(player.gameTime > 18) d = Math.min(0.9, (player.gameTime - 18) * 0.3); else if(player.gameTime < 6) d = Math.min(0.9, (6 - player.gameTime) * 0.3);
  if (d > 0 || player.isSleeping) {
      if (!window.lc) { window.lc = document.createElement('canvas'); window.lcx = window.lc.getContext('2d'); }
      window.lc.width = cw; window.lc.height = ch;
      const lcx = window.lcx; lcx.fillStyle = `rgba(5, 5, 25, ${player.isSleeping?1:d})`; lcx.fillRect(0,0,cw,ch);
      if(!player.isSleeping) {
          lcx.globalCompositeOperation = 'destination-out';
          const px = player.x-camX+player.width/2, py = player.y-camY+player.height/2;
          const g = lcx.createRadialGradient(px, py, 0, px, py, 180); g.addColorStop(0,'white'); g.addColorStop(1,'transparent');
          lcx.fillStyle = g; lcx.beginPath(); lcx.arc(px,py,180,0,Math.PI*2); lcx.fill();
          for(let o of gameObjects) if(o.type==='fogata') { const fx=o.x-camX+o.size/2,fy=o.y-camY+o.size/2; const g2=lcx.createRadialGradient(fx,fy,0,fx,fy,300); g2.addColorStop(0,'white'); g2.addColorStop(1,'transparent'); lcx.fillStyle=g2; lcx.beginPath(); lcx.arc(fx,fy,300,0,Math.PI*2); lcx.fill(); }
      }
      ctx.drawImage(window.lc, 0, 0); if(player.isSleeping) { player.sleepTimer--; if(player.sleepTimer<=0) { player.isSleeping=false; player.gameTime=6; player.gameDay++; player.health=100; player.hunger=100; updateClockUI(); } ctx.fillStyle='white'; ctx.font='40px Inter'; ctx.textAlign='center'; ctx.fillText("Zzz...", cw/2, ch/2); }
  }

  // GHOST
  if (buildMode && !isMenuOpen && !currentChest) {
      const gx = Math.floor(mouseWorldX/TILE_SIZE)*TILE_SIZE, gy = Math.floor(mouseWorldY/TILE_SIZE)*TILE_SIZE;
      ctx.fillStyle = (player.inventory.wood>=buildMode.wood && (player.inventory.ironBar||0)>=(buildMode.ironBar||0)) ? 'rgba(0,255,170,0.4)' : 'rgba(255,71,87,0.4)';
      ctx.fillRect(gx-camX, gy-camY, TILE_SIZE, TILE_SIZE);
  }
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);
