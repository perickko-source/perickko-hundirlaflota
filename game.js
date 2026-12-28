// === Estado del juego ===
const TAM = 10;
const BARCOS = [5, 4, 3, 3, 2]; // tamaños de los barcos
let miTablero = [];     // 0=agua, 1=barco
let disparosRecibidos = []; // 0=sin disparo, 1=agua, 2=tocado
let disparosHechos = [];
let esMiTurno = false;
let soyHost = false;
let conexion = null;
let peer = null;

// === Inicializar tableros vacíos ===
function crearTableroVacio() {
  return Array.from({length: TAM}, () => Array(TAM).fill(0));
}

function colocarBarcosAleatorios(tablero) {
  BARCOS.forEach(tam => {
    let colocado = false;
    while (!colocado) {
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

// === Renderizado ===
function renderTablero(divId, datos, esEnemigo) {
  const div = document.getElementById(divId);
  div.innerHTML = '';
  for (let f = 0; f < TAM; f++) {
    for (let c = 0; c < TAM; c++) {
      const celda = document.createElement('div');
      celda.className = 'celda';
      if (!esEnemigo) {
        if (datos[f][c] === 1) celda.classList.add('barco');
      } else {
        if (datos[f][c] === 1) celda.classList.add('agua');
        else if (datos[f][c] === 2) celda.classList.add('tocado');
      }
      if (esEnemigo) {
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
    esMiTurno ? '🎯 Tu turno' : '⏳ Turno del rival';
}

// === Disparar ===
function disparar(f, c) {
  if (!esMiTurno || !conexion) return;
  if (disparosHechos[f][c] !== 0) return; // ya disparado
  conexion.send({ tipo: 'disparo', f, c });
  // Marcamos provisionalmente como agua hasta recibir respuesta
  disparosHechos[f][c] = 1;
  esMiTurno = false;
  actualizarVista();
}

// === Gestión de mensajes ===
function manejarMensaje(data) {
  if (data.tipo === 'disparo') {
    const tocado = miTablero[data.f][data.c] === 1;
    disparosRecibidos[data.f][data.c] = tocado ? 2 : 1;
    conexion.send({ tipo: 'resultado', f: data.f, c: data.c, tocado });
    esMiTurno = false;
    actualizarVista();
    document.getElementById('log').textContent =
      tocado ? '💥 ¡Te han dado!' : '💦 Agua...';
  } else if (data.tipo === 'resultado') {
    disparosHechos[data.f][data.c] = data.tocado ? 2 : 1;
    esMiTurno = true;
    actualizarVista();
    document.getElementById('log').textContent =
      data.tocado ? '🎯 ¡Impacto!' : '💦 Has fallado';
  }
}

// === Red con PeerJS ===
function iniciarHost() {
  peer = new Peer();
  peer.on('open', id => {
    soyHost = true;
    const url = location.origin + location.pathname + '?sala=' + id;
    document.getElementById('enlaceSala').innerHTML =
      'Comparte este enlace: <a href="' + url + '">' + url + '</a>';
    document.getElementById('estadoMenu').textContent = 'Esperando rival...';
  });
  peer.on('connection', c => {
    conexion = c;
    conexion.on('open', () => iniciarPartida());
    conexion.on('data', manejarMensaje);
  });
}

function iniciarInvitado(idSala) {
  peer = new Peer();
  peer.on('open', () => {
    conexion = peer.connect(idSala);
    conexion.on('open', () => iniciarPartida());
    conexion.on('data', manejarMensaje);
  });
}

function iniciarPartida() {
  miTablero = crearTableroVacio();
  disparosRecibidos = crearTableroVacio();
  disparosHechos = crearTableroVacio();
  colocarBarcosAleatorios(miTablero);
  // El host empieza
  esMiTurno = soyHost;
  document.getElementById('menu').style.display = 'none';
  document.getElementById('juego').style.display = 'block';
  actualizarVista();
}

// === Eventos del menú ===
document.getElementById('btnCrear').onclick = iniciarHost;
document.getElementById('btnUnirse').onclick = () => {
  const id = document.getElementById('inputSala').value.trim();
  if (id) iniciarInvitado(id);
};

// Auto-unirse si viene sala en la URL
const params = new URLSearchParams(location.search);
if (params.get('sala')) {
  document.getElementById('inputSala').value = params.get('sala');
  iniciarInvitado(params.get('sala'));
}