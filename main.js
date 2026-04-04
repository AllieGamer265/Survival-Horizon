/**
 * SURVIVAL WORLD - TOP DOWN ENGINE
 * NOW WITH BUILDING SYSTEM!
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
const TILE_SIZE = 60; // Para el grid

// === SISTEMA DE CONSTRUCCIÓN Y UI ===
const buildMenu = document.getElementById('build-menu');
let isMenuOpen = false;
let buildMode = null; // { type, wood, stone }
let mouseWorldX = 0;
let mouseWorldY = 0;

// === SISTEMA DE INPUT ===
const keys = {};

window.addEventListener('keydown', e => {
    // Si estamos escribiendo algo, ignorar (no aplica aquí pero es buena práctica)
    if(e.target.tagName === 'INPUT') return;
    
    keys[e.code] = true;
    keys[e.key.toLowerCase()] = true; // Guardamos ambas formas para atajos

    // INTERACCIÓN
    if(e.code === 'Space' && !isMenuOpen && !buildMode) {
        player.interact();
    }

    // ABRIR MENÚ DE CONSTRUCCIÓN
    if(e.key.toLowerCase() === 'b') {
        toggleBuildMenu();
    }
    
    // CANCELAR CONSTRUCCIÓN
    if(e.code === 'Escape') {
        if (buildMode) {
            cancelBuildMode();
        } else if (isMenuOpen) {
            toggleBuildMenu();
        }
    }
});

window.addEventListener('keyup', e => {
    keys[e.code] = false;
    keys[e.key.toLowerCase()] = false;
});

// Seguimiento del mouse
canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Necesitamos saber dónde está la cámara para calcular la posición real en el mundo
    let camX = player.x - cw / 2 + player.width / 2;
    let camY = player.y - ch / 2 + player.height / 2;
    
    mouseWorldX = mouseX + camX;
    mouseWorldY = mouseY + camY;
});

// Click en el juego
canvas.addEventListener('mousedown', e => {
    if (isMenuOpen) return; // Si el menú está abierto, no interactuar con el juego

    if (buildMode) {
        placeStructure();
    } else {
        player.interact();
    }
});

// Botón de UI Físico (Por si la B falla)
document.getElementById('btn-open-build').addEventListener('click', () => {
    toggleBuildMenu();
});

// Lógica de los botones del menú de construcción
document.querySelectorAll('.build-item').forEach(item => {
    item.addEventListener('click', () => {
        const type = item.getAttribute('data-type');
        const wood = parseInt(item.getAttribute('data-wood') || 0);
        const stone = parseInt(item.getAttribute('data-stone') || 0);
        
        buildMode = { type, wood, stone };
        toggleBuildMenu(); // Cerrar menú y entrar en modo construcción
        
        // Quitar estilos a los demás y ponérselo a este, por si luego lo mostramos
        document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
    });
});

function toggleBuildMenu() {
    isMenuOpen = !isMenuOpen;
    if (isMenuOpen) {
        buildMenu.classList.remove('hidden');
        cancelBuildMode(); // Si abre el menú, se cancela lo que traía en mano
    } else {
        buildMenu.classList.add('hidden');
    }
}

function cancelBuildMode() {
    buildMode = null;
    document.querySelectorAll('.build-item').forEach(i => i.classList.remove('selected'));
}

function placeStructure() {
    // 1. Revisar si tenemos materiales
    if (player.inventory.wood < buildMode.wood || player.inventory.stone < buildMode.stone) {
        // Podríamos mostrar un mensaje visual en pantalla si no hay recursos
        // Pero para ser sutiles solo podemos agitar la pantalla o no hacer nada
        cancelBuildMode();
        return; 
    }
    
    // 2. Colocar con sistema de SNAP a Grid (cuadricula) para que queden derechos
    const snapSize = TILE_SIZE; // O TILE_SIZE / 2 para más precisión
    const placedX = Math.floor(mouseWorldX / snapSize) * snapSize;
    const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;

    // 3. Crear el objeto
    const obj = {
        type: buildMode.type,
        x: placedX,
        y: placedY,
        size: snapSize,
        health: 10, // Son mucho más resistentes que un árbol normal
        isPlayerBuilt: true
    };
    
    // 4. Cobrar recursos
    player.inventory.wood -= buildMode.wood;
    player.inventory.stone -= buildMode.stone;
    updateInventoryUI();
    
    gameObjects.push(obj);
    
    // No cancelamos buildMode, para que pueda poner varios!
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
  inventory: { wood: 0, stone: 0 },
  actionTimer: 0,
  
  update() {
    // Si menu abierto, no moverse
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

    if (!this.checkCollision(newX, this.y)) {
        this.x = Math.max(0, Math.min(newX, WORLD_SIZE - this.width));
    }
    if (!this.checkCollision(this.x, newY)) {
        this.y = Math.max(0, Math.min(newY, WORLD_SIZE - this.height));
    }
    
    if(this.actionTimer > 0) this.actionTimer--;

    // EFECTO DE RECUPERACIÓN CERCA DE FOGATAS 🔥
    this.checkCampfireRegen();
  },
  
  checkCampfireRegen() {
    let nearFire = false;
    for (let obj of gameObjects) {
        if (obj.type === 'fogata') {
            const centerPlayer = {x: this.x + this.width/2, y: this.y + this.height/2};
            const centerFire = {x: obj.x + obj.size/2, y: obj.y + obj.size/2};
            const dist = Math.hypot(centerPlayer.x - centerFire.x, centerPlayer.y - centerFire.y);
            if (dist < 150) {
                nearFire = true;
                break;
            }
        }
    }

    // Regen lento si está cerca de fogata
    if (nearFire) {
        // En el main loop se llama a cada frame, así que la cantidad debe ser hiper pequeña
        this.hunger = Math.min(100, this.hunger + 0.015);
        this.health = Math.min(100, this.health + 0.015);
        // Actualizamos UI barra directamente
        document.getElementById('hunger-bar').style.width = this.hunger + '%';
        document.getElementById('health-bar').style.width = this.health + '%';
    }
  },

  checkCollision(nextX, nextY) {
    for(let obj of gameObjects) {
      // Piso NO tiene colisión
      if (obj.type === 'piso') continue;

      let hitW = obj.size;
      let hitH = obj.size;
      let hitX = obj.x;
      let hitY = obj.y;
      
      if (obj.type === 'tree') {
          hitW = obj.size * 0.3;
          hitH = obj.size * 0.3;
          hitX = obj.x + (obj.size - hitW)/2;
          hitY = obj.y + obj.size - hitH;
      }
      
      if (nextX < hitX + hitW &&
          nextX + this.width > hitX &&
          nextY < hitY + hitH &&
          nextY + this.height > hitY) {
         return true;
      }
    }
    return false;
  },

  draw(ctx, camX, camY) {
    const rx = this.x - camX;
    const ry = this.y - camY;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(rx + this.width/2, ry + this.height, this.width/1.5, this.height/4, 0, 0, Math.PI*2);
    ctx.fill();

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(rx, ry, this.width, this.height, 8);
    ctx.fill();
    
    ctx.fillStyle = 'white';
    ctx.fillRect(rx + 8, ry + 8, 6, 6);
    ctx.fillRect(rx + 22, ry + 8, 6, 6);

    if(this.actionTimer > 0) {
        ctx.save();
        ctx.translate(rx + this.width, ry + this.height/2);
        const swing = Math.sin((this.actionTimer / 15) * Math.PI) * 1.5;
        ctx.rotate(swing);

        ctx.fillStyle = '#7f8c8d'; 
        ctx.fillRect(0, -15, 6, 30); 
        ctx.fillStyle = '#ecf0f1';
        ctx.fillRect(-5, -15, 16, 8); 
        
        ctx.restore();
    }
  },

  interact() {
     if(this.actionTimer > 0) return;
     this.actionTimer = 15;
     
     const reach = 70;
     let nearest = null;
     let minDist = Infinity;
     
     const center = {x: this.x + this.width/2, y: this.y + this.height/2};
     
     for(let [i, obj] of gameObjects.entries()) {
         // Piso no se puede destruir fácil con el pico, o si? Para simplificar, que no los rompa con click izquierdo
         if(obj.type === 'piso') continue;

         const objCenter = {x: obj.x + obj.size/2, y: obj.y + obj.size/2};
         const dist = Math.hypot(center.x - objCenter.x, center.y - objCenter.y);
         
         if(dist < reach && dist < minDist) {
             minDist = dist;
             nearest = {idx: i, obj};
         }
     }
     
     if(nearest) {
         hitObject(nearest.idx);
     }
  }
};

// === SISTEMA DE GUARDADO Y GENERACIÓN ===
let gameObjects = [];

function saveGame() {
    if(player.health <= 0) return; // No guardar si estamos muertos
    
    const saveData = {
        player: {
            x: player.x, y: player.y,
            health: player.health,
            hunger: player.hunger,
            inventory: player.inventory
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
            Object.assign(player, data.player); // Recuperar vida, coords e inv
            gameObjects = data.gameObjects;
            updateInventoryUI(); // Actualizar UI
            return;
        } catch(e) {
            console.error("Save state corrupt, starting new.");
        }
    }
    
    // Si no hay save, Creamos el mundo (Generación Procedural)
    for(let i=0; i<400; i++) {
      gameObjects.push({
        type: 'tree',
        x: Math.random() * (WORLD_SIZE - 200) + 100,
        y: Math.random() * (WORLD_SIZE - 200) + 100,
        size: 70 + Math.random() * 30,
        health: 4
      });
    }

    for(let i=0; i<200; i++) {
      gameObjects.push({
        type: 'rock',
        x: Math.random() * (WORLD_SIZE - 200) + 100,
        y: Math.random() * (WORLD_SIZE - 200) + 100,
        size: 40 + Math.random() * 20,
        health: 6
      });
    }
}

// Iniciar mundo o cargarlo
loadSaveOrInitWorld();

// Autoguardado cada 5 segundos
setInterval(saveGame, 5000);

function hitObject(idx) {
    const obj = gameObjects[idx];
    obj.health--;
    obj.hitTimer = 10;
    
    player.hunger -= 0.5;
    
    if(obj.health <= 0) {
        if(obj.type === 'tree') player.inventory.wood += Math.floor(Math.random() * 3) + 2;
        if(obj.type === 'rock') player.inventory.stone += Math.floor(Math.random() * 2) + 1;
        
        // Si rompes un muro, te regresa 1 recurso
        if(obj.type === 'muro') player.inventory.wood += 1;
        if(obj.type === 'muro_piedra') player.inventory.stone += 1;

        gameObjects.splice(idx, 1);
        updateInventoryUI();
    }
}

// === RENDERIZADO DEL ENTORNO ===
function drawObject(ctx, obj, camX, camY) {
   if(obj.x + obj.size < camX || obj.x > camX + cw || 
      obj.y + obj.size < camY || obj.y > camY + ch) return;
      
   const rx = obj.x - camX;
   const ry = obj.y - camY;
   
   ctx.save();
   
   // Sombra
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

   // RENDERS SEGÚN TIPO
   if(obj.type === 'tree') {
       ctx.fillStyle = '#6d4c41'; 
       ctx.fillRect(rx + obj.size*0.4, ry + obj.size*0.6, obj.size*0.2, obj.size*0.4);
       ctx.fillStyle = '#2e7d32'; 
       ctx.beginPath();
       ctx.arc(rx + obj.size/2, ry + obj.size*0.4, obj.size/2, 0, Math.PI*2);
       ctx.fill();
       ctx.fillStyle = '#388e3c'; 
       ctx.beginPath();
       ctx.arc(rx + obj.size/2 - 5, ry + obj.size*0.3, obj.size/2.5, 0, Math.PI*2);
       ctx.fill();

   } else if (obj.type === 'rock') {
       ctx.fillStyle = '#7f8c8d';
       ctx.beginPath();
       ctx.moveTo(rx, ry + obj.size);
       ctx.lineTo(rx + obj.size*0.3, ry + obj.size*0.2);
       ctx.lineTo(rx + obj.size*0.7, ry + obj.size*0.1);
       ctx.lineTo(rx + obj.size, ry + obj.size*0.8);
       ctx.closePath();
       ctx.fill();
       ctx.fillStyle = '#95a5a6';
       ctx.beginPath();
       ctx.moveTo(rx + obj.size*0.2, ry + obj.size*0.8);
       ctx.lineTo(rx + obj.size*0.4, ry + obj.size*0.3);
       ctx.lineTo(rx + obj.size*0.6, ry + obj.size*0.4);
       ctx.closePath();
       ctx.fill();

   } else if (obj.type === 'muro') {
        ctx.fillStyle = '#8e44ad'; // Tonalidad madera procesada / color diferente
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(rx, ry, obj.size, obj.size);
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 4;
        ctx.strokeRect(rx, ry, obj.size, obj.size);
        // Detalles madera
        ctx.beginPath(); ctx.moveTo(rx, ry+20); ctx.lineTo(rx+obj.size, ry+20); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rx, ry+40); ctx.lineTo(rx+obj.size, ry+40); ctx.stroke();
        
   } else if (obj.type === 'muro_piedra') {
        ctx.fillStyle = '#546e7a';
        ctx.fillRect(rx, ry, obj.size, obj.size);
        ctx.strokeStyle = '#37474f';
        ctx.lineWidth = 4;
        ctx.strokeRect(rx, ry, obj.size, obj.size);
        // Ladrillos simples
        ctx.beginPath(); ctx.moveTo(rx, ry+30); ctx.lineTo(rx+obj.size, ry+30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rx+30, ry); ctx.lineTo(rx+30, ry+30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rx+15, ry+30); ctx.lineTo(rx+15, ry+60); ctx.stroke();
   
   } else if (obj.type === 'piso') {
        ctx.fillStyle = '#a1887f';
        ctx.fillRect(rx, ry, obj.size, obj.size);
        ctx.strokeStyle = 'rgba(0,0,0,0.1)';
        ctx.strokeRect(rx, ry, obj.size, obj.size);
        
   } else if (obj.type === 'fogata') {
        // Leña
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(rx + 15, ry + 40, 30, 10);
        ctx.fillRect(rx + 25, ry + 35, 10, 20);
        
        // Fuego animado (basado en Date.now())
        const flicker = Math.sin(Date.now() / 100) * 5;
        ctx.fillStyle = '#ff9800';
        ctx.beginPath();
        ctx.moveTo(rx + 30, ry + 15 + flicker);
        ctx.lineTo(rx + 15, ry + 40);
        ctx.lineTo(rx + 45, ry + 40);
        ctx.fill();
        ctx.fillStyle = '#ffeb3b';
        ctx.beginPath();
        ctx.moveTo(rx + 30, ry + 25 + flicker);
        ctx.lineTo(rx + 20, ry + 40);
        ctx.lineTo(rx + 40, ry + 40);
        ctx.fill();
        
        // Iluminación global en la noche (se vería espectacular pero por ahora luz circular simple)
        ctx.fillStyle = 'rgba(255, 152, 0, 0.15)';
        ctx.beginPath();
        ctx.arc(rx + 30, ry + 30, 80 + flicker, 0, Math.PI*2);
        ctx.fill();
   }

   ctx.restore();
}

function drawBackground(camX, camY) {
    ctx.fillStyle = '#689f38'; 
    ctx.fillRect(0, 0, cw, ch);
    
    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 2;
    
    const startX = -(camX % TILE_SIZE);
    const startY = -(camY % TILE_SIZE);
    
    ctx.beginPath();
    for(let x = startX; x < cw; x += TILE_SIZE) {
        ctx.moveTo(Math.floor(x), 0);
        ctx.lineTo(Math.floor(x), ch);
    }
    for(let y = startY; y < ch; y += TILE_SIZE) {
        ctx.moveTo(0, Math.floor(y));
        ctx.lineTo(cw, Math.floor(y));
    }
    ctx.stroke();
    
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 10;
    ctx.strokeRect(-camX, -camY, WORLD_SIZE, WORLD_SIZE);
}

// === INTERFAZ DE USUARIO ===
function updateInventoryUI() {
    document.getElementById('wood-count').innerText = player.inventory.wood;
    document.getElementById('stone-count').innerText = player.inventory.stone;
}

setInterval(() => {
    // Solo bajar hambre si no estamos en modo construcción / menú o recuperar si estamos al 100% de chill
    player.hunger = Math.max(0, player.hunger - 0.2);
    
    if(player.hunger === 0) {
        player.health = Math.max(0, player.health - 2); 
    }
    
    document.getElementById('hunger-bar').style.width = player.hunger + '%';
    document.getElementById('health-bar').style.width = player.health + '%';
    
    if(player.health <= 0) {
        localStorage.removeItem('survivalProgrammerSave');
        alert("¡Has perecido! Recarga la página para intentar de nuevo en un mundo nuevo.");
    }
}, 2000);

// === GAMELOOP PRINCIPAL ===
let lastTime = 0;
function gameLoop(timestamp) {
  const dt = timestamp - lastTime;
  lastTime = timestamp;
  
  player.update();
  
  let camX = player.x - cw / 2 + player.width / 2;
  let camY = player.y - ch / 2 + player.height / 2;
  
  ctx.clearRect(0, 0, cw, ch);
  
  drawBackground(camX, camY);
  
  // Dibujamos PISOS primero (para que queden abajo de todo)
  const floors = gameObjects.filter(o => o.type === 'piso');
  for(let fl of floors) {
      drawObject(ctx, fl, camX, camY);
  }

  // Filtrar objetos normales que no son pisos
  const normalObjects = gameObjects.filter(o => o.type !== 'piso');
  
  const renderables = [...normalObjects, {type: 'player', ...player}];
  renderables.sort((a, b) => (a.y + (a.size||a.height)) - (b.y + (b.size||b.height)));
  
  for(let res of renderables) {
      if(res.type === 'player') player.draw(ctx, camX, camY);
      else drawObject(ctx, res, camX, camY);
  }

  // RENDER MODO CONSTRUCCIÓN (GHOST)
  if (buildMode && !isMenuOpen) {
      const snapSize = TILE_SIZE;
      const placedX = Math.floor(mouseWorldX / snapSize) * snapSize;
      const placedY = Math.floor(mouseWorldY / snapSize) * snapSize;

      const rx = placedX - camX;
      const ry = placedY - camY;

      ctx.save();
      ctx.globalAlpha = 0.5; // Hacerlo semi transparente
      
      // Checar si alcanza
      if (player.inventory.wood >= buildMode.wood && player.inventory.stone >= buildMode.stone) {
          ctx.fillStyle = '#00ffaa'; // Verde = Sí se puede
      } else {
          ctx.fillStyle = '#ff4757'; // Rojo = Falta material
      }
      
      ctx.fillRect(rx, ry, snapSize, snapSize);
      ctx.restore();
  }

  requestAnimationFrame(gameLoop);
}

// Iniciar
requestAnimationFrame(gameLoop);
