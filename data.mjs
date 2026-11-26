import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, signInWithEmailAndPassword, EmailAuthProvider, reauthenticateWithCredential, updatePassword, signOut, sendPasswordResetEmail, createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, query, where, orderBy, limit, getDoc, getDocs, onSnapshot, addDoc, setDoc, updateDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const local = await import('./firebase-config.mjs').catch(() => {
  throw Object.assign(new Error('Falta la configuración local. Copia firebase-config.example.mjs a firebase-config.mjs y sigue el README.'), {code:'local-config'});
});
const { default:config, developmentProjectId, cloudinary } = local;
if (!config?.apiKey?.trim() || !developmentProjectId?.trim() || config.projectId !== developmentProjectId ||
    config.authDomain !== developmentProjectId + '.firebaseapp.com') {
  throw Object.assign(new Error('Revisa firebase-config.mjs y selecciona el proyecto Firebase de desarrollo.'), {code:'local-config'});
}
const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
const ref = (name, id) => doc(db, name, id);
const asList = snapshot => snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
export const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 }).format;
export const categories = ['HILOS','ENTRETELA','TEJIDO','FORRO','BOTONES','CREMALLERAS','LIGUETA','PERCHAS','BOLSAS','ETIQUETAS'];
export const types = { ENTRADA:'Entrada', SALIDA_CONSUMO:'Consumo', PRESTAMO:'Préstamo', DEVOLUCION:'Devolución', AJUSTE:'Ajuste' };
export const roles = { LECTOR:'Lectura', PROFESORA:'Profesor/a', ADMIN:'Administración' };
export function name(item) {
  const title = [item.articulo, item.subtipo].filter(value => value?.trim()).join(' - ');
  const color = item.color?.trim();
  return (title && color ? title + ' (' + color + ')' : title || color) || item.referencia || 'Sin nombre';
}
export const locationOf = item => [item.ubicacion?.almacen, item.ubicacion?.estanteria].filter(Boolean).join(' · ');
export const low = item => (item.stockActual ?? 0) <= 0 || (Number(item.stockMinimo) > 0 && Number(item.stockActual) <= Number(item.stockMinimo));
export const observeUser = callback => onAuthStateChanged(auth, callback);
export const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);
export const resetPassword = email => sendPasswordResetEmail(auth, email);
export const watchProfile = (uid, callback, error) => onSnapshot(ref('usuarios', uid), snap => callback(snap.data()), error);
export const watchArticles = (callback, error) => onSnapshot(query(collection(db,'articulos'), where('activo','==',true)), snap => callback(asList(snap)), error);
export const watchHistory = (callback, error) => onSnapshot(query(collection(db,'movimientos'), orderBy('fecha','desc'), limit(200)), snap => callback(asList(snap)), error);
export const watchPeople = (callback, error) => onSnapshot(collection(db,'usuarios'), snap => callback(asList(snap)), error);
export const updatePerson = (id, fields) => updateDoc(ref('usuarios',id), fields);
export async function createPerson(email, password, fields) {
  const secondary = initializeApp(config, crypto.randomUUID());
  try {
    const account = await createUserWithEmailAndPassword(initializeAuth(secondary, { persistence: inMemoryPersistence }), email, password);
    try {
      await setDoc(ref('usuarios', account.user.uid), { email, ...fields });
    } catch (error) {
      await account.user.delete().catch(() => {});
      throw error;
    }
  } finally {
    await deleteApp(secondary);
  }
}
export function saveArticle(item,id) {
  if (!id) return addDoc(collection(db,'articulos'),{...item,activo:true});
  const {stockActual,ultimoMovimientoId,...fields} = item;
  return updateDoc(ref('articulos',id),fields);
}
export const archiveArticle = id => updateDoc(ref('articulos',id), { activo:false });
export const listAllArticles = async () => asList(await getDocs(collection(db,'articulos')));
export const updateImage = (id, imagenUrl) => updateDoc(ref('articulos',id), { imagenUrl });
export function isTrustedImageUrl(value) {
  if (typeof value !== 'string' || !/^[a-z0-9_-]+$/i.test(cloudinary?.cloudName || '')) return false;
  try {
    const url = new URL(value);
    return url.origin === 'https://res.cloudinary.com' && !url.username && !url.password && !url.search && !url.hash &&
      url.pathname.startsWith('/' + cloudinary.cloudName + '/image/upload/');
  } catch { return false; }
}
export async function uploadImage(file) {
  if (!file.type.startsWith('image/') || file.size > 30 * 1024 * 1024) throw new Error('Selecciona una imagen de hasta 30 MB.');
  if (!/^[a-z0-9_-]+$/i.test(cloudinary?.cloudName || '')) {
    throw new Error('Configura Cloudinary de desarrollo en firebase-config.mjs para subir fotos.');
  }
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión para subir fotos.');
  const image = await compressImage(file);
  const signature = await fetch('./api/upload-signature',{method:'POST',headers:{Authorization:'Bearer ' + await user.getIdToken()}});
  const params = await signature.json().catch(() => null);
  if (!signature.ok || !params?.signature) throw new Error(params?.error || 'El servidor de firma de imágenes no está disponible.');
  const body = new FormData();
  for (const [key,value] of Object.entries(params)) body.append(key,value);
  body.append('file',image,'imagen.jpg');
  const response = await fetch('https://api.cloudinary.com/v1_1/' + cloudinary.cloudName + '/image/upload', { method:'POST', body });
  const data = await response.json();
  if (!response.ok || !isTrustedImageUrl(data.secure_url)) {
    throw new Error('Cloudinary no pudo subir la imagen. ' + (data.error?.message || ''));
  }
  return data.secure_url;
}
export async function move(id, type, amount, note, user, profile) {
  if (!Object.hasOwn(types,type) || !Number.isFinite(amount) || (type === 'AJUSTE' ? amount < 0 : amount <= 0)) {
    throw new Error('Introduce una cantidad válida para ese movimiento.');
  }
  const article = ref('articulos',id);
  const movement = doc(collection(db,'movimientos'));
  await runTransaction(db, async tx => {
    const item = (await tx.get(article)).data();
    if (!item?.activo) throw new Error('El artículo ya no está activo.');
    const current = Number(item.stockActual ?? 0);
    const total = type === 'AJUSTE' ? amount : current + (['ENTRADA','DEVOLUCION'].includes(type) ? amount : -amount);
    if (!Number.isFinite(total) || total < 0) throw new Error('Stock insuficiente para registrar el movimiento.');
    writeMovement(tx,article,movement,item,type,amount,total,note,user,profile);
  });
}
function writeMovement(tx,article,movement,item,type,amount,total,note,user,profile,fields = {}) {
  tx.update(article,{...fields,stockActual:total});
  tx.set(movement,{articuloId:article.id,articuloNombre:name(item),categoria:item.categoria || '',tipo:type,
    cantidad:amount,stockResultante:total,usuarioId:user.uid,usuarioNombre:profile.nombre || user.email || 'Usuario',
    fecha:serverTimestamp(),observaciones:note.trim()});
}
export const sheetFields = [
  ['Categoría','categoria'], ['Artículo','articulo'], ['Subtipo','subtipo'], ['Referencia','referencia'],
  ['Proveedor','proveedor'], ['Referencia proveedor','referenciaProveedor'], ['Color proveedor','colorProveedor'],
  ['Color','color'], ['Composición','composicion'], ['Ancho útil','anchoUtil'], ['Formato ancho','formatoAncho'],
  ['Unidad','unidadMedida'], ['Rollos','numRollos'], ['Stock actual','stockActual'], ['Stock mínimo','stockMinimo'],
  ['Precio por metro','precioPorMetro'], ['Almacén','ubicacion.almacen'], ['Estantería','ubicacion.estanteria'],
  ['Observaciones','observaciones']
];
const numeric = new Set(['anchoUtil','numRollos','stockActual','stockMinimo','precioPorMetro']);
const normalized = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
const keyOf = item => item.referencia
  ? [item.categoria,item.referencia].map(normalized).join('|')
  : [item.categoria,'',item.articulo,item.subtipo,item.color].map(normalized).join('|');
