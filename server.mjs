import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createAccounts } from './accounts.mjs';
import { readStripeEvent } from './stripe-webhook.mjs';

const { STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: webhookSecret, PORT = 4178 } = process.env;
const origin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
const demo = process.env.DEMO_MODE === '1' && !key;
if (!key && !demo) throw new Error('Set STRIPE_SECRET_KEY or explicitly use DEMO_MODE=1.');
if (!demo && !webhookSecret?.startsWith('whsec_')) throw new Error('Set STRIPE_WEBHOOK_SECRET from the Stripe webhook endpoint.');
if (demo && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) throw new Error('Demo mode is local only.');
const sessions = new Map();
const accountPaths=new Set(['/api/account','/api/email-code','/api/verify-email','/api/profile','/api/sign-out','/api/email-preferences']);
const files = { '/record':['record.html','text/html'], '/record.js':['record.js','text/javascript'], '/mobile-portraits.jpg':['mobile-portraits.jpg','image/jpeg'], '/': ['index.html','text/html'], '/app.js': ['app.js','text/javascript'], '/style.css': ['style.css','text/css'], '/portraits.jpg':['portraits.jpg','image/jpeg'], '/campaign-portraits.jpg':['campaign-portraits.jpg','image/jpeg'], '/icon.svg': ['icon.svg','image/svg+xml'], '/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'] };
const checkoutId=/^cs_(test|live)_[A-Za-z0-9]+$/;
const liveKey=/^(sk|rk)_live_/.test(key || '');
const isCurrentPayment = id => typeof id === 'string' && (demo
    ? id.startsWith('demo_')
    : checkoutId.test(id) && id.startsWith(liveKey ? 'cs_live_' : 'cs_test_'));
const accounts=createAccounts({demo,origin,isCurrentPayment});
const price=999;
const uuid = /^[0-9a-f-]{36}$/;
function json(res, status, body) {
    res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
    res.end(JSON.stringify(body));
}
async function stripe(path, params, idempotency) {
    const response = await fetch('https://api.stripe.com/v1/' + path, {
        signal: AbortSignal.timeout(10_000),
        method: params ? 'POST' : 'GET',
        headers: {Authorization: 'Bearer ' + key, ...(idempotency ? {'Idempotency-Key': idempotency} : {})},
        body: params && new URLSearchParams(params)
    });
    const result = await response.json();
    if (!response.ok) {
        const code = result.error?.code;
        console.error('Stripe request failed', {status:response.status, code, requestId:response.headers.get('request-id')});
        if (!params && response.status === 404 && code === 'resource_missing') return null;
        throw new Error('Stripe request failed');
    }
    return result;
}
async function fulfillCheckout(id, accountId) {
    if (!isCurrentPayment(id) || !uuid.test(accountId)) return false;
    const session = await stripe('checkout/sessions/'+id+'?expand%5B%5D=payment_intent.latest_charge');
    if (!session) return false;
    const charge=session.payment_intent?.latest_charge;
    const paid=session.id===id && session.client_reference_id===accountId && session.livemode===liveKey &&
        session.payment_status==='paid' && session.mode==='payment' && session.amount_subtotal===price &&
        session.currency==='usd' && charge && !charge.refunded && !charge.disputed;
    if (paid) accounts.payment({id:accountId},id);
    return Boolean(paid);
}
createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
        const url = new URL(req.url, origin);
        if (req.method==='GET' && url.pathname==='/health') return json(res,200,{ok:true});
        if (!demo && req.method==='POST' && url.pathname==='/api/stripe/webhook') {
            const event=await readStripeEvent(req,webhookSecret);
            if (!event || event.livemode!==liveKey) return json(res,400,{error:'Invalid Stripe event.'});
            if (event.type==='checkout.session.completed') {
                const session=event.data?.object;
                if (session) await fulfillCheckout(session.id,session.client_reference_id);
            }
            return json(res,200,{received:true});
        }
        if (req.method === 'GET' && Object.hasOwn(files, url.pathname)) {
            const [file, type] = files[url.pathname];
            const content = await readFile(new URL('public/' + file, import.meta.url));
            res.writeHead(200, {'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8', ...(type.startsWith('image/') ? {} : {'Cache-Control':'no-cache'})});
            return res.end(content);
        }
        if (req.method === 'GET' && url.pathname === '/api/config') return json(res,200,{demo});
        if (url.pathname==='/api/trial') return json(res,410,{error:'Get Control now uses a one-time purchase.'});
        if (accountPaths.has(url.pathname)) return await accounts.handle(req,res,url.pathname,json);
        const account=accounts.accountFor(req);
        if (!account) return json(res,401,{error:'Sign in with your verified email.'});
        if (req.method === 'POST' && url.pathname === '/api/checkout') {
            if (req.headers.origin !== origin) return json(res,403,{error:'Open checkout from Get Control.'});
            if (isCurrentPayment(account.payment_id)) return json(res,409,{error:'Your plan is already unlocked.'});
            const request = req.headers['x-gc-request'];
            if (!uuid.test(request || '')) return json(res,400,{error:'Missing checkout request.'});
            if (demo) {
                const id = 'demo_' + randomUUID();
                sessions.set(id,account.id);
                return json(res,200,{url:'/?session_id=' + id,id});
            }
            const session = await stripe('checkout/sessions',{
                mode:'payment','payment_method_types[0]':'card','line_items[0][quantity]':'1',
                'line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(price),
                'line_items[0][price_data][product_data][name]':'Get Control Full Plan',
                client_reference_id:account.id, customer_email:account.email,
                success_url:origin+'/?session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/?checkout=cancelled'
            },account.id+'-'+request);
            return json(res,200,{url:session.url,id:session.id});
        }
        if (req.method === 'GET' && url.pathname === '/api/access') {
            const requested = url.searchParams.get('id');
            const id = isCurrentPayment(account.payment_id) ? account.payment_id : requested;
            if (!isCurrentPayment(id)) return json(res,200,accounts.status(account));
            const verified = demo
                ? sessions.get(id)===account.id || account.payment_id===id
                : await fulfillCheckout(id,account.id);
            if (demo && verified) accounts.payment(account,id);
            if (!verified && account.payment_id===id) accounts.clearPayment(account,id);
            return json(res,200,{...accounts.status(accounts.accountFor(req)), checkoutConfirmed:verified && id===requested});
        }
        return json(res,404,{error:'Not found.'});
    } catch {
        return json(res,502,{error:'Couldn’t reach checkout. Your plan is still saved. Try again.'});
    }
}).listen(Number(PORT),process.env.HOST || '127.0.0.1',()=>console.log('Get Control origin: '+origin));
