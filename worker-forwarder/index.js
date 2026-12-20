// Forwarder for the OLD address (deepest-space.sixths.workers.dev). Standalone module Worker: no bindings, not part of wrangler.jsonc.
// Deploy it by itself under the name "deepest-space" AFTER the main Worker has moved to "zenosreach" (see worker-forwarder/wrangler.jsonc).
// - /api/* and /version.json are proxied to the new address, so old cached clients keep working.
// - any other GET returns a tiny page that hands the player's localStorage over to the new address (#handover=<base64url JSON>),
//   leaving out the sign-in token and the pending run logs, then redirects there.
const NEW = 'https://zenosreach.sixths.workers.dev';
const SKIP = ['expeditions.acct.v1', 'expeditions.runlogs.v1'];   // never handed over: auth token, pending run-log list

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zeno's Reach</title>
<style>html,body{margin:0;height:100%;background:#070e20;color:#bff4ff;font:600 18px system-ui,sans-serif;display:flex;align-items:center;justify-content:center}</style></head>
<body><div>Moving to Zeno's Reach\u2026</div><script>
(function(){
  var NEW=${JSON.stringify(NEW)}, SKIP=${JSON.stringify(SKIP)}, hash='';
  try{
    var o={}, n=0;
    for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(SKIP.indexOf(k)>=0)continue; var v=localStorage.getItem(k); if(typeof v==='string'){ o[k]=v; n++; } }
    if(n){
      var bytes=new TextEncoder().encode(JSON.stringify(o)), bin='';
      for(var j=0;j<bytes.length;j+=8192) bin+=String.fromCharCode.apply(null,bytes.subarray(j,j+8192));
      hash='#handover='+btoa(bin).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
    }
  }catch(e){ hash=''; }
  location.replace(NEW+'/'+hash);
})();
</script><noscript><meta http-equiv="refresh" content="0;url=${NEW}/"></noscript></body></html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname === '/version.json') {
      const target = new URL(NEW + url.pathname + url.search);
      const init = { method: request.method, headers: request.headers, redirect: 'manual' };
      if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
      const req = new Request(target.toString(), init);
      const res = await (env && env.APP ? env.APP.fetch(req) : fetch(req));   // service binding avoids same-account workers.dev fetch limits
      const h = new Headers(res.headers);   // CORS headers from the new Worker pass through; Origin was forwarded, so it answers for the caller's origin
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      return new Response(request.method === 'HEAD' ? null : PAGE, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