const defaultUnit = category => category === 'HILOS' ? 'BOBINAS' :
  ['TEJIDO','ENTRETELA','FORRO'].includes(category) ? 'METROS' : 'UNIDADES';
function decimal(value) {
  const match = String(value ?? '').replace(',','.').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}
export function parseCatalog(workbook, xlsx, articles) {
  const headers = new Map(sheetFields.flatMap(([label,key]) => [[normalized(label),key],[normalized(key),key]]));
  const aliases = [
    [/CATEGOR/,'categoria'],[/TIPO.*ENTRETELA/,'subtipo'],[/ARTICULO/,'articulo'],
    [/REF(?:ERENCIA)?\.?\s+PROVEEDOR/,'referenciaProveedor'],[/REFERENCIA/,'referencia'],
    [/STOCK ACTUAL/,'stockActual'],[/STOCK MINIMO/,'stockMinimo'],[/UNIDAD/,'unidadMedida'],
    [/COLOR PRO/,'colorProveedor'],[/COLOR/,'color'],[/PROVEEDOR/,'proveedor'],
    [/PRECIO/,'precioPorMetro'],[/FORMATO ANCHO/,'formatoAncho'],[/ANCHO/,'anchoUtil'],
    [/COMPOSIC/,'composicion'],[/ROLLO/,'numRollos'],[/METRO/,'metres'],[/ALMAC|NICHO/,'ubicacion.almacen'],
    [/ESTANTER/,'ubicacion.estanteria'],[/OBSERV/,'observaciones']
  ];
  const column = value => {
    const header = normalized(value);
    return headers.get(header) || aliases.find(([pattern]) => pattern.test(header))?.[1];
  };
  const categorySheets = workbook.SheetNames.filter(sheet => categories.includes(normalized(sheet)));
  const available = new Map();
  for (const article of articles) {
    const key = keyOf(article);
    available.set(key, [...(available.get(key) || []),article]);
  }
  const rowsToWrite = [];
  const seen = new Set();
  const usedIds = new Set();
  const presentCategories = new Set();
  function append(item) {
    const key = keyOf(item);
    // Original sheets may repeat references for several colours. Match those rows individually.
    const variant = [key,item.articulo,item.subtipo,item.color,item.colorProveedor,item.referenciaProveedor,
      item.ubicacion?.almacen,item.ubicacion?.estanteria].map(normalized).join('|');
    if (seen.has(variant)) return;
    seen.add(variant);
    const matches = (available.get(key) || []).filter(existing => !usedIds.has(existing.id));
    const same = matches.find(existing => ['articulo','subtipo','color','colorProveedor','referenciaProveedor']
      .every(field => normalized(item[field]) === normalized(existing[field])));
    const id = (same || (matches.length === 1 && !rowsToWrite.some(row => keyOf(row.item) === key) ? matches[0] : undefined))?.id;
    if (id) usedIds.add(id);
    rowsToWrite.push({id,item,stockBefore:id ? Number(matches.find(existing => existing.id === id)?.stockActual ?? 0) : undefined});
    presentCategories.add(item.categoria);
  }
  const consolidated = workbook.SheetNames.find(sheet => normalized(sheet) === 'INVENTARIO');
  const sheets = consolidated ? [consolidated] : categorySheets.length ? categorySheets : workbook.SheetNames;
  const grouped = !consolidated && categorySheets.length > 0;
  for (const sheet of sheets) {
    const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheet],{header:1,blankrows:false});
    const index = rows.findIndex(row => row.some(cell => column(cell) === 'articulo'));
    if (index < 0) continue;
    const columns = rows[index].map(column);
    let lastArticle = '';
    let lastSubtype = '';
    for (const row of rows.slice(index+1)) {
      const values = Object.fromEntries(columns.flatMap((key,i) => key ? [[key,String(row[i] ?? '').trim()]] : []));
      if (!Object.values(values).some(Boolean)) continue;
      if (grouped) {
        lastArticle = values.articulo || lastArticle;
        lastSubtype = values.subtipo || lastSubtype;
        values.articulo = lastArticle;
        values.subtipo = lastSubtype;
      }
      if (!values.articulo && !values.referencia) continue;
      const categoria = normalized(values.categoria || sheet);
      if (![...categories,'FORNITURAS'].includes(categoria)) throw new Error('Categoría no reconocida: ' + categoria);
      const item = { categoria,activo:true,ubicacion:{} };
      for (const [,key] of sheetFields) {
        if (key === 'categoria') continue;
        if (key.startsWith('ubicacion.')) item.ubicacion[key.split('.')[1]] = values[key] || '';
        else if (numeric.has(key)) item[key] = decimal(values[key]) ?? null;
        else item[key] = values[key] || '';
      }
      if (!item.formatoAncho) item.formatoAncho = String(values.anchoUtil || '').replace(/^\s*-?\d+(?:[.,]\d+)?\s*/,'').trim();
      const units = { M:'METROS', METRO:'METROS', UD:'UNIDADES', UDS:'UNIDADES', UNIDAD:'UNIDADES', BOBINA:'BOBINAS' };
      const unit = normalized(item.unidadMedida);
      item.unidadMedida = units[unit] || unit || defaultUnit(categoria);
      item.stockActual = item.stockActual != null && item.stockActual >= 0 ? item.stockActual :
        Math.max(0,decimal(values.metres) || item.numRollos || 0);
      item.stockMinimo = Math.max(0,item.stockMinimo || 0);
      item.numRollos = Math.max(0,Math.trunc(item.numRollos || 0));
      append(item);
    }
  }
  if (!rowsToWrite.length) throw new Error('No se encontraron filas con una columna Artículo.');
  if (grouped) {
    for (const category of categories.filter(value => !presentCategories.has(value))) {
      const reference = category.slice(0,3) + '-000';
      if (!available.has(keyOf({categoria:category,referencia:reference}))) {
        append({ categoria:category, articulo:category[0]+category.slice(1).toLowerCase(), referencia:reference,
          stockActual:0,stockMinimo:0,unidadMedida:defaultUnit(category),activo:true });
      }
    }
  }
  return rowsToWrite;
}
export async function importCatalog(rows,user,profile) {
  let completed = 0;
  try {
    for (const {id,item,stockBefore} of rows) {
      if (!id) {
        await saveArticle(item);
      } else {
        const article = ref('articulos',id);
        const movement = doc(collection(db,'movimientos'));
        const {stockActual,activo,...fields} = item;
        await runTransaction(db,async tx => {
          const current = (await tx.get(article)).data();
          if (!current) throw new Error('El artículo ya no existe: ' + name(item));
          const available = Number(current.stockActual ?? 0);
          if (available !== stockActual) {
            if (!current.activo || available !== stockBefore) throw new Error('Las existencias cambiaron o el artículo está archivado: ' + name(item));
            writeMovement(tx,article,movement,{...current,...fields},'AJUSTE',stockActual,stockActual,'Importación de inventario',user,profile,fields);
          } else tx.set(article,fields,{merge:true});
        });
      }
      completed++;
    }
  } catch (error) {
    if (!completed) throw error;
    throw new Error('Se guardaron ' + completed + ' de ' + rows.length + ' artículos. ' + error.message + ' Vuelve a cargar el fichero para revisar los cambios.');
  }
}

