import * as data from './data.mjs';
import { androidIcons } from './android-icons.mjs';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const content = $('#dialog-content');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const options = (values, selected) => Object.entries(values).map(([value,label]) =>
  '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>').join('');

const state = { page:'inventory', search:'', category:'', low:false, articles:[], history:[], people:[], historyQuery:'', historyType:'' };
const sections = { inventory:'Inventario', history:'Historial', scan:'Escáner', files:'Excel y QR', users:'Usuarios' };
const icon = key => '<span class="android-icon" aria-hidden="true" style="--icon:url(&quot;' + androidIcons[key] + '&quot;)"></span>';
const actionIcons = { 'profile-photo':'photo', 'remove-profile-photo':'remove', 'change-password':'edit',
  logout:'logout', photo:'photo', edit:'edit', archive:'remove', 'remove-photo':'remove' };
const actionIcon = action => actionIcons[action] ? icon(actionIcons[action]) : '';
let user, profile, profileStop, articleStop, pageStop, scanner, cameraStart, noticeTimer;
let catalogReady = false;
let catalogError = '';
let pageStatus = '';
const admin = () => profile?.activo && profile.rol === 'ADMIN';
const writer = () => profile?.activo && ['ADMIN','PROFESORA'].includes(profile.rol);
const roleName = person => data.roles[person?.rol] || 'Sin asignar';
const searchKey = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const visible = () => state.articles.filter(item =>
  (!state.category || item.categoria === state.category) && (!state.low || data.low(item)) &&
  (!state.search || searchKey([data.name(item), item.referencia, item.proveedor, item.colorProveedor, item.composicion, data.locationOf(item)].join(' ')).includes(searchKey(state.search.trim())))
).sort((a,b) => String(a.categoria || '').localeCompare(String(b.categoria || ''),'es') || data.name(a).localeCompare(data.name(b),'es'));
const stock = (item, amount = item.stockActual ?? 0) => {
  const unit = String(item.unidadMedida || '').toLowerCase();
  const singular = { metros:'metro', unidades:'unidad', bobinas:'bobina' };
  return [data.number(amount),(amount === 1 ? singular[unit] || unit : unit)].filter(Boolean).join(' ');
};
const securePhoto = value => data.isTrustedImageUrl(value) ? value : '';
function notice(message) {
  $('#notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('#notice').textContent = ''; }, 5500);
}
function errorText(error) {
  if (['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(error?.code)) return 'El correo o la contraseña no son correctos.';
  if (error?.code === 'auth/email-already-in-use') return 'Este correo ya tiene una cuenta.';
  if (error?.code === 'auth/network-request-failed') return 'No se pudo conectar con Firebase de desarrollo.';
  if (error?.code === 'permission-denied') return 'Tu cuenta no tiene permiso para realizar esta operación en desarrollo.';
  return error?.message || String(error);
}
async function busy(element, task, status) {
  const buttons = element.matches('button') ? [element] : [...element.querySelectorAll('button')].filter(button => button.type === 'submit');
  buttons.forEach(button => { button.disabled = true; });
  if (status) status.textContent = '';
  try { await task(); }
  catch (error) { if (status?.isConnected) status.textContent = errorText(error); else notice(errorText(error)); }
  finally { buttons.forEach(button => { button.disabled = false; }); }
}
function bindForm(root, handler) {
  const form = root.querySelector('form');
  form.addEventListener('submit', event => {
    event.preventDefault();
    busy(form, () => handler(new FormData(form), form), form.querySelector('[role=alert]'));
  });
}
function title(heading, sub = '', buttons = '') {
  return '<header class="top"><div><h1>' + heading + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') +
    '</div><div class="actions">' + buttons + '</div></header>';
}
const button = (action,label,style = '') => '<button type="button" data-action="' + action + '" class="' + style + '">' + actionIcon(action) + label + '</button>';
const empty = message => '<div class="empty">' + esc(message) + '</div>';
function authScreen() {
  $('#sidebar').hidden = true;
  main.innerHTML = '<section class="login"><img class="login-logo" src="./icon-192.png" alt=""><h1>project-appweb-storage</h1><p class="muted">Gestión de inventario · Desarrollo</p>' +
    (user ? '<p>' + (profile ? (profile.pendienteAprobacion ? 'Tu cuenta está pendiente de aprobación por un administrador.' : 'Tu cuenta está desactivada.') : 'Cargando perfil. Si acabas de crear la cuenta, comprueba que tenga un perfil en desarrollo.') +
    '</p>' + button('logout','Cerrar sesión') :
    '<form class="stack"><label>Correo<input type="email" name="email" autocomplete="username" required></label><label>Contraseña<input type="password" name="password" autocomplete="current-password" required></label><button class="primary">Iniciar sesión</button><p class="error" role="alert"></p></form>' +
    button('register','¿No tienes cuenta? Regístrate como usuario','text-button') + button('reset','He olvidado mi contraseña','text-button')) + '</section>';
  if (!user) bindForm(main, async values => loginWith(values));
}
const loginWith = values => data.login(values.get('email').trim(),values.get('password'));
function toolbarAvatar() {
  const photo = securePhoto(profile.fotoUrl);
  return photo ? '<img class="toolbar-avatar" alt="" src="' + esc(photo) + '">' : icon('avatar');
}
function renderNav() {
  $('#sidebar').hidden = false;
  const identity = profile.nombre || user.email || 'Usuario';
  const photo = securePhoto(profile.fotoUrl);
  $('#logout').innerHTML = icon('logout') + 'Cerrar sesión';
  const toolbarProfile = $('.touch-actions [data-action=profile]');
  if (toolbarProfile) toolbarProfile.innerHTML = toolbarAvatar();
  const accountButton = $('#identity');
  accountButton.setAttribute('aria-label','Abrir perfil de ' + identity);
  accountButton.innerHTML = (photo ? '<img class="account-avatar" alt="" src="' + esc(photo) + '">' :
    '<span class="account-avatar">' + icon('avatar') + '</span>') +
    '<span class="account-label"><strong>' + esc(identity) + '</strong><small>' + esc(roleName(profile)) +
    '</small></span><span class="account-arrow" aria-hidden="true">›</span>';
  $('#navigation').innerHTML = Object.entries(sections).filter(([key]) => key !== 'users' || admin())
    .map(([key,label]) => '<button type="button" data-page="' + key + '" aria-label="' + label + '"' +
      (state.page === key ? ' aria-current="page"' : '') + '>' + icon(key) +
      '<span class="nav-label">' + label + '</span></button>').join('');
}
function inventory() {
  return '<section class="inventory" aria-labelledby="inventory-title"><header class="inventory-heading">' +
    '<div><h1 id="inventory-title">Inventario</h1><p class="muted">Existencias y ubicaciones del almacén</p></div>' +
    (admin() ? button('new','＋ Nuevo artículo','primary fab') : '') + '</header>' +
    '<div class="inventory-filters"><div class="inventory-controls">' +
    '<label class="inventory-search"><span>Buscar artículos</span><input id="search" type="search" placeholder="Nombre, referencia, color o ubicación" value="' +
    esc(state.search) + '"></label>' +
    '<label class="desktop-inventory"><span>Categoría</span><select id="inventory-category"></select></label>' +
    '<button class="desktop-inventory inventory-low" type="button" data-stock-filter aria-pressed="false">Bajo mínimos <span id="low-total"></span></button>' +
    '</div><div id="category-chips" class="chips touch-inventory"></div></div>' +
    '<p id="inventory-count" class="inventory-count" role="status"></p><div id="results"></div></section>';
}
function renderChips() {
  const target = $('#category-chips');
  const categories = [...new Set([...data.categories,'FORNITURAS',...state.articles.map(item => item.categoria).filter(Boolean)])];
  const scroll = target.scrollLeft;
  target.innerHTML = [['','Todas'],['!','Bajo mínimos'],...categories.map(value => [value,value])].map(([key,label]) =>
    '<button type="button" data-category="' + esc(key) + '" aria-pressed="' +
    (key === '!' ? state.low : state.category === key && (key !== '' || !state.low)) + '">' + esc(label) + '</button>').join('');
  target.scrollLeft = scroll;
  const selectCategory = $('#inventory-category');
  selectCategory.innerHTML = '<option value="">Todas las categorías</option>' +
    options(Object.fromEntries(categories.map(value => [value,value])),state.category);
  $('[data-stock-filter]').setAttribute('aria-pressed',String(state.low));
  $('#low-total').textContent = catalogReady ? state.articles.filter(data.low).length : '';
}
function articleStatus(item) {
  if ((item.stockActual ?? 0) <= 0) return ['out','Agotado'];
  return data.low(item) ? ['low','Bajo mínimos'] : ['available','Disponible'];
}
function articleImage(item, style) {
  const photo = securePhoto(item.imagenUrl);
  return photo ? '<img class="' + style + '" loading="lazy" alt="" src="' + esc(photo) + '">' :
    '<span class="' + style + ' article-placeholder">' + icon('inventory') + '</span>';
}
function desktopArticles(items) {
  return '<div class="inventory-table desktop-inventory"><table aria-label="Artículos del inventario"><thead><tr>' +
    '<th scope="col">Artículo</th><th scope="col">Categoría</th><th scope="col">Ubicación</th>' +
    '<th scope="col">Existencias</th><th scope="col">Estado</th></tr></thead><tbody>' + items.map(item => {
      const [kind,label] = articleStatus(item);
      return '<tr><th scope="row"><button type="button" class="table-article" data-open="' + esc(item.id) + '">' +
        articleImage(item,'inventory-thumb') + '<span><strong>' + esc(data.name(item)) + '</strong><small>' +
        esc(item.referencia || 'Sin referencia') + '</small></span></button></th><td>' +
        esc(item.categoria || 'General') + '</td><td>' + esc(data.locationOf(item) || 'Sin asignar') + '</td>' +
        '<td class="table-stock">' + esc(stock(item)) + '</td><td><span class="pill ' + kind + '">' +
        label + '</span></td></tr>';
    }).join('') + '</tbody></table></div>';
}
function touchArticles(items) {
  return '<div class="results touch-inventory">' + items.map(item => {
    const [kind,label] = articleStatus(item);
    return '<button type="button" class="article-card" data-open="' + esc(item.id) + '">' +
      articleImage(item,'article-image') + '<span class="article-content"><span class="article-top"><small class="category">' +
      esc(item.categoria || 'General') + '</small><span class="pill ' + kind + '">' + esc(stock(item)) +
      '</span></span><strong>' + esc(data.name(item)) + '</strong><small>' + esc(item.referencia || 'Sin referencia') +
      '</small><small>' + esc(data.locationOf(item) || 'Sin ubicación asignada') + '</small>' +
      (kind === 'available' ? '' : '<small class="stock-alert">' + label + '</small>') + '</span></button>';
  }).join('') + '</div>';
}
function renderArticles() {
  const result = $('#results');
  if (!result) return;
  renderChips();
  const items = visible();
  const total = state.articles.length;
  $('#inventory-count').textContent = catalogReady ? (items.length === total ? total + (total === 1 ? ' artículo' : ' artículos') :
    items.length + ' de ' + total + ' artículos') : '';
  if (!items.length) {
    result.innerHTML = empty(catalogError || (!catalogReady ? 'Cargando inventario…' :
      state.search.trim() || state.category || state.low ? 'No hay artículos con estos filtros.' : 'Aún no hay artículos en el inventario.'));
    return;
  }
  result.innerHTML = desktopArticles(items) + touchArticles(items);
}
function history() {
  return '<div class="toolbar"><input type="search" id="history-query" aria-label="Buscar movimientos" placeholder="Buscar por artículo, usuario u observaciones" value="' +
    esc(state.historyQuery) + '"></div><div id="history-chips" class="chips"></div><div id="history-results"></div>';
}
function renderHistory() {
  const results = $('#history-results');
  if (!results) return;
  $('#history-chips').innerHTML = Object.entries({'':'Todos', SALIDA_CONSUMO:'Consumos', ENTRADA:'Entradas', PRESTAMO:'Préstamos', DEVOLUCION:'Devoluciones', AJUSTE:'Ajustes'})
    .map(([key,label]) => '<button type="button" data-history-type="' + key + '" aria-pressed="' + (key === state.historyType) + '">' + label + '</button>').join('');
  const items = state.history.filter(item => (!state.historyType || item.tipo === state.historyType) &&
    searchKey([item.articuloNombre,item.usuarioNombre,item.observaciones].join(' ')).includes(searchKey(state.historyQuery.trim())));
  results.innerHTML = pageStatus || !items.length ? empty(pageStatus || 'No hay movimientos registrados con estos filtros.') :
    '<div class="history-list">' + items.map(item => {
      const sign = ['SALIDA_CONSUMO','PRESTAMO'].includes(item.tipo) ? '−' : ['ENTRADA','DEVOLUCION'].includes(item.tipo) ? '+' : '';
      return '<article class="panel history-card"><div class="article-top"><span class="pill">' + esc(data.types[item.tipo] || item.tipo) +
        '</span><small>' + esc(item.fecha?.toDate().toLocaleString('es-ES') || 'Reciente') + '</small></div><strong>' +
        esc(item.articuloNombre || 'Artículo') + ' · ' + esc(item.categoria) + '</strong><p>Cantidad: ' + sign +
        esc(data.number(item.cantidad)) + ' · Stock resultante: ' + esc(data.number(item.stockResultante)) +
        '</p><small>Usuario: ' + esc(item.usuarioNombre || 'Desconocido') + '</small>' +
        (item.observaciones ? '<p>' + esc(item.observaciones) + '</p>' : '') + '</article>';
    }).join('') + '</div>';
}
function people() {
  return title('Usuarios','Administra el acceso al inventario de desarrollo.',button('person-new','Añadir usuario','primary')) +
    (pageStatus || !state.people.length ? empty(pageStatus || 'No hay usuarios.') : '<div class="panel" style="padding:0">' +
      state.people.map(person => '<div class="user-row"><div><strong>' + esc(person.nombre || person.email) + '</strong><br><small>' +
        esc(person.email) + '</small></div><div>' + esc(roleName(person)) + '<br><small>' + (person.activo ? 'Activo' : person.pendienteAprobacion ? 'Pendiente' : 'Desactivado') +
        '</small></div><button data-person="' + esc(person.id) + '">Editar</button></div>').join('') + '</div>');
}
function scan() {
  return title('Escáner QR','Abre una ficha con la cámara o escribe la referencia de su etiqueta.') +
    '<section class="panel stack"><div id="reader"></div><div class="actions">' + button('camera','Activar / detener cámara','primary') + button('flash','Linterna') +
    filePicker('Leer desde una imagen','scan','JPG, PNG u otra imagen','id="qr-file" accept="image/*"') +
    '</div><form class="stack"><label>Referencia o código<input name="code" required></label>' +
    '<button class="primary">Buscar artículo</button><p class="error" role="alert"></p></form></section>';
}
function files() {
  return '<section class="files-workspace" aria-label="Excel y QR">' +
    '<section class="files-feature"><div><h1>Etiquetas QR para el almacén</h1>' +
      '<p>Genera un PDF A4 con ocho etiquetas por hoja para identificar los artículos y sus ubicaciones.</p>' +
      button('print-all','Generar PDF de etiquetas','primary') + '</div>' +
      '<div class="files-sheet" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>' +
    '<div class="files-operations"><section class="panel files-operation"><h2>Exportar inventario</h2>' +
      '<p>Descarga el catálogo completo con las existencias y ubicaciones.</p><div class="files-buttons">' +
      button('xlsx','Descargar Excel','primary') + button('csv','Descargar CSV') + '</div></section>' +
    (admin() ? '<section class="panel files-operation"><h2>Importar inventario</h2>' +
      '<p>Revisa las altas y actualizaciones antes de aplicar los cambios al almacén.</p>' +
      filePicker('Elegir archivo de inventario','files','Excel o CSV','id="import-file" accept=".xlsx,.xls,.csv"') + '</section>' : '') +
    '</div></section>';
}
function render() {
  if (!profile?.activo) { authScreen(); return; }
  renderNav();
  const views = { inventory, history, users:people, scan, files };
  main.innerHTML = '<div class="page"><div class="app-bar"><div><strong>' +
    ({inventory:'Inventario',history:'Historial de Movimientos',scan:'Escáner',files:'Excel y Etiquetas QR',users:'Gestión de Usuarios'})[state.page] +
    '</strong><small>Gestión de almacén</small></div><div class="actions touch-actions">' +
    '<button type="button" data-page="scan" aria-label="Escáner" title="Escáner">' + icon('scan') + '</button>' +
    '<button type="button" data-action="profile" aria-label="Mi perfil" title="Mi perfil">' +
    toolbarAvatar() +
    '</button>' +
    '</div></div>' + views[state.page]() + '</div>';
  if (state.page === 'history') renderHistory();
  if (state.page === 'inventory') renderArticles();
  if (state.page === 'scan') bindForm(main, values => resolveCode(values.get('code')));
}
function go(page) {
  if (!Object.hasOwn(sections,page) || (page === 'users' && !admin())) return;
  if (state.page === 'scan') stopCamera();
  pageStop?.();
  pageStop = null;
  state.page = page;
  pageStatus = ['users','history'].includes(page) ? 'Cargando…' : '';
  render();
  const failed = error => { pageStatus = errorText(error); if (page === 'history') renderHistory(); else render(); };
  if (page === 'history') pageStop = data.watchHistory(items => { state.history = items; pageStatus = ''; renderHistory(); },failed);
  if (page === 'users') pageStop = data.watchPeople(items => { state.people = items.sort((a,b) => Number(Boolean(b.activo)) - Number(Boolean(a.activo)) || String(a.nombre || a.email || '').localeCompare(String(b.nombre || b.email || ''),'es')); pageStatus = ''; render(); },failed);
}
let detailId;
let returnToDialog;
function modal(heading, body, parent) {
  detailId = null;
  returnToDialog = parent;
  content.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + esc(heading) +
    '</h2><button type="button" aria-label="' + (parent ? 'Volver' : 'Cerrar ventana') + '" data-action="close">×</button></div>' + body;
  if (!dialog.open) dialog.showModal();
  else content.querySelector('[data-action=close]').focus();
}
function dismissDialog() {
  if (returnToDialog) returnToDialog();
  else dialog.close();
}
dialog.addEventListener('cancel', event => {
  if (event.target !== dialog || !returnToDialog) return;
  event.preventDefault();
  dismissDialog();
});
function returnToArticle(id) {
  return () => {
    if (state.articles.some(item => item.id === id)) detail(id);
    else dialog.close();
  };
}
const status = '<p class="error" role="alert"></p>';
const form = (body,label) => '<form class="stack">' + body + '<button class="primary">' + label + '</button>' + status + '</form>';
const field = (label,key,value = '', attributes = '') => '<label>' + esc(label) + '<input name="' + esc(key) +
  '" value="' + esc(value) + '" ' + attributes + '></label>';
const select = (label,key,items,selected) => '<label>' + esc(label) + '<select name="' + key + '">' +
  options(items,selected) + '</select></label>';
const textArea = (label,key,value = '') => '<label>' + esc(label) + '<textarea name="' + key + '" rows="3">' + esc(value) + '</textarea></label>';
const actionItem = (action,label,id,style = '') => '<button type="button" class="' + style + '" data-action="' + action + '" data-id="' +
  esc(id) + '">' + actionIcon(action) + label + '</button>';
function detailGroup(heading, fields) {
  const entries = fields.filter(([,value]) => value !== '' && value != null);
  return entries.length ? '<section class="detail-group"><h3>' + heading + '</h3><dl>' + entries.map(([label,value]) =>
    '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl></section>' : '';
}
function detail(id) {
  const item = state.articles.find(article => article.id === id);
  if (!item) throw new Error('El artículo ya no está disponible.');
  const [kind,label] = articleStatus(item);
  const currentDetail = detailId === id && dialog.open;
  const previousScroll = currentDetail ? $('.article-detail-main')?.scrollTop : 0;
  const focusedAction = currentDetail ? document.activeElement?.dataset?.action : '';
  const writeActions = writer() ? actionItem('photo',item.imagenUrl ? 'Cambiar foto' : 'Añadir foto',id) : '';
  const adminActions = admin() ? actionItem('edit','Editar ficha',id) + actionItem('archive','Archivar',id,'danger') : '';
  const moveAction = writer() ? actionItem('move','Registrar movimiento',id,'primary') : '';
  const qrAction = actionItem('qr','Etiqueta QR',id);
  const hasPhoto = securePhoto(item.imagenUrl);
  const menuOpen = currentDetail && $('.detail-menu')?.open;
  const tools = '<div class="detail-desktop-tools">' + qrAction + (adminActions ?
    '<details class="detail-menu"' + (menuOpen ? ' open' : '') + '><summary aria-label="Más acciones" title="Más acciones">⋯</summary>' +
    '<div class="detail-menu-items">' + adminActions + '</div></details>' : '') + '</div>';
  const photo = hasPhoto ? '<img class="detail-photo" alt="Foto del artículo" src="' + esc(hasPhoto) + '">' : '';
  modal(data.name(item), '<div class="article-detail"><div class="article-detail-main">' +
    '<div class="detail-meta"><span class="category">' + esc(item.categoria || 'General') + '</span><span>' +
    esc(item.referencia || 'Sin referencia') + '</span>' + tools + '</div><div class="detail-overview">' +
    '<section class="detail-stock"><span>Existencias</span><strong>' + esc(stock(item)) + '</strong>' +
    '<span class="pill ' + kind + '">' + label + '</span><small>Mínimo: ' + esc(stock(item,item.stockMinimo ?? 0)) + '</small></section>' +
    '<section class="detail-location"><span>Ubicación</span><strong>' +
    esc(data.locationOf(item) || 'Sin asignar') + '</strong></section></div>' +
    (moveAction ? '<div class="detail-desktop-move">' + moveAction + '</div>' : '') +
    (photo || writeActions ? '<div class="detail-image-area">' + photo +
      (writeActions ? '<div class="detail-desktop-photo">' + writeActions + '</div>' : '') + '</div>' : '') +
    detailGroup('Datos del artículo', [['Color',item.color],['Composición',item.composicion],['Ancho útil',item.anchoUtil],
      ['Formato ancho',item.formatoAncho],['Rollos',item.numRollos],['Precio por metro',item.precioPorMetro]]) +
    detailGroup('Proveedor', [['Nombre',item.proveedor],['Referencia',item.referenciaProveedor],['Código de color',item.colorProveedor]]) +
    (item.observaciones ? '<section class="detail-group detail-notes"><h3>Observaciones</h3><p>' + esc(item.observaciones) + '</p></section>' : '') +
    '</div><div class="article-detail-actions"><div class="detail-primary-actions">' +
    moveAction + qrAction +
    '</div>' + (writeActions || adminActions ? '<div class="detail-secondary-actions">' + writeActions + adminActions + '</div>' : '') +
    '</div></div>');
  detailId = id;
  if (previousScroll) $('.article-detail-main').scrollTop = previousScroll;
  if (focusedAction) [...content.querySelectorAll('[data-action]')].find(button => button.dataset.action === focusedAction && button.getClientRects().length)?.focus({preventScroll:true});
}
const numberFields = new Set(['anchoUtil','numRollos','stockMinimo','precioPorMetro']);
function edit(id) {
  const item = state.articles.find(article => article.id === id) || {};
  const fields = data.sheetFields.filter(([,key]) => !id || key !== 'stockActual');
  const markup = fields.map(([label,key]) => {
    if (key === 'categoria') return select(label,key,Object.fromEntries([...new Set([...data.categories,...(item.categoria ? [item.categoria] : [])])].map(value => [value,value])),item[key]);
    if (key === 'unidadMedida') return select(label,key,{ METROS:'Metros', UNIDADES:'Unidades', BOBINAS:'Bobinas' },item[key] || 'UNIDADES');
    if (key === 'observaciones') return '<div class="wide">' + textArea(label,key,item[key]) + '</div>';
    const value = key.startsWith('ubicacion.') ? item.ubicacion?.[key.split('.')[1]] : item[key];
    return field(label,key,value,numberFields.has(key) || key === 'stockActual' ? 'type="number" min="0" step="any"' : key === 'articulo' ? 'required' : '');
  }).join('');
  modal(id ? 'Editar ficha' : 'Nuevo artículo',form(photoFields('Foto del artículo') + '<div class="form-grid">' + markup + '</div>','Guardar artículo'),
    id ? returnToArticle(id) : undefined);
  bindForm(content,async (values, currentForm) => {
    const result = { ubicacion:{ ...item.ubicacion } };
    for (const [key,value] of values) {
      if (typeof value !== 'string' || (id && key === 'stockActual')) continue;
      if (key.startsWith('ubicacion.')) result.ubicacion[key.split('.')[1]] = value.trim();
      else if (numberFields.has(key) || key === 'stockActual') result[key] = !value && ['anchoUtil','precioPorMetro'].includes(key) ? null : Number(value);
      else result[key] = value.trim();
    }
    if (!result.articulo) throw new Error('Escribe el nombre del artículo.');
    const file = selectedPhoto(values);
    if (file) result.imagenUrl = await data.uploadImage(file);
    await data.saveArticle(result,id);
    if (currentForm.isConnected && dialog.open) dismissDialog();
    notice('Artículo guardado.');
  });
}
function movement(id) {
  const item = state.articles.find(article => article.id === id);
  const kinds = { SALIDA_CONSUMO:'Salida (Consumo)', ENTRADA:'Entrada (Reposición)', PRESTAMO:'Préstamo',
    DEVOLUCION:'Devolución', AJUSTE:'Ajuste / Recuento' };
  const choices = Object.entries(kinds).map(([key,label],index) =>
    '<label class="radio"><input type="radio" name="type" value="' + key + '"' + (index === 0 ? ' checked' : '') + '> ' + label + '</label>').join('');
  modal('Registrar movimiento',form('<p>Stock actual: <strong>' + esc(stock(item)) +
    '</strong></p><fieldset><legend>Tipo de movimiento</legend>' + choices + '</fieldset>' +
    field('Cantidad (stock final si es ajuste)','amount','','inputmode="decimal" required') +
    textArea('Observaciones','note'),'Guardar movimiento'),returnToArticle(id));
  bindForm(content,async (values, currentForm) => {
    await data.move(id,values.get('type'),Number(values.get('amount').trim().replace(',','.')),values.get('note'),user,profile);
    if (currentForm.isConnected && dialog.open) dismissDialog();
    notice('Movimiento registrado.');
  });
}
function photo(id) {
  const item = state.articles.find(article => article.id === id);
  const replacing = Boolean(securePhoto(item.imagenUrl));
  modal(replacing ? 'Cambiar foto del artículo' : 'Añadir foto del artículo',
    photoPreview(item.imagenUrl) + form(photoFields('Imagen'),replacing ? 'Reemplazar foto' : 'Guardar foto') +
    (replacing ? actionItem('remove-photo','Quitar foto actual',id,'danger') : ''),returnToArticle(id));
  bindForm(content,async (values, currentForm) => {
    const file = selectedPhoto(values);
    if (!file) throw new Error('Selecciona o toma una foto.');
    const url = await data.uploadImage(file);
    await data.updateImage(id,url);
    if (currentForm.isConnected && dialog.open) dismissDialog();
    notice('Foto actualizada.');
  });
}
function editPerson(id) {
  if (!admin()) throw new Error('Esta acción requiere el rol de ADMIN.');
  const person = state.people.find(item => item.id === id);
  if (id && !person) throw new Error('El usuario ya no está disponible.');
  const own = id === user.uid;
  const stateAction = person && !own ? actionItem('person-status',
    icon(person.activo ? 'remove' : 'add') + (person.activo ? 'Desactivar cuenta' : person.pendienteAprobacion ? 'Aprobar cuenta' : 'Reactivar cuenta'),id,
    person.activo ? 'danger' : '') : '';
  modal(person ? 'Editar usuario' : 'Añadir usuario',form(
    field('Nombre','name',person?.nombre,'required') + (person ? '<p>' + esc(person.email) + '</p>' :
      field('Correo','email','','type="email" required') + field('Contraseña inicial','password','','type="password" minlength="8" required')) +
    (own ? '<p class="muted">Rol: ' + esc(roleName(person)) + '. Gestiona los roles y el acceso de las demás cuentas.</p>' :
      select('Rol','role',data.roles,person?.rol)),'Guardar usuario') + stateAction);
  bindForm(content,async (values, currentForm) => {
    if (!admin()) throw new Error('Esta acción requiere el rol de ADMIN.');
    const fields = { nombre:values.get('name').trim() };
    if (!fields.nombre) throw new Error('Escribe el nombre.');
    if (!own) {
      fields.rol = values.get('role');
      if (!Object.hasOwn(data.roles,fields.rol)) throw new Error('Selecciona un rol válido.');
    }
    if (person) await data.updatePerson(id,fields);
    else await data.createPerson(values.get('email').trim(),values.get('password'),{...fields,activo:true});
    if (currentForm.isConnected && dialog.open) dialog.close();
    notice('Usuario guardado.');
  });
}
function confirmPersonStatus(id) {
  if (!admin() || user.uid === id) throw new Error('Esta acción requiere otra cuenta de administración.');
  const person = state.people.find(item => item.id === id);
  if (!person) throw new Error('El usuario ya no está disponible.');
  const active = !person.activo;
  const verb = active ? (person.pendienteAprobacion ? 'Aprobar' : 'Reactivar') : 'Desactivar';
  modal(verb + ' cuenta',form('<p>' + (active ? 'Se restablecerá el acceso de ' : 'Se retirará el acceso de ') +
    '<strong>' + esc(person.nombre || person.email) + '</strong>.' +
    (active ? '' : ' Se conservará su historial de movimientos.') + '</p>',verb + ' cuenta'),() => editPerson(id));
  bindForm(content,async (_values, currentForm) => {
    if (!admin() || user.uid === id) throw new Error('Esta acción requiere otra cuenta de administración.');
    await data.updatePerson(id,{activo:active,pendienteAprobacion:false});
    if (currentForm.isConnected && dialog.open) dialog.close();
    notice(active ? (person.pendienteAprobacion ? 'Cuenta aprobada.' : 'Cuenta reactivada.') : 'Cuenta desactivada.');
  });
}
function account() {
  const photo = securePhoto(profile.fotoUrl);
  modal('Mi perfil','<div class="profile-header">' + (photo ? '<img class="avatar" src="' + esc(photo) + '" alt="">' :
    '<div class="avatar">' + icon('avatar') + '</div>') +
    '<div><strong>' + esc(profile.nombre || user.email) + '</strong><p>' + esc(user.email) +
    '</p><span class="pill">' + esc(roleName(profile)) + '</span></div></div>' +
    form(field('Nombre','name',profile.nombre,'required'),'Guardar nombre') + '<div class="profile-actions">' +
    button('profile-photo',photo ? 'Cambiar foto de perfil' : 'Añadir foto de perfil') +
    (photo ? button('remove-profile-photo','Quitar foto de perfil') : '') +
    button('change-password','Cambiar contraseña') + button('logout','Cerrar sesión','danger touch-logout') + '</div>');
  bindForm(content,async values => {
    const nombre = values.get('name').trim();
    if (!nombre) throw new Error('Escribe un nombre.');
    await data.updatePerson(user.uid,{ nombre });
    dialog.close();
    notice('Perfil actualizado.');
  });
}
const libraries = new Map();
function loadScript(url, symbol, integrity) {
  if (window[symbol]) return Promise.resolve(window[symbol]);
  if (!libraries.has(url)) {
    const promise = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = url;
      if (integrity) {
        script.integrity = integrity;
        script.crossOrigin = 'anonymous';
      }
      script.onload = () => window[symbol] ? resolve(window[symbol]) : reject(new Error('La herramienta no se pudo inicializar.'));
      script.onerror = () => reject(new Error('No se pudo cargar la herramienta.'));
      document.head.append(script);
    });
    libraries.set(url,promise);
    promise.catch(() => libraries.delete(url));
  }
  return libraries.get(url);
}
const sheet = () => loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX',
  'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT');
const qrLibrary = async () => {
  const factory = await loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js','qrcode',
    'sha384-e9EFD6BGC90bkW9aDV5xbbBfzwN7G8YImHao2lfLVKV/hPB0E0go+H3I64h7oHtA');
  factory.stringToBytes = value => Array.from(new TextEncoder().encode(value));
  return factory;
};
const scanLibrary = () => loadScript('https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js','Html5Qrcode',
  'sha384-c9d8RFSL+u3exBOJ4Yp3HUJXS4znl9f+z66d1y54ig+ea249SpqR+w1wyvXz/lk+');
