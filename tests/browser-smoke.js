const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const edge = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'grow-ui-test-'));
const agora = Math.floor(Date.now() / 1000);
const rows = Array.from({length: 30}, (_, i) => ({
    id: i + 1, unix_ts: agora - (29 - i) * 60,
    timestamp: new Date((agora - (29 - i) * 60) * 1000).toISOString().slice(0,19).replace('T',' '),
    temp_int: 25, temp_ext: 24, hum_int: 85, hum_ext: 70,
    rele_luz: 0, rele_umid: 0, rele_vento: 0, rele_exaust: 0, rele_ar: 0, fase: 'Standby'
}));
const probe = `<script>
window.smokeErrors = [];
window.addEventListener('error', e => smokeErrors.push(e.message || 'resource error'));
window.addEventListener('unhandledrejection', e => smokeErrors.push(String(e.reason)));
window.smokeChecks = {};
setTimeout(() => {
 try {
   document.getElementById('btnZoomFuturo').click();
   smokeChecks.zoomFuturo = typeof zoomAtivoFuturo !== 'undefined' && zoomAtivoFuturo;
   document.getElementById('btnResetZoom').click();
   smokeChecks.zoom24h = typeof zoomAtivo3h !== 'undefined' && !zoomAtivo3h && !zoomAtivoFuturo;
   document.getElementById('btnRange3h').click();
   smokeChecks.zoomFoco = typeof zoomAtivo3h !== 'undefined' && zoomAtivo3h;
   abrirConfig('clima');
   for (const aba of ['clima', 'hvac', 'ota', 'sistema']) {
      trocarAbaConfig(aba);
      const id = 'tabContent' + aba[0].toUpperCase() + aba.slice(1);
      smokeChecks[aba] = !document.getElementById(id).classList.contains('hidden');
   }
   trocarAbaConfig('luz');
   smokeChecks.aliasLuz = !document.getElementById('tabContentClima').classList.contains('hidden');
   fecharConfig();
   smokeChecks.volta = !document.getElementById('viewDashboard').classList.contains('hidden');
 } catch (e) { smokeErrors.push(String(e)); }
}, 1800);
setTimeout(() => {
 const el = document.createElement('pre');
 el.id = 'smoke-result';
 el.textContent = JSON.stringify({checks: smokeChecks, errors: smokeErrors, status: document.getElementById('statusText')?.textContent, canvas: !!document.getElementById('canvasReles'), largura: window.innerWidth, larguraGrafico: document.getElementById('canvasReles')?.getBoundingClientRect().width, chart: typeof Chart !== 'undefined', dados: !!window.dadosTelemetriaAtuais?.length});
 document.body.appendChild(el);
 fetch('/smoke-report', {method:'POST', body: el.textContent});
}, 3500);
</script>`;
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/smoke-report') {
        let body = ''; req.on('data', c => body += c); req.on('end', () => {
            received = true; clearTimeout(deadline); const r = JSON.parse(body);
            console.log(r); if (Object.values(r.checks || {}).some(v => !v) || Object.keys(r.checks || {}).length !== 9 || r.errors.length || !r.canvas || !r.chart || !r.dados || !(r.larguraGrafico > 0)) process.exitCode = 1;
            res.end('ok'); server.close();
        }); return;
    }
    if (url.pathname.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        if (url.pathname.endsWith('index.php') && !url.searchParams.has('get_config'))
            return res.end(JSON.stringify(rows.slice(-Math.max(1, Number(url.searchParams.get('limit')) || 1))));
        return res.end('{}');
    }
    const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const allowed = name === 'index.html' || /^(js|css|img)\/[\w./-]+$/.test(name);
    const file = path.resolve(root, name);
    if (!allowed || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404); return res.end();
    }
    const ext = path.extname(file);
    res.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'})[ext] || 'application/octet-stream');
    let content = fs.readFileSync(file);
    if (name === 'index.html') content = content.toString().replace('<head>', '<head>' + probe);
    res.end(content);
});
let received = false, deadline;
server.listen(0, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    deadline = setTimeout(() => {
        if (!received) { console.error('Edge não enviou o resultado em 20s'); process.exitCode = 1; }
        server.close();
    }, 20000);
    execFile(edge, ['--headless', '--disable-gpu', '--no-first-run', '--user-data-dir=' + profile,
        '--window-size=' + (process.env.SMOKE_WIDTH || '1280') + ',900', '--virtual-time-budget=6000', '--dump-dom', url], {timeout: 25000, maxBuffer: 12 * 1024 * 1024},
        err => {
            if (err) console.error(err.message);
            // O perfil foi criado exclusivamente por este teste.
            if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith('grow-ui-test-'))
                fs.rm(profile, {recursive: true, force: true, maxRetries: 3}, () => {});
        });
});