export async function register(email, password, nombre) {
  const secondary = initializeApp(config, crypto.randomUUID());
  const temporaryAuth = initializeAuth(secondary, { persistence:inMemoryPersistence });
  try {
    let credentials;
    let created = false;
    try {
      credentials = await createUserWithEmailAndPassword(temporaryAuth,email,password);
      created = true;
    } catch (error) {
      if (error.code !== 'auth/email-already-in-use') throw error;
      credentials = await signInWithEmailAndPassword(temporaryAuth,email,password);
    }
    const account = credentials.user;
    const profile = doc(getFirestore(secondary),'usuarios',account.uid);
    try {
      const existing = await getDoc(profile);
      if (!existing.exists()) await setDoc(profile,{ id:account.uid,nombre,email,rol:'LECTOR',activo:true });
    } catch (error) {
      if (created) await account.delete().catch(() => {});
      throw error;
    }
  } finally { await deleteApp(secondary); }
  return login(email,password);
}
export async function changePassword(current, next) {
  const account = auth.currentUser;
  await reauthenticateWithCredential(account, EmailAuthProvider.credential(account.email,current));
  await updatePassword(account,next);
}
async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1,1600 / Math.max(image.naturalWidth,image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('No se pudo preparar la imagen.')), 'image/jpeg',0.84));
  } finally { URL.revokeObjectURL(url); }
}