function requireCatalog() {
  if (!catalogReady) throw new Error(catalogError || 'Espera a que se cargue el catálogo.');
}
function presentFile(file, parent) {
  modal('Archivo listo','<p>' + esc(file.name) + '</p><div class="actions">' + button('download-file','Guardar en descargas','primary') +
    (navigator.canShare?.({files:[file]}) ? button('share-file','Compartir archivo') : '') + '</div>',parent);
  pendingFile = file;
}
let pendingFile;
function downloadFile() {
  const url = URL.createObjectURL(pendingFile);
  Object.assign(document.createElement('a'),{href:url,download:pendingFile.name}).click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
async function shareFile() {
  try { await navigator.share({files:[pendingFile],title:pendingFile.name}); }
  catch (error) { if (error.name !== 'AbortError') throw error; }
}
async function exportFile(format) {
  requireCatalog();
  const origin = $('.files-workspace');
  const xlsx = await sheet();
  if (!origin?.isConnected) return;
  const articles = [...state.articles].sort((a,b) => data.name(a).localeCompare(data.name(b),'es'));
  const toSheet = items => {
    const rows = [data.sheetFields.map(([label]) => label),...items.map(item => data.sheetFields.map(([,key]) => {
      const value = key.split('.').reduce((entry,part) => entry?.[part],item) ?? '';
      return format === 'csv' && typeof value === 'string' && /^[\s\uFEFF]*(?:[=+@-]|[\t\r\n])/.test(value) ? "'" + value : value;
    }))];
    return xlsx.utils.aoa_to_sheet(rows);
  };
  if (format === 'csv') {
    presentFile(new File(['\uFEFF',xlsx.utils.sheet_to_csv(toSheet(articles),{FS:';'})],'inventario.csv',{type:'text/csv'}));
    return;
  }
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book,toSheet(articles),'Inventario');
  for (const category of data.categories) xlsx.utils.book_append_sheet(book,toSheet(articles.filter(item => item.categoria === category)),category);
  presentFile(new File([xlsx.write(book,{bookType:'xlsx',type:'array'})],'inventario.xlsx',
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
}
async function prepareImport(file) {
  requireCatalog();
  const origin = $('.files-workspace');
  const xlsx = await sheet();
  const workbook = xlsx.read(await file.arrayBuffer());
  const rows = data.parseCatalog(workbook,xlsx,await data.listAllArticles());
  if (!origin?.isConnected || !admin()) return;
  const changes = rows.filter(row => row.id).length;
  modal('Confirmar importación',form('<p>' + (rows.length - changes) + ' altas y ' + changes +
    ' actualizaciones. Comprueba el archivo antes de aplicar estos cambios al inventario de desarrollo.</p>','Importar artículos'));
  bindForm(content,async (_values, currentForm) => {
    await data.importCatalog(rows,user,profile);
    if (currentForm.isConnected && dialog.open) dialog.close();
    notice('Importación completada.');
  });
}
function qrValue(item) {
  const reference = item.referencia?.trim();
  // Keep printed codes readable by using the article ID for exceptionally long references.
  return reference && new TextEncoder().encode(reference).length <= 220 ? reference : item.id;
}
function drawQr(Qr,item) {
  const qr = Qr(0,'M');
  qr.addData(qrValue(item),'Byte');
  qr.make();
  const modules = qr.getModuleCount();
  const scale = 4;
  const quietZone = 4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (modules + quietZone * 2) * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#000';
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row,col)) ctx.fillRect((col+quietZone)*scale,(row+quietZone)*scale,scale,scale);
    }
  }
  return canvas;
}
function labelReference(item) { return item.referencia?.trim() || item.id; }
function showLabel(item,Qr) {
  const qr = drawQr(Qr,item);
  modal('Etiqueta QR para almacén','<div class="label-preview"><img class="qr" alt="Código QR" src="' + qr.toDataURL() +
    '"><div><span class="category">' + esc(item.categoria) + '</span><h3>' + esc(data.name(item)) + '</h3><p>' +
    esc(labelReference(item)) + '</p><p>' + esc(data.locationOf(item)) + '</p></div></div><div class="actions">' +
    actionItem('print-one','Preparar PDF',item.id,'primary') + actionItem('label-image','Guardar o compartir imagen',item.id) +
    '</div>',returnToArticle(item.id));
}
async function previewLabel(item) {
  if (!item) throw new Error('El artículo ya no está disponible.');
  const Qr = await qrLibrary();
  if (dialog.open && detailId === item.id) showLabel(item,Qr);
}
async function labelImage(item) {
  if (!item) throw new Error('El artículo ya no está disponible.');
  const origin = content.firstElementChild;
  const Qr = await qrLibrary();
  const canvas = document.createElement('canvas');
  canvas.width = 750;
  canvas.height = 370;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,750,370);
  ctx.fillStyle = '#182641';
  ctx.fillRect(0,0,750,54);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 23px sans-serif';
  ctx.fillText('project-appweb-storage',24,35);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(drawQr(Qr,item),25,78,250,250);
  ctx.fillStyle = '#182641';
  ctx.fillText(data.name(item),298,115,420);
  ctx.font = '20px sans-serif';
  [labelReference(item),data.locationOf(item),item.categoria,item.proveedor].filter(Boolean).forEach((line,index) =>
    ctx.fillText(line,298,158+index*33,420));
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob) throw new Error('No se pudo generar la imagen.');
  if (dialog.open && origin?.isConnected) presentFile(new File([blob],'etiqueta-qr.png',{type:'image/png'}),() => showLabel(item,Qr));
}
async function pdfLabels(items, single = false) {
  const origin = single ? content.firstElementChild : $('.files-workspace');
  if (!items.length) throw new Error('No hay artículos para etiquetar.');
  const [Qr,{jsPDF}] = await Promise.all([qrLibrary(),
    loadScript('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js','jspdf',
      'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3')]);
  const pdf = new jsPDF({format:'a4',unit:'mm'});
  for (const [i,item] of items.entries()) {
    if (i && i%8 === 0) pdf.addPage();
    const x = 9 + i%2*98;
    const y = 9 + Math.floor(i%8/2)*70;
    pdf.setDrawColor(110,115,128);
    pdf.roundedRect(x,y,94,66,2,2);
    pdf.setTextColor(24,38,65);
    pdf.setFontSize(8);
    pdf.text('project-appweb-storage',x+4,y+7);
    pdf.text(String(item.categoria || ''),x+90,y+7,{align:'right'});
    pdf.line(x+4,y+10,x+90,y+10);
    pdf.addImage(drawQr(Qr,item).toDataURL(),'PNG',x+4,y+14,31,31);
    pdf.setFontSize(11);
    pdf.text(pdf.splitTextToSize(data.name(item),52).slice(0,2),x+38,y+17);
    pdf.setFontSize(9);
    [labelReference(item),data.locationOf(item),item.color,item.proveedor,item.composicion].filter(Boolean).forEach((line,index) =>
      pdf.text(pdf.splitTextToSize(String(line),52)[0],x+38,y+30+index*5));
  }
  if (!origin?.isConnected || (single && !dialog.open)) return;
  presentFile(new File([pdf.output('blob')],single ? 'etiqueta-qr.pdf' : 'etiquetas-qr-a4.pdf',{type:'application/pdf'}),
    single ? () => showLabel(items[0],Qr) : undefined);
}
async function stopCamera() {
  const running = scanner;
  const pending = cameraStart;
  scanner = null;
  torchOn = false;
  cameraStart = null;
  if (!running) return;
  try {
    await pending;
    if (running.isScanning) await running.stop();
    running.clear();
  } catch { /* The camera may have been denied or already removed. */ }
}
async function resolveCode(raw) {
  requireCatalog();
  const code = String(raw).trim();
  if (!code) throw new Error('Escribe una referencia o escanea un código.');
  const direct = state.articles.find(item => item.id === code);
  const matches = direct ? [direct] : state.articles.filter(item => item.referencia?.trim() === code);
  if (!matches.length) throw new Error('No se encontró un artículo con el código «' + code + '».');
  await stopCamera();
  if (matches.length === 1) detail(matches[0].id);
  else modal('Selecciona un artículo','<div class="stack">' +
    matches.map(item => '<button data-open="' + esc(item.id) + '">' + esc(data.name(item)) + '</button>').join('') + '</div>');
}
async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('La cámara requiere HTTPS o una conexión local.');
  if (scanner) { await stopCamera(); notice('Cámara detenida.'); return; }
  const Scanner = await scanLibrary();
  if (state.page !== 'scan' || !profile?.activo) return;
  const current = new Scanner('reader');
  scanner = current;
  let last;
  cameraStart = current.start({ facingMode:'environment' },{ fps:8, qrbox:(width,height) => ({width:Math.floor(width*.7),height:Math.floor(height*.6)}) }, raw => {
    if (raw === last || scanner !== current) return;
    last = raw;
    resolveCode(raw).catch(error => notice(errorText(error)));
  }, () => {});
  try {
    await cameraStart;
    if (scanner === current) notice('Cámara activa. Pulsa el botón para detenerla.');
  } catch {
    if (scanner === current) { scanner = null; cameraStart = null; }
    throw new Error('No se pudo abrir la cámara. Comprueba los permisos o usa una imagen.');
  }
}
async function scanFile(file) {
  const Scanner = await scanLibrary();
  await stopCamera();
  if (state.page !== 'scan' || !profile?.activo) return;
  const instance = new Scanner('reader');
  try { await resolveCode(await instance.scanFile(file,false)); }
  finally { instance.clear(); }
}
const actions = {
  close: dismissDialog, logout:data.logout, profile:account, register, 'profile-photo':profilePhoto, 'remove-profile-photo':() => removePhoto(), 'remove-photo':removePhoto, 'change-password':changePassword, flash:toggleFlash, new:() => edit(),
  edit, move:movement, photo, 'person-new':() => editPerson(), 'person-status':confirmPersonStatus, camera:startCamera,
  xlsx:() => exportFile('xlsx'), csv:() => exportFile('csv'),
  qr:id => previewLabel(state.articles.find(item => item.id === id)),
  'print-one':id => pdfLabels(state.articles.filter(item => item.id === id),true),
  'label-image':id => labelImage(state.articles.find(item => item.id === id)),
  'print-all':() => { requireCatalog(); return pdfLabels(state.articles); },
  'download-file':downloadFile, 'share-file':shareFile,
  reset:() => {
    modal('Restablecer contraseña',form(field('Correo','email',user?.email || main.querySelector('[name=email]')?.value,
      'type="email" required'),'Enviar enlace'),dialog.open && profile?.activo ? account : undefined);
    bindForm(content,async (values, currentForm) => {
      await data.resetPassword(values.get('email').trim());
      if (currentForm.isConnected && dialog.open) dismissDialog();
      notice('Si la cuenta existe, recibirás un enlace de restablecimiento.');
    });
  },
  archive:id => {
    modal('Archivar artículo',form('<p>El artículo dejará de aparecer en el inventario. Sus movimientos seguirán en el historial.</p>','Archivar artículo'),returnToArticle(id));
    bindForm(content,async (_values, currentForm) => {
      await data.archiveArticle(id);
      if (currentForm.isConnected && dialog.open) dialog.close();
      notice('Artículo archivado.');
    });
  }
};
document.addEventListener('click',event => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.id === 'logout') { busy(target,actions.logout); return; }
  if (target.hasAttribute('data-stock-filter')) {
    state.low = !state.low;
    renderArticles();
    return;
  }
  if (target.hasAttribute('data-category')) {
    const category = target.dataset.category;
    state.low = category === '!';
    state.category = state.low ? '' : category;
    renderArticles();
    [...document.querySelectorAll('[data-category]')].find(item => item.dataset.category === category)?.focus();
    return;
  }
  if (target.hasAttribute('data-history-type')) {
    state.historyType = target.dataset.historyType;
    renderHistory();
    [...document.querySelectorAll('[data-history-type]')].find(item => item.dataset.historyType === state.historyType)?.focus();
    return;
  }
  if (target.dataset.page) go(target.dataset.page);
  else if (target.dataset.open) busy(target,() => detail(target.dataset.open));
  else if (target.dataset.person && admin()) editPerson(target.dataset.person);
  else if (Object.hasOwn(actions,target.dataset.action)) busy(target,() => actions[target.dataset.action](target.dataset.id));
});
main.addEventListener('input',event => {
  if (event.target.id === 'history-query') { state.historyQuery = event.target.value; renderHistory(); }
  if (event.target.id === 'search') { state.search = event.target.value; renderArticles(); }
});
main.addEventListener('change',event => {
  const el = event.target;
  if (el.id === 'inventory-category') {
    state.category = el.value;
    renderArticles();
    return;
  }
  if (!el.files?.length) return;
  const file = el.files[0];
  const task = el.id === 'import-file' && admin() ? prepareImport(file) : el.id === 'qr-file' ? scanFile(file) : null;
  if (task) task.catch(error => notice(errorText(error))).finally(() => {
    if (el.files[0] !== file) return;
    el.value = '';
    updatePicker(el);
  });
});
data.observeUser(next => {
  profileStop?.();
  articleStop?.();
  pageStop?.();
  stopCamera();
  if (dialog.open) dialog.close();
  user = next;
  profile = null;
  profileStop = articleStop = pageStop = null;
  Object.assign(state,{ page:'inventory',search:'',category:'',low:false,articles:[],history:[],people:[],historyQuery:'',historyType:'' });
  catalogReady = false;
  catalogError = '';
  authScreen();
  if (!next) return;
  profileStop = data.watchProfile(next.uid, updated => {
    const accessChanged = profile?.activo !== updated?.activo || profile?.rol !== updated?.rol;
    profile = updated;
    if (!updated?.activo) {
      articleStop?.();
      pageStop?.();
      articleStop = pageStop = null;
      catalogReady = false;
      state.page = 'inventory';
      state.articles = [];
      stopCamera();
      if (dialog.open) dialog.close();
      authScreen();
      if (!updated) main.querySelector('.login p:nth-of-type(2)').textContent = 'Tu cuenta no tiene un perfil en Firebase de desarrollo.';
      return;
    }
    if (accessChanged && dialog.open) dialog.close();
    if (!admin() && state.page === 'users') go('inventory');
    else if (accessChanged) render();
    else renderNav();
    if (!articleStop) articleStop = data.watchArticles(items => {
      state.articles = items;
      catalogReady = true;
      catalogError = '';
      renderArticles();
      if (dialog.open && detailId) {
        if (items.some(item => item.id === detailId)) detail(detailId);
        else dialog.close();
      }
    },error => { catalogError = errorText(error); renderArticles(); });
  },error => notice(errorText(error)));
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

function photoPreview(url) {
  const photo = securePhoto(url);
  return photo ? '<img class="current-photo" alt="Foto actual" src="' + esc(photo) + '">' : '';
}
function filePicker(label, symbol, hint, attributes) {
  return '<label class="file-picker"><input type="file" aria-label="' + esc(label) + '" ' + attributes + '>' +
    '<span class="file-picker-badge">' + icon(symbol) + '</span><span class="file-picker-copy"><strong>' + esc(label) +
    '</strong><small data-file-hint="' + esc(hint) + '">' + esc(hint) + '</small></span></label>';
}
function updatePicker(input) {
  const label = input.closest('.file-picker');
  const hint = label.querySelector('[data-file-hint]');
  hint.textContent = input.files[0]?.name || hint.dataset.fileHint;
  label.classList.toggle('has-file',input.files.length > 0);
}
document.addEventListener('change',event => {
  const input = event.target;
  if (!input.matches('.file-picker input')) return;
  updatePicker(input);
  if (!input.form || !['gallery','capture'].includes(input.name) || !input.files.length) return;
  const other = input.form.elements.namedItem(input.name === 'gallery' ? 'capture' : 'gallery');
  if (!other?.files.length) return;
  other.value = '';
  updatePicker(other);
},true);
function photoFields(label) {
  return '<fieldset class="photo-fieldset"><legend>' + label + '</legend><div class="form-grid">' +
    filePicker('Elegir de la galería','files','JPG, PNG u otra imagen','name="gallery" accept="image/*"') +
    filePicker('Tomar foto','photo','Usar la cámara del dispositivo','name="capture" accept="image/*" capture="environment"') +
    '</div></fieldset>';
}
function selectedPhoto(values) {
  return [values.get('capture'),values.get('gallery')].find(file => file?.size);
}
function register() {
  modal('Registro de usuario','<p>Un administrador debe aprobar tu cuenta antes de que puedas entrar. El rol inicial es de lectura.</p>' +
    form(field('Nombre','name','','required autocomplete="name"') + field('Correo','email','','type="email" required autocomplete="email"') +
    field('Contraseña','password','','type="password" minlength="8" required autocomplete="new-password"') +
    field('Repite la contraseña','repeat','','type="password" minlength="8" required autocomplete="new-password"'),'Crear cuenta'));
  bindForm(content,async values => {
    const nombre = values.get('name').trim();
    if (!nombre) throw new Error('Escribe un nombre.');
    if (values.get('password') !== values.get('repeat')) throw new Error('Las contraseñas no coinciden.');
    await data.register(values.get('email').trim(),values.get('password'),nombre);
    if (dialog.open) dialog.close();
  });
}
function profilePhoto() {
  const replacing = Boolean(securePhoto(profile.fotoUrl));
  modal(replacing ? 'Cambiar foto de perfil' : 'Añadir foto de perfil',
    photoPreview(profile.fotoUrl) + form(photoFields('Imagen'),replacing ? 'Reemplazar foto' : 'Guardar foto'),account);
  bindForm(content,async (values, currentForm) => {
    const file = selectedPhoto(values);
    if (!file) throw new Error('Selecciona o toma una foto.');
    await data.updatePerson(user.uid,{fotoUrl:await data.uploadImage(file)});
    if (currentForm.isConnected && dialog.open) dismissDialog();
    notice('Foto de perfil actualizada.');
  });
}
function removePhoto(id) {
  modal('Quitar foto',form('<p>La imagen dejará de mostrarse en la aplicación.</p>','Quitar foto'),
    id ? () => photo(id) : account);
  bindForm(content,async (_values, currentForm) => {
    if (id) await data.updateImage(id,'');
    else await data.updatePerson(user.uid,{fotoUrl:''});
    if (currentForm.isConnected && dialog.open) {
      if (id) returnToArticle(id)();
      else account();
    }
    notice('Foto retirada.');
  });
}
function changePassword() {
  modal('Cambiar contraseña',form(field('Contraseña actual','current','','type="password" required autocomplete="current-password"') +
    field('Nueva contraseña','next','','type="password" minlength="8" required autocomplete="new-password"') +
    field('Repite la nueva contraseña','repeat','','type="password" minlength="8" required autocomplete="new-password"'),'Cambiar contraseña'),account);
  bindForm(content,async (values, currentForm) => {
    if (values.get('next') !== values.get('repeat')) throw new Error('Las contraseñas no coinciden.');
    await data.changePassword(values.get('current'),values.get('next'));
    if (currentForm.isConnected && dialog.open) dismissDialog();
    notice('Contraseña actualizada.');
  });
}
let torchOn = false;
async function toggleFlash() {
  if (!scanner?.isScanning) throw new Error('Activa la cámara primero.');
  if (!scanner.getRunningTrackCapabilities().torch) throw new Error('Esta cámara no ofrece control de linterna desde el navegador.');
  await scanner.applyVideoConstraints({advanced:[{torch:!torchOn}]});
  torchOn = !torchOn;
  notice(torchOn ? 'Linterna encendida.' : 'Linterna apagada.');
}
