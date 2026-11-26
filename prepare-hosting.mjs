import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { publicFiles, securityHeaders } from './security-headers.mjs';
import { default as firebase, developmentProjectId, cloudinary } from './firebase-config.mjs';

if (!firebase?.apiKey || !developmentProjectId || firebase.projectId !== developmentProjectId ||
    firebase.authDomain !== developmentProjectId + '.firebaseapp.com') throw new Error('Configura el proyecto de desarrollo.');
if (firebase.projectId.includes('/') || firebase.projectId.includes('..')) throw new Error('Proyecto de desarrollo no válido.');

const root = new URL('./build/', import.meta.url);
await mkdir(root,{recursive:true});
const path = await mkdtemp(new URL('hosting-',root));
const output = new URL('./' + path.split(/[\\/]/).at(-1) + '/',root);
for (const file of publicFiles.filter(file => file !== 'firebase-config.mjs')) {
  await copyFile(new URL(file,import.meta.url),new URL(file,output));
}
const firebaseOptions = ['apiKey','authDomain','projectId','appId','messagingSenderId','storageBucket','databaseURL','measurementId'];
const publicFirebase = Object.fromEntries(firebaseOptions.filter(key => typeof firebase[key] === 'string').map(key => [key,firebase[key]]));
await writeFile(new URL('firebase-config.mjs',output),
  'export default ' + JSON.stringify(publicFirebase) + ';\n' +
  'export const developmentProjectId = ' + JSON.stringify(developmentProjectId) + ';\n' +
  'export const cloudinary = ' + JSON.stringify({cloudName:cloudinary?.cloudName || ''}) + ';\n');
const cloudName = cloudinary?.cloudName || '';
if (cloudName && !/^[a-z0-9_-]+$/i.test(cloudName)) throw new Error('Nombre de Cloudinary no válido.');
const rules = await readFile(new URL('firestore.rules.template',import.meta.url),'utf8');
await writeFile(new URL('firestore.rules',import.meta.url),rules.replaceAll('__CLOUD_NAME__',cloudName || '__uploads_disabled__'));

const headers = Object.entries(securityHeaders).map(([key,value]) => ({key,value}));
const cloudflareHeaders = '/*\n' + Object.entries(securityHeaders).map(([key,value]) => '  ' + key + ': ' + value).join('\n') + '\n';
await writeFile(new URL('_headers',output),cloudflareHeaders);
const hosting = {public:'build/' + path.split(/[\\/]/).at(-1),ignore:['**/.*'],headers:[{source:'**',headers}]};
if (process.env.STOCK_SIGNER_RUN_SERVICE) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(process.env.STOCK_SIGNER_RUN_SERVICE)) throw new Error('Identificador de Cloud Run no válido.');
  hosting.rewrites = [{source:'/api/upload-signature',run:{serviceId:process.env.STOCK_SIGNER_RUN_SERVICE,region:process.env.STOCK_SIGNER_RUN_REGION || 'europe-west1'}}];
}
await writeFile(new URL('firebase.json',import.meta.url),JSON.stringify({hosting,firestore:{rules:'firestore.rules'}},null,2)+'\n');
console.log('Hosting preparado en ' + hosting.public + '.');