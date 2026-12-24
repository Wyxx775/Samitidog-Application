const{app,BrowserWindow,shell}=require('electron');
/* Adresse de la PWA (remplie automatiquement par GitHub Actions). Le Mac affiche la même appli que l'iPhone. */
const URL_APP=require('./url.json').url;
const interne=u=>URL_APP?u.startsWith(URL_APP):u.startsWith('file:');
function w(){const win=new BrowserWindow({width:1280,height:860,backgroundColor:'#0a0a0a',title:'Samitidog Pro',webPreferences:{contextIsolation:true}});
if(URL_APP){
/* Premier lancement sans Internet : message, puis nouvel essai. Ensuite l'appli marche hors connexion. */
win.webContents.on('did-fail-load',(e,code,desc,url,main)=>{if(!main||code===-3)return;
win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="background:#0a0a0a;color:#fff;font:18px sans-serif;padding:40px">Impossible de joindre Samitidog. Vérifie la connexion Internet, nouvel essai dans 5 secondes.</body>'));
setTimeout(()=>{if(!win.isDestroyed())win.loadURL(URL_APP)},5000)});
win.loadURL(URL_APP)}
else win.loadFile('index.html');
win.webContents.setWindowOpenHandler(({url})=>{shell.openExternal(url);return{action:'deny'}});
win.webContents.on('will-navigate',(e,url)=>{if(!interne(url)){e.preventDefault();shell.openExternal(url)}})}
app.whenReady().then(()=>{w();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)w()})});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
