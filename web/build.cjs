const fs=require('node:fs');
process.chdir(__dirname);
const read=p=>fs.readFileSync(p,'utf8');
const js=['graphics.js','flow.js','bridge.js','plot.js','cockpit.js','ui.js'].map(read).join('\n');
const html=read('modele.html')
 .replace('<!-- VEHICLE -->',read('vehicle.svg'))
 .replace('<!-- V60 -->',read('views.html').replace('<!-- PLAN -->',read('map.svg')).replace('<!-- DIAG -->',read('inspection.svg')))
 .replace('<link rel="stylesheet" href="app.css">','<style>\n'+read('app.css')+'\n'+read('cockpit.css')+'\n</style>')
 .replace('<script src="engine.js"></script><script src="app.js"></script>','<script>\n'+read('engine.js')+'\n</script>\n<script>\n'+js+'\n</script>');
if(html.includes('src="')||html.includes('<!-- VEHICLE -->')) throw Error('Dépendance manquante');
new Function(js);
fs.writeFileSync('../index.html',html);
console.log(html.length+' caractères, HTML autonome');
