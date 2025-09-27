// utils/getJwt.js   (CommonJS style)
const axios        = require('axios');
const { wrapper }  = require('axios-cookiejar-support');
const { CookieJar }= require('tough-cookie');
const { Wallet, verifyMessage } = require('ethers');
const crypto       = require('crypto');

/* ---------- CONST ---------- */
const ORIGIN  = 'https://app.scoreplay.xyz';
const EVENTS  = ORIGIN + '/events';
const UA      = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

/* ---------- HELPERS ---------- */
const genNonce = () => '0x' + crypto.randomBytes(32).toString('hex');
const nowISO   = () => new Date().toISOString();

function buildSiwe(addr, n, iat, exp, nbf) {
  return `app.scoreplay.xyz wants you to sign in with your Ethereum account:
${addr}

Please ensure that the domain above matches the URL of the current website.

URI: ${ORIGIN}
Version: 1
Chain ID: 1
Nonce: ${n}
Issued At: ${iat}
Expiration Time: ${exp}
Not Before: ${nbf}`;
}

/* ---------- fetch current Next-Action / routerStateTree ---------- */
async function fetchCtx(http) {
  // Try to get from main HTML page
  const r = await http.get(EVENTS, {
    headers: { Accept: 'text/html', 'User-Agent': UA },
    responseType: 'text'
  });

  const txt = r.data;
  console.log('🔍 HTML Response preview:', txt.substring(0, 500));
  
  // Look for Next.js buildId or other context in script tags
  const buildId = /"buildId":"([^"]+)"/.exec(txt)?.[1];
  const pageProps = /"pageProps":\{[^}]*\}/.exec(txt)?.[0];
  
  console.log('🔍 BuildId:', buildId);
  console.log('🔍 PageProps:', pageProps);
  
  // For now, use working constants as fallback
  const next = '40cd0e602c7977f5a14972f2845495577a419ccd2f';
  const tree = '%5B%22%22%2C%7B%22children%22%3A%5B%22(predictive-dApp)%22%2C%7B%22children%22%3A%5B%22events%22%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%2C%22%2Fevents%22%2C%22refresh%22%5D%7D%5D%7D%5D%7D%2Cnull%2Cnull%2Ctrue%5D';

  console.log('🔍 Using NextAction:', next);
  console.log('🔍 Using Tree:', tree.substring(0, 50) + '...');

  return { next, tree };
}

/* ---------- main ---------- */
async function getJwt(pk) {
  const wallet = new Wallet(pk);
  const jar    = new CookieJar();
  const http   = wrapper(axios.create({ jar, withCredentials: true, headers: { 'User-Agent': UA } }));

  /* 1) visit landing page once to receive GA / Posthog cookies */
  await http.get(ORIGIN);

  /* 2) pull fresh RSC context */
  const { next, tree } = await fetchCtx(http);

  /* 3) STEP-1  (send wallet address) */
  await http.post(EVENTS, JSON.stringify([wallet.address]), {
    headers:{
      Accept:'text/x-component',
      'Content-Type':'text/plain;charset=UTF-8',
      'Next-Action': next,
      'Next-Router-State-Tree': tree,
      Origin: ORIGIN, Referer: EVENTS
    }
  });

  /* 4) STEP-2  (signed SIWE) */
  const iat = nowISO();
  const exp = new Date(Date.now()+600_000).toISOString();
  const nbf = new Date(Date.now()-600_000).toISOString();
  const nonce = genNonce();

  const msg = buildSiwe(wallet.address, nonce, iat, exp, nbf);
  const sig = await wallet.signMessage(msg);
  if (verifyMessage(msg, sig) !== wallet.address) throw new Error('bad sig');

  const body = JSON.stringify([{
    signature: sig,
    payload : {
      address: wallet.address,
      domain : ORIGIN,
      uri    : ORIGIN,
      version: '1',
      nonce,
      issued_at: iat,
      expiration_time: exp,
      invalid_before: nbf,
      statement: 'Please ensure that the domain above matches the URL of the current website.'
    }
  }]);

  const r2 = await http.post(EVENTS, body, {
    headers:{
      Accept:'text/x-component',
      'Content-Type':'text/plain;charset=UTF-8',
      'Next-Action': next,
      'Next-Router-State-Tree': tree,
      Origin: ORIGIN, Referer: EVENTS
    }
  });

  /* 5) grab JWT from Set-Cookie */
  const jwt = (r2.headers['set-cookie'] || [])
                .map(c => c.split(';')[0])
                .find(c => c.startsWith('jwt='))?.slice(4);

  if (!jwt) throw new Error('JWT missing – server flow changed?');
  return jwt;
}

/* ---------- CLI run ---------- */
if (require.main === module) {
  const pk = process.argv[2];
  if (!pk) {
    console.log('usage: node utils/getJwt.js <privateKey>');
    process.exit(0);
  }
  getJwt(pk)
    .then(j => console.log('🎉 JWT:', j))
    .catch(e => { console.error('💥', e.message); process.exit(1); });
}

module.exports = getJwt;
