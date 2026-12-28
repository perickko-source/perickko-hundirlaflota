// ============ CONFIGURACIÓN ============
const TAM = 10;
const BARCOS = [5, 4, 3, 3, 2]; // tamaños
const TOTAL_CASILLAS_BARCO = BARCOS.reduce((a, b) => a + b, 0); // 17

// ============ ESTADO ============
let miNombre = '';
let rivalNombre = '';
let soyHost = false;
let miTablero = [];        // 0=agua, 1=barco
let disparosRecibidos = [];// 0=nada, 1=agua, 2=tocado
let disparosHechos = [];   // 0=sin disparar, 1=agua, 2=tocado
let esMiTurno = false;
let peer = null;
let conexion = null;
let partidaIniciada = false;

// ============ PANTALLA 1: NOMBRE ============
document.getElementById('btnContinuar').onclick = () => {
  const nombre = document.getElementById('inputNombre').value.trim();
  if (!nombre) { alert('Pon un nombre, capitán'); return; }
  miNombre = nombre;
  document.getElementById('nombreJugador').textContent = miNombre;
  document.getElementById('pantallaNombre').style.display = 'none';
  document.getElementById('pantallaSala').style.display = 'block';

  // Auto-unirse si viene en la URL
  const params = new URLSearchParams(location.search);
  if (params.get('sala')) {
    document.getElementById('inputSala').value = params.get('sala');
    iniciarInvitado(params.get('sala'));
  }
};

// ============ PANTALLA 2: SALA ============
document.getElementById('btnCrear').onclick = iniciarHost;
document.getElementById('btnUnirse').onclick = () => {
  const id = document.getElementById('inputSala').value.trim();
  if (!id) { alert('Pega el ID de la sala'); return; }
  iniciarInvitado(id);
};

// ============ TABLERO ============
function crearTableroVacio() {
  return Array.from({length: TAM}, () => Array(TAM).fill(0));
}

function colocarBarcosAleatorios(tablero) {
  BARCOS.forEach(tam => {
    let colocado = false;
    let intentos = 0;
    while (!colocado && intentos < 500) {
      intentos++;
      const horizontal = Math.random() < 0.5;
      const f = Math.floor(Math.random() * TAM);
      const c = Math.floor(Math.random() * TAM);
      if (horizontal && c + tam > TAM) continue;
      if (!horizontal && f + tam > TAM) continue;
      let valido = true;
      for (let i = 0; i < tam; i++) {
        const nf = horizontal ? f : f + i;
        const nc = horizontal ? c + i : c;
        if (tablero[nf][nc] === 1) { valido = false; break; }
      }
      if (valido) {
        for (let i = 0; i < tam; i++) {
          const nf = horizontal ? f : f + i;
          const nc = horizontal ? c + i : c;
          tablero[nf][nc] = 1;
        }
        colocado = true;
      }
    }
  });
}

// ============ RENDER ============
function renderTablero(divId, tablero, esEnemigo) {
  const div = document.getElementById(divId);
  div.innerHTML = '';
  for (let f = 0; f < TAM; f++) {
    for (let c = 0; c < TAM; c++) {
      const celda = document.createElement('div');
      celda.className = 'celda';
      const valor = tablero[f][c];

      if (!esEnemigo) {
        // Mi tablero: muestro mis barcos + impactos recibidos
        if (valor === 1) celda.classList.add('barco');
        if (disparosRecibidos[f][c] === 1) celda.classList.add('agua');
        if (disparosRecibidos[f][c] === 2) celda.classList.add('tocado');
      } else {
        // Tablero enemigo: solo lo que he disparado
        if (valor === 1) celda.classList.add('agua');   // fallado
        if (valor === 2) celda.classList.add('tocado'); // tocado
        if (valor === 0) celda.classList.add('disparar'); // se puede clicar
      }

      if (esEnemigo && valor === 0) {
        celda.onclick = () => disparar(f, c);
      }
      div.appendChild(celda);
    }
  }
}

function actualizarVista() {
  renderTablero('miTablero', miTablero, false);
  renderTablero('enemigoTablero', disparosHechos, true);
  document.getElementById('turnoInfo').textContent =
    esMiTurno ? `🎯 Turno de ${miNombre}` : `⏳ Turno de ${rivalNombre}`;
}

function contarTocados(tablero) {
  let n = 0;
  for (let f = 0; f < TAM; f++)
    for (let c = 0; c < TAM; c++)
      if (tablero[f][c] === 2) n++;
  return n;
}

