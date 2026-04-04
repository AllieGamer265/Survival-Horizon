/**
 * SURVIVAL HORIZON - TOP DOWN ENGINE
 * FEATURE: CERDITOS Y FOGATAS PARA COCINAR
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
const TILE_SIZE = 60; // Grid

// === UI CONSTRUCCIÓN ===
const buildMenu = document.getElementById('build-menu');
let isMenuOpen = false;
let buildMode = null; 
let mouseWorldX = 0;
let mouseWorldY = 0;

// === COLISIONES GLOBALES ===
function isColliding(nextX, nextY, w, h) {
    for(let obj of gameObjects) {
      // Ignorar pisos, cerdos, trampas y items tirados
      if (obj.type === 'piso' || obj.type === 'pig' || obj.type === 'trampa') continue; 

      let hitW = obj.size;
      let hitH = obj.size;
      let hitX = obj.x;
      let hitY = obj.y;
      
      if (obj.type === 'tree') {
          hitW = obj.size * 0.3; hitH = obj.size * 0.3;
          hitX = obj.x + (obj.size - hitW)/2;
          hitY = obj.y + obj.size - hitH;
      }
      
      // Caja de colisión
      if (nextX < hitX + hitW && nextX + w > hitX &&
          nextY < hitY + hitH && nextY + h > hitY) {
         return true;
      }
    }
    return false;
}

// === JUGADOR ===
const player = {
  x: WORLD_SIZE / 2,
  y: WORLD_SIZE / 2,
  width: 36,
  height: 36,
  speed: 5,
  color: '#3498db',
  health: 100,
  hunger: 100,
  gameTime: 8, // 8:00 AM inicial
  gameDay: 1,
  inventory: { wood: 0, stone: 0, meat: 0, cookedMeat: 0 },
  actionTimer: 0,
  messageTimer: 0,
  messageText: "",
  
  update() {
    if (isMenuOpen) return;

    let dx = 0, dy = 0;
    if (keys['w'] || keys['ArrowUp']) dy -= 1;
    if (keys['s'] || keys['ArrowDown']) dy += 1;
    if (keys['a'] || keys['ArrowLeft']) dx -= 1;
    if (keys['d'] || keys['ArrowRight']) dx += 1;
    
    if (dx !== 0 && dy !== 0) {
      const length = Math.sqrt(dx*dx + dy*dy);
      dx /= length; dy /= length;
    }
    
    const newX = this.x + dx * this.speed;
    const newY = this.y + dy * this.speed;

    if (!isColliding(newX, this.y, this.width, this.height)) {
        this.x = Math.max(0, Math.min(newX, WORLD_SIZE - this.width));
    }
    if (!isColliding(this.x, newY, this.width, this.height)) {
        this.y = Math.max(0, Math.min(newY, WORLD_SIZE - this.height));
    }
    
    if(this.actionTimer > 0) this.actionTimer--;
    if(this.messageTimer > 0) this.messageTimer--;
  },

  draw(ctx, camX, camY) {
    const rx = this.x - camX;
    const ry = this.y - camY;

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(rx + this.width/2, ry + this.height, this.width/1.5, this.height/4, 0, 0, Math.PI*2);
    ctx.fill();

    // Cuerpo
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(rx, ry, this.width, this.height, 8);
    ctx.fill();
    
    // Ojos
    ctx.fillStyle = 'white';
    ctx.fillRect(rx + 8, ry + 8, 6, 6);
    ctx.fillRect(rx + 22, ry + 8, 6, 6);

    // Herramienta Animación
    if(this.actionTimer > 0) {
        ctx.save();
        ctx.translate(rx + this.width, ry + this.height/2);
        const swing = Math.sin((this.actionTimer / 15) * Math.PI) * 1.5;
        ctx.rotate(swing);

        ctx.fillStyle = '#7f8c8d'; ctx.fillRect(0, -15, 6, 30); 
        ctx.fillStyle = '#ecf0f1'; ctx.fillRect(-5, -15, 16, 8); 
        ctx.restore();
    }

    // Texto flotante de feedback (ej: "¡Delicioso!")
    if(this.messageTimer > 0) {
        ctx.fillStyle = '#f1c40f'; // Amarillo
        ctx.font = 'bold 16px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(this.messageText, rx + this.width/2, ry - 10 - (30 - this.messageTimer)); // Sube lentamente
    }
  },

  interact() {
     if(this.actionTimer > 0) return;
     this.actionTimer = 15;
     
     const reach = 80;
     let nearest = null;
     let minDist = Infinity;
     
     const center = {x: this.x + this.width/2, y: this.y + this.height/2};
     
     // Buscar objeto
     for(let [i, obj] of gameObjects.entries()) {
         if(obj.type === 'piso') continue;

         const objCenter = {x: obj.x + obj.size/2, y: obj.y + obj.size/2};
         const dist = Math.hypot(center.x - objCenter.x, center.y - objCenter.y);
         
         if(dist < reach && dist < minDist) {
             minDist = dist;
             nearest = {idx: i, obj};
         }
     }
     
     if(nearest) {
         const target = nearest.obj;
         // Si es Fogata, intentar COCINAR
         if (target.type === 'fogata') {
             if (this.inventory.meat > 0) {
                 this.inventory.meat--;
                 this.inventory.cookedMeat++;
                 target.hitTimer = 15; // Que parpadee la fogata
                 
                 this.messageText = "¡Carne Cocinada!";
                 this.messageTimer = 40;
                 updateInventoryUI();
             } else {
                 this.messageText = "Necesitas Carne Cruda";
                 this.messageTimer = 40;
             }
             return; // No romper la fogata si interactuamos con ella
         }

         // Pegarle a lo demás (Árboles, rocas, cerditos, muros)
         hitObject(nearest.idx);
     }
  },

  comerkCarnita() {
      if (this.inventory.cookedMeat > 0) {
          this.inventory.cookedMeat--;
          this.hunger = Math.min(100, this.hunger + 60);
          this.health = Math.min(100, this.health + 40);
          
          this.messageText = "¡Qué rico! 🍗 +Energía";
          this.messageTimer = 40;
          updateInventoryUI();
          document.getElementById('hunger-bar').style.width = this.hunger + '%';
          document.getElementById('health-bar').style.width = this.health + '%';
      }
  }
};


// === SISTEMA DE INPUT ===
const keys = {};
window.addEventListener('keydown', e => {
    if(e.target.tagName === 'INPUT') return;
    
    keys[e.code] = true;
    keys[e.key.toLowerCase()] = true; 

    if(e.code === 'Space' && !isMenuOpen && !buildMode) {
        player.interact();
    }

    if(e.key.toLowerCase() === 'b') toggleBuildMenu();
    
    // COMER
    if(e.key.toLowerCase() === 'e') {
        player.comerkCarnita();
    }

    if(e.code === 'Escape') {
        if (buildMode) cancelBuildMode(); 
        else if (isMenuOpen) toggleBuildMenu();
    }
});

window.addEventListener('keyup', e => {
    keys[e.code] = false;
    keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    let camX = player.x - cw / 2 + player.width / 2;
    let camY = player.y - ch / 2 + player.height / 2;
    mouseWorldX = (e.clientX - rect.left) + camX;
    mouseWorldY = (e.clientY - rect.top) + camY;
});

canvas.addEventListener('mousedown', e => {
    if (isMenuOpen) return;
    if (buildMode) placeStructure();
    else player.interact();
});

// HUD Listeners
document.getElementById('btn-open-build').addEventListener('click', () => toggleBuildMenu());
document.getElementById('cooked-meat-slot').addEventListener('click', () => player.comerkCarnita());


// === CONSTRUCCIÓN ===
document.querySelectorAll('.build-item').forEach(item => {
    item.addEventListener('click', () => {
        const type = item.getAttribute('data-type');
        buildMode = { 
            type, 
            wood: parseInt(item.getAttribute('data-wood') || 0), 
            stone: parseInt(item.getAttribute('data-stone') || 0) 
        };
        toggleBuildMenu(); 
        document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
    });
});

function toggleBuildMenu() {
    isMenuOpen = !isMenuOpen;
    if (isMenuOpen) {
        buildMenu.classList.remove('hidden');
        cancelBuildMode(); 
    } else {
        buildMenu.classList.add('hidden');
    }
}

function cancelBuildMode() {
    buildMode = null;
    document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected'));
}

function placeStructure() {
    const snapSize = TILE_SIZE; 
    const placedX = Math.floor(mouseWorldX / snapSize) * snapSize;
    const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;

    if (buildMode.type === 'remove') {
        // Encontrar construcciones en esta cuadrícula, empezamos desde atrás por si hay un muro sobre un piso
        const index = gameObjects.findLastIndex(o => o.x === placedX && o.y === placedY && o.isPlayerBuilt);
        if (index > -1) {
            // Te devolvemos un bloque de madera como premio
            player.inventory.wood += 1;
            gameObjects.splice(index, 1);
            updateInventoryUI();
        }
        return;
    }

    if (player.inventory.wood < buildMode.wood || player.inventory.stone < buildMode.stone) {
        cancelBuildMode();
        return; 
    }

    gameObjects.push({
        type: buildMode.type, x: placedX, y: placedY,
        size: snapSize, health: 10, isPlayerBuilt: true
    });
    
    player.inventory.wood -= buildMode.wood;
    player.inventory.stone -= buildMode.stone;
    updateInventoryUI();
}

// === SISTEMA DE GUARDADO Y GENERACIÓN ===
let gameObjects = [];

function saveGame() {
    if(player.health <= 0) return; 
    const saveData = {
        player: {
            x: player.x, y: player.y, health: player.health,
            hunger: player.hunger, inventory: player.inventory,
            gameTime: player.gameTime, gameDay: player.gameDay
        },
        gameObjects: gameObjects
    };
    localStorage.setItem('survivalProgrammerSave', JSON.stringify(saveData));
}

function loadSaveOrInitWorld() {
    const saveState = localStorage.getItem('survivalProgrammerSave');
    if (saveState) {
        try {
            const data = JSON.parse(saveState);
            Object.assign(player, data.player); 
            // Fix si viene de save viejo
            player.inventory.meat = player.inventory.meat || 0;
            player.inventory.cookedMeat = player.inventory.cookedMeat || 0;
            player.gameTime = data.player.gameTime ?? 8;
            player.gameDay = data.player.gameDay ?? 1;

            gameObjects = data.gameObjects;
            
            // FIX: Migración para saves antiguos que no tenían cerditos
            const hasPigs = gameObjects.some(obj => obj.type === 'pig');
            if (!hasPigs) {
                for(let i=0; i<50; i++) {
                    gameObjects.push({
                        type: 'pig',
                        x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100,
                        size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0
                    });
                }
            }

            updateInventoryUI(); 
            return;
        } catch(e) { console.error("Save state corrupt, starting new."); }
    }
    
    // Generación inicial
    for(let i=0; i<400; i++) {
      gameObjects.push({ type: 'tree', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 70+Math.random()*30, health: 4 });
    }
    for(let i=0; i<200; i++) {
      gameObjects.push({ type: 'rock', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100, size: 40+Math.random()*20, health: 6 });
    }
    for(let i=0; i<50; i++) { // CERDITOS
        gameObjects.push({
            type: 'pig',
            x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100,
            size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0
        });
    }
}
loadSaveOrInitWorld();
setInterval(saveGame, 5000);


function hitObject(idx) {
    const obj = gameObjects[idx];
    obj.health--;
    obj.hitTimer = 10;
    
    player.hunger -= 0.5;
    
    if(obj.health <= 0) {
        if(obj.type === 'tree') player.inventory.wood += Math.floor(Math.random() * 3) + 2;
        if(obj.type === 'rock') player.inventory.stone += Math.floor(Math.random() * 2) + 1;
        if(obj.type === 'muro') player.inventory.wood += 1;
        if(obj.type === 'muro_piedra') player.inventory.stone += 1;

        if(obj.type === 'pig') {
            player.inventory.meat++;
            player.messageText = "🥩 ¡Lograste cazar!";
            player.messageTimer = 40;
            
            // Re-Aparecer un cerdo mágico en otra parte para que no se acaben!
            setTimeout(() => {
                gameObjects.push({
                    type: 'pig', x: Math.random()*(WORLD_SIZE-200)+100, y: Math.random()*(WORLD_SIZE-200)+100,
                    size: 30, health: 3, walkTimer: 0, destX: 0, destY: 0
                });
            }, 30000); // 30 segundos despues respawnea
        }

        gameObjects.splice(idx, 1);
        updateInventoryUI();
    }
}


// === DIBUJO E IA ===
function drawObject(ctx, obj, camX, camY) {
   if(obj.x + obj.size < camX || obj.x > camX + cw || 
      obj.y + obj.size < camY || obj.y > camY + ch) return;
      
   const rx = obj.x - camX;
   const ry = obj.y - camY;
   
   ctx.save();
   
   if (obj.type !== 'piso') {
       ctx.fillStyle = 'rgba(0,0,0,0.2)';
       ctx.beginPath();
       ctx.ellipse(rx + obj.size/2, ry + obj.size - 5, obj.size/2, obj.size/4, 0, 0, Math.PI*2);
       ctx.fill();
   }

   if(obj.hitTimer && obj.hitTimer > 0) {
       ctx.translate(rx + obj.size/2, ry + obj.size/2);
       ctx.rotate(Math.sin(obj.hitTimer) * 0.1); 
       ctx.translate(-(rx + obj.size/2), -(ry + obj.size/2));
       obj.hitTimer--;
   }

   if(obj.type === 'tree') {
       ctx.fillStyle = '#6d4c41'; ctx.fillRect(rx + obj.size*0.4, ry + obj.size*0.6, obj.size*0.2, obj.size*0.4);
       ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(rx + obj.size/2, ry + obj.size*0.4, obj.size/2, 0, Math.PI*2); ctx.fill();
       ctx.fillStyle = '#388e3c'; ctx.beginPath(); ctx.arc(rx + obj.size/2 - 5, ry + obj.size*0.3, obj.size/2.5, 0, Math.PI*2); ctx.fill();
   } 
   else if (obj.type === 'rock') {
       ctx.fillStyle = '#7f8c8d'; ctx.beginPath(); ctx.moveTo(rx, ry + obj.size); ctx.lineTo(rx + obj.size*0.3, ry + obj.size*0.2); ctx.lineTo(rx + obj.size*0.7, ry + obj.size*0.1); ctx.lineTo(rx + obj.size, ry + obj.size*0.8); ctx.closePath(); ctx.fill();
       ctx.fillStyle = '#95a5a6'; ctx.beginPath(); ctx.moveTo(rx + obj.size*0.2, ry + obj.size*0.8); ctx.lineTo(rx + obj.size*0.4, ry + obj.size*0.3); ctx.lineTo(rx + obj.size*0.6, ry + obj.size*0.4); ctx.closePath(); ctx.fill();
   } 
   else if (obj.type === 'pig') {
       // Cerdito IA Movement UPDATE (Se actualiza aquí mismo por facilidad visual del game loop)
       obj.walkTimer--;
       if (obj.walkTimer <= 0) {
           obj.destX = obj.x + (Math.random() - 0.5) * 400; // Va más lejos
           obj.destY = obj.y + (Math.random() - 0.5) * 400;
           // Limitar bordes
           obj.destX = Math.max(0, Math.min(obj.destX, WORLD_SIZE-obj.size));
           obj.destY = Math.max(0, Math.min(obj.destY, WORLD_SIZE-obj.size));
           obj.walkTimer = 60 + Math.random() * 120; // Espera / Camina rato largo
       }

       let px = obj.destX - obj.x;
       let py = obj.destY - obj.y;
       let length = Math.hypot(px, py);
       // Huyen de ti si estás cerca (reducido para ser más fáciles de cazar)
       let distPlayer = Math.hypot(player.x - obj.x, player.y - obj.y);
       let speed = 0;
       
       if(distPlayer < 100) { // En pánico
          px = obj.x - player.x; 
          py = obj.y - player.y;
          length = Math.hypot(px, py);
          speed = 1.6;
       } else if (length > 5) { // Caminando normal
          speed = 0.4;
       }

       if (speed > 0 && length > 0) {
           const nextX = obj.x + (px/length) * speed;
           const nextY = obj.y + (py/length) * speed;
           // Colisión de los cerdos para no traspasar muros (ni rocas ni fogatas)
           if (!isColliding(nextX, obj.y, obj.size, obj.size*0.8)) {
               obj.x = nextX;
           } else {
               obj.walkTimer = 0; // Si chocan con un muro, recalculan otra ruta al azar
               obj.destX = obj.x + (Math.random() - 0.5) * 200;
           }

           if (!isColliding(obj.x, nextY, obj.size, obj.size*0.8)) {
               obj.y = nextY;
           } else {
               obj.walkTimer = 0;
               obj.destY = obj.y + (Math.random() - 0.5) * 200;
           }
       }

       // Muerte por trampa
       if (!obj.hitTimer || obj.hitTimer <= 0) {
           for(let trap of gameObjects) {
               if(trap.type === 'trampa' && Math.hypot((obj.x+obj.size/2) - (trap.x+trap.size/2), (obj.y+obj.size/2) - (trap.y+trap.size/2)) < trap.size/2) {
                   hitObject(gameObjects.indexOf(obj));
                   break;
               }
           }
       }

       // Estética del cerdo
       const isMovingRight = px > 0;
       ctx.fillStyle = '#ff9ff3'; // Rosa brillante
       ctx.beginPath(); ctx.roundRect(rx, ry, obj.size, obj.size*0.8, 8); ctx.fill(); // Cuerpo
       ctx.fillStyle = '#f368e0'; // Nariz mas oscura
       if(isMovingRight) {
           ctx.fillRect(rx + obj.size - 8, ry + obj.size*0.3, 10, 12); // Nariz a la derecha
           ctx.fillStyle = '#222'; ctx.fillRect(rx + obj.size - 10, ry + 5, 4, 4); // Ojo
       } else {
           ctx.fillRect(rx - 2, ry + obj.size*0.3, 10, 12); // Izquierda
           ctx.fillStyle = '#222'; ctx.fillRect(rx + 6, ry + 5, 4, 4);
       }
   }
   else if (obj.type === 'muro') {
        ctx.fillStyle = '#8d6e63'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 4; ctx.strokeRect(rx, ry, obj.size, obj.size);
   } 
   else if (obj.type === 'muro_piedra') {
        ctx.fillStyle = '#546e7a'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#37474f'; ctx.lineWidth = 4; ctx.strokeRect(rx, ry, obj.size, obj.size);
   } 
   else if (obj.type === 'piso') {
        ctx.fillStyle = '#a1887f'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.strokeRect(rx, ry, obj.size, obj.size);
   } 
   else if (obj.type === 'trampa') {
        ctx.fillStyle = '#795548'; ctx.fillRect(rx, ry, obj.size, obj.size); ctx.strokeStyle = '#3e2723'; ctx.strokeRect(rx, ry, obj.size, obj.size);
        ctx.fillStyle = '#9e9e9e'; 
        ctx.beginPath(); ctx.moveTo(rx+10, ry+obj.size-5); ctx.lineTo(rx+15, ry+10); ctx.lineTo(rx+20, ry+obj.size-5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(rx+25, ry+obj.size-5); ctx.lineTo(rx+30, ry+10); ctx.lineTo(rx+35, ry+obj.size-5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(rx+40, ry+obj.size-5); ctx.lineTo(rx+45, ry+10); ctx.lineTo(rx+50, ry+obj.size-5); ctx.fill();
        // Manchas de sangre si funciona!
        ctx.fillStyle = 'rgba(231, 76, 60, 0.4)'; ctx.beginPath(); ctx.arc(rx+30, ry+30, 15, 0, Math.PI*2); ctx.fill();
   }
   else if (obj.type === 'fogata') {
        ctx.fillStyle = '#5d4037'; ctx.fillRect(rx + 15, ry + 40, 30, 10); ctx.fillRect(rx + 25, ry + 35, 10, 20);
        const flicker = Math.sin(Date.now() / 100) * 5;
        ctx.fillStyle = '#ff9800'; ctx.beginPath(); ctx.moveTo(rx + 30, ry + 15 + flicker); ctx.lineTo(rx + 15, ry + 40); ctx.lineTo(rx + 45, ry + 40); ctx.fill();
        ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.moveTo(rx + 30, ry + 25 + flicker); ctx.lineTo(rx + 20, ry + 40); ctx.lineTo(rx + 40, ry + 40); ctx.fill();
        ctx.fillStyle = 'rgba(255, 152, 0, 0.15)'; ctx.beginPath(); ctx.arc(rx + 30, ry + 30, 80 + flicker, 0, Math.PI*2); ctx.fill();
   }

   ctx.restore();
}

function drawBackground(camX, camY) {
    ctx.fillStyle = '#689f38'; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(0,0,0,0.05)'; ctx.lineWidth = 2;
    const startX = -(camX % TILE_SIZE); const startY = -(camY % TILE_SIZE);
    ctx.beginPath();
    for(let x=startX; x<cw; x+=TILE_SIZE) { ctx.moveTo(Math.floor(x), 0); ctx.lineTo(Math.floor(x), ch); }
    for(let y=startY; y<ch; y+=TILE_SIZE) { ctx.moveTo(0, Math.floor(y)); ctx.lineTo(cw, Math.floor(y)); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 10; ctx.strokeRect(-camX, -camY, WORLD_SIZE, WORLD_SIZE);
}

// === INTERFAZ ===
function updateInventoryUI() {
    document.getElementById('wood-count').innerText = player.inventory.wood;
    document.getElementById('stone-count').innerText = player.inventory.stone;
    
    if(document.getElementById('meat-count')) {
        document.getElementById('meat-count').innerText = player.inventory.meat;
        document.getElementById('cooked-count').innerText = player.inventory.cookedMeat;
    }
}

function updateClockUI() {
    let rawHours = Math.floor(player.gameTime);
    let rawMins = Math.floor((player.gameTime - rawHours) * 60);
    let ampm = rawHours >= 12 ? 'PM' : 'AM';
    let h = rawHours % 12;
    if (h === 0) h = 12;
    h = h.toString().padStart(2, '0');
    let m = rawMins.toString().padStart(2, '0');
    
    document.getElementById('game-clock').innerText = `${h}:${m} ${ampm}`;
    document.getElementById('day-counter').innerText = `Día ${player.gameDay}`;
}

setInterval(() => {
    // Progresión de tiempo (un día dura como 4-5 minutos reales)
    player.gameTime += 0.15; 
    if (player.gameTime >= 24) {
        player.gameTime -= 24;
        player.gameDay++;
    }
    updateClockUI();

    player.hunger = Math.max(0, player.hunger - 0.2);
    if(player.hunger === 0) player.health = Math.max(0, player.health - 2); 
    
    document.getElementById('hunger-bar').style.width = player.hunger + '%';
    document.getElementById('health-bar').style.width = player.health + '%';
    
    if(player.health <= 0) {
        localStorage.removeItem('survivalProgrammerSave');
        alert("¡Has perecido! Recarga la página para intentar de nuevo en un mundo nuevo.");
    }
}, 2000);


// === GAMELOOP MAIN ===
let lastTime = 0;
function gameLoop(timestamp) {
  const dt = timestamp - lastTime;
  lastTime = timestamp;
  
  player.update();
  
  let camX = player.x - cw / 2 + player.width / 2;
  let camY = player.y - ch / 2 + player.height / 2;
  
  ctx.clearRect(0, 0, cw, ch);
  drawBackground(camX, camY);
  
  const floors = gameObjects.filter(o => o.type === 'piso');
  for(let fl of floors) drawObject(ctx, fl, camX, camY);

  const normalObjects = gameObjects.filter(o => o.type !== 'piso');
  const renderables = [...normalObjects, {type: 'player', ...player}];
  renderables.sort((a, b) => (a.y + (a.size||a.height)) - (b.y + (b.size||b.height)));
  
  for(let res of renderables) {
      if(res.type === 'player') player.draw(ctx, camX, camY);
      else drawObject(ctx, res, camX, camY);
  }

  // LÓGICA DE ILUMINACIÓN Y CICLO DÍA/NOCHE
  let darkness = 0;
  if(player.gameTime > 18) {
      darkness = Math.min(0.9, (player.gameTime - 18) * 0.3); // a las 21:00 llega al max de 0.9
  } else if(player.gameTime < 6) {
      darkness = Math.min(0.9, (6 - player.gameTime) * 0.3);
  } else if (player.gameTime < 7) {
      darkness = Math.max(0, 0.9 - ((player.gameTime - 6) * 0.9)); // Amanece progresivamente
  }

  if (darkness > 0) {
      if (!window.lightCanvas) {
          window.lightCanvas = document.createElement('canvas');
          window.lightCtx = window.lightCanvas.getContext('2d');
      }
      if (window.lightCanvas.width !== cw || window.lightCanvas.height !== ch) {
          window.lightCanvas.width = cw;
          window.lightCanvas.height = ch;
      }

      const lCtx = window.lightCtx;
      lCtx.clearRect(0, 0, cw, ch);
      
      // Capa oscura base
      lCtx.globalCompositeOperation = 'source-over';
      lCtx.fillStyle = `rgba(5, 5, 20, ${darkness})`;
      lCtx.fillRect(0, 0, cw, ch);

      // Usar destination-out para PERFORAR la oscuridad
      lCtx.globalCompositeOperation = 'destination-out';
      
      // Luz tenue del jugador
      const px = player.x - camX + player.width/2;
      const py = player.y - camY + player.height/2;
      const gradPlayer = lCtx.createRadialGradient(px, py, 0, px, py, 180);
      gradPlayer.addColorStop(0, `rgba(255,255,255, 1)`); 
      gradPlayer.addColorStop(1, `rgba(255,255,255, 0)`);
      lCtx.fillStyle = gradPlayer;
      lCtx.beginPath(); lCtx.arc(px, py, 180, 0, Math.PI*2); lCtx.fill();

      // Luz intensa de las fogatas
      for(let obj of gameObjects) {
          if (obj.type === 'fogata') {
               const flicker = Math.sin(Date.now()/150) * 15;
               const radSrc = 300 + flicker;

               const fx = obj.x - camX + obj.size/2;
               const fy = obj.y - camY + obj.size/2;

               const gradFire = lCtx.createRadialGradient(fx, fy, 0, fx, fy, radSrc);
               gradFire.addColorStop(0, `rgba(255,255,255, 1)`);
               gradFire.addColorStop(1, `rgba(255,255,255, 0)`);
               lCtx.fillStyle = gradFire;
               lCtx.beginPath(); lCtx.arc(fx, fy, radSrc, 0, Math.PI*2); lCtx.fill();
          }
      }

      // Dibujar la capa oscura terminada sobre el juego real
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(window.lightCanvas, 0, 0);
      ctx.restore();
  }

  // GHOST DE CONSTRUCCIÓN
  if (buildMode && !isMenuOpen) {
      const snapSize = TILE_SIZE;
      const placedX = Math.floor(mouseWorldX / snapSize) * snapSize;
      const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;

      ctx.save();
      ctx.globalAlpha = 0.5;

      if (buildMode.type === 'remove') {
          ctx.fillStyle = '#ff4757'; 
          ctx.fillRect(placedX - camX, placedY - camY, snapSize, snapSize);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(placedX - camX + 15, placedY - camY + 15);
          ctx.lineTo(placedX - camX + snapSize - 15, placedY - camY + snapSize - 15);
          ctx.moveTo(placedX - camX + snapSize - 15, placedY - camY + 15);
          ctx.lineTo(placedX - camX + 15, placedY - camY + snapSize - 15);
          ctx.stroke();
      } else {
          if (player.inventory.wood >= buildMode.wood && player.inventory.stone >= buildMode.stone) ctx.fillStyle = '#00ffaa'; 
          else ctx.fillStyle = '#ff4757'; 
          ctx.fillRect(placedX - camX, placedY - camY, snapSize, snapSize);
      }
      ctx.restore();
  }

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
