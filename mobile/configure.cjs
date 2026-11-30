const fs = require('node:fs');
const raw = (process.env.APP_URL || '').trim();
let url;
try { url = new URL(raw); } catch { throw new Error('Configura APP_URL con la direccion HTTPS real de AQUA VITA.'); }
if (url.protocol !== 'https:' || url.username || url.password) throw new Error('APP_URL debe ser HTTPS y no contener credenciales.');
fs.writeFileSync('capacitor.config.json', JSON.stringify({appId:'com.aquavita.sistema',appName:'AQUA VITA',webDir:'www',server:{url:url.href,cleartext:false}},null,2));