function comprobarVictoria() {
  const tocadosRival = contarTocados(disparosHechos);
  const tocadosMios = contarTocados(disparosRecibidos);
  document.getElementById('barcosRestantes').textContent =
    `Casillas tocadas → Tú: ${tocadosMios}/${TOTAL_CASILLAS_BARCO} | Rival: ${tocadosRival}/${TOTAL_CASILLAS_BARCO}`;

  if (tocadosRival === TOTAL_CASILLAS_BARCO) {
    document.getElementById('log').textContent = `🏆 ¡${miNombre} ha ganado!`;
    document.getElementById('turnoInfo').textContent = '🏆 ¡VICTORIA!';
    partidaIniciada = false;
    return true;
  }
  if (tocadosMios === TOTAL_CASILLAS_BARCO) {
    document.getElementById('log').textContent = `💀 ¡${rivalNombre} ha ganado!`;
    document.getElementById('turnoInfo').textContent = '💀 Derrota...';
    partidaIniciada = false;
    return true;
  }
  return false;
}

// ============ DISPARAR ============
function disparar(f, c) {
  if (!esMiTurno || !conexion || !partidaIniciada) return;
  if (disparosHechos[f][c] !== 0) return;
  conexion.send({ tipo: 'disparo', f, c });
  // Marcamos provisionalmente como agua hasta recibir respuesta
  disparosHechos[f][c] = 1;
  esMiTurno = false;
  actualizarVista();
  document.getElementById('log').textContent = 'Disparando...';
}

// ============ MENSAJERÍA ============
function manejarMensaje(data) {
  if (data.tipo === 'hola') {
    // El otro jugador nos saluda con su nombre
    rivalNombre = data.nombre;
    document.querySelectorAll('.nombreRival').forEach(e => e.textContent = rivalNombre);
    document.querySelectorAll('.nombreYo').forEach(e => e.textContent = miNombre);
  }
  else if (data.tipo === 'disparo') {
    const tocado = miTablero[data.f][data.c] === 1;
    disparosRecibidos[data.f][data.c] = tocado ? 2 : 1;
    conexion.send({ tipo: 'resultado', f: data.f, c: data.c, tocado });
    actualizarVista();
    document.getElementById('log').textContent =
      tocado ? `💥 ¡${rivalNombre} te ha dado!` : `💦 ${rivalNombre} ha fallado`;
    // Si me ha tocado, sigue siendo su turno; si no, pasa a mí
    esMiTurno = !tocado;
    actualizarVista();
    comprobarVictoria();
  }
  else if (data.tipo === 'resultado') {
    disparosHechos[data.f][data.c] = data.tocado ? 2 : 1;
    document.getElementById('log').textContent =
      data.tocado ? '🎯 ¡Impacto!' : '💦 Has fallado';
    // Si he tocado, sigo jugando; si no, pasa el turno
    esMiTurno = data.tocado;
    actualizarVista();
    comprobarVictoria();
  }
}

// ============ RED ============
function iniciarHost() {
  document.getElementById('estadoMenu').textContent = 'Conectando...';
  document.getElementById('btnCrear').disabled = true;
  peer = new Peer();
  peer.on('open', id => {
    soyHost = true;
    const url = location.origin + location.pathname + '?sala=' + id;
    document.getElementById('enlaceSala').innerHTML =
      'Comparte este enlace:<br><a href="' + url + '" style="color:#f1c40f;">' + url + '</a>';
    document.getElementById('estadoMenu').textContent = 'Esperando rival...';
  });
  peer.on('connection', c => {
    conexion = c;
    configurarConexion();
  });
  peer.on('error', err => alert('Error: ' + err.type));
}

function iniciarInvitado(idSala) {
  document.getElementById('estadoMenu').textContent = 'Conectando...';
  document.getElementById('btnUnirse').disabled = true;
  peer = new Peer();
  peer.on('open', () => {
    conexion = peer.connect(idSala);
    configurarConexion();
  });
  peer.on('error', err => alert('Error: ' + err.type));
}

function configurarConexion() {
  conexion.on('open', () => {
    // Enviamos nuestro nombre al rival
    conexion.send({ tipo: 'hola', nombre: miNombre });
    iniciarPartida();
  });
  conexion.on('data', manejarMensaje);
  conexion.on('close', () => {
    if (partidaIniciada) {
      document.getElementById('log').textContent = '⚠️ El rival se ha desconectado';
      partidaIniciada = false;
    }
  });
}

function iniciarPartida() {
  miTablero = crearTableroVacio();
  disparosRecibidos = crearTableroVacio();
  disparosHechos = crearTableroVacio();
  colocarBarcosAleatorios(miTablero);
  esMiTurno = soyHost; // El host empieza
  partidaIniciada = true;

  document.getElementById('pantallaSala').style.display = 'none';
  document.getElementById('pantallaJuego').style.display = 'block';
  actualizarVista();
}