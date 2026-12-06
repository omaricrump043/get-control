import { createHash, createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const day = 86_400_000;
const cookieName = 'gc_session';
const digest = value => createHash('sha256').update(value).digest('hex');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createAccounts({ demo, origin, isCurrentPayment }) {
    const { ACCOUNT_DB, AUTH_SECRET, RESEND_API_KEY, EMAIL_FROM, OWNER_EMAIL } = process.env;
    if (!demo && (!ACCOUNT_DB || !AUTH_SECRET || AUTH_SECRET.length < 32 || !RESEND_API_KEY || !EMAIL_FROM || !origin.startsWith('https://'))) {
        throw new Error('Live mode requires ACCOUNT_DB, AUTH_SECRET (32+ characters), RESEND_API_KEY, EMAIL_FROM, and an HTTPS APP_ORIGIN.');
    }
    if (OWNER_EMAIL && !emailPattern.test(OWNER_EMAIL)) throw new Error('OWNER_EMAIL must be a valid inbox address.');
    const db = new DatabaseSync(ACCOUNT_DB || './get-control-demo.sqlite');
    const secret = AUTH_SECRET || randomBytes(32).toString('hex');
    db.exec(`
        PRAGMA journal_mode=WAL;
        PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS accounts (
            id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, profile_name TEXT,
            opted_in_at INTEGER, payment_id TEXT, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS codes (
            email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL,
            attempts INTEGER NOT NULL, sent_at INTEGER NOT NULL, opt_in INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            digest TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS owner_notifications (
            event_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, opted_in_at INTEGER NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL,
            provider_id TEXT, status TEXT NOT NULL DEFAULT 'queued'
        );
        CREATE TABLE IF NOT EXISTS email_rate (
            address TEXT PRIMARY KEY, window_start INTEGER NOT NULL, requests INTEGER NOT NULL
        );
    `);
    if (!db.prepare('PRAGMA table_info(accounts)').all().some(column => column.name === 'profile_name')) {
        db.exec('ALTER TABLE accounts ADD COLUMN profile_name TEXT');
    }
    const sessionToken = req => req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const hashCode = (email, code) => createHmac('sha256', secret).update(email + ':' + code).digest('hex');
    const accountFor = req => {
        const token = sessionToken(req);
        if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
        return db.prepare('SELECT accounts.* FROM sessions JOIN accounts ON accounts.id=sessions.account_id WHERE digest=? AND expires>?').get(digest(token), Date.now()) || null;
    };
    const status = account => ({ signedIn:Boolean(account), email:account?.email ?? null, name:account?.profile_name ?? null, paid:isCurrentPayment(account?.payment_id), optedIn:Boolean(account?.opted_in_at) });
    const payment = (account, sessionId) => db.prepare('UPDATE accounts SET payment_id=? WHERE id=?').run(sessionId, account.id);
    const clearPayment = (account, sessionId) => db.prepare('UPDATE accounts SET payment_id=NULL WHERE id=? AND payment_id=?').run(account.id,sessionId);

    async function sendEmail(to, subject, text, eventId) {
        const response = await fetch('https://api.resend.com/emails',{
            method:'POST', signal:AbortSignal.timeout(10_000),
            headers:{
                Authorization:'Bearer '+RESEND_API_KEY,
                'Content-Type':'application/json',
                ...(eventId ? {'Idempotency-Key':'get-control-owner/'+eventId} : {})
            },
            body:JSON.stringify({from:EMAIL_FROM,to:[to],subject,text})
        });
        if (!response.ok) throw new Error('Delivery request failed');
        const result=await response.json();
        if (!result.id) throw new Error('Missing provider message ID');
        return result.id;
    }

    let processingNotifications=false;
    async function flushOwnerNotifications() {
        if(demo||!OWNER_EMAIL||processingNotifications)return;
        processingNotifications=true;
        try{
            const queue=db.prepare("SELECT * FROM owner_notifications WHERE status='queued' AND next_attempt<=? ORDER BY next_attempt LIMIT 10").all(Date.now());
            for(const event of queue){
                const contact=db.prepare('SELECT email, opted_in_at FROM accounts WHERE id=?').get(event.account_id);
                if(contact?.opted_in_at!==event.opted_in_at){
                    db.prepare("UPDATE owner_notifications SET status='cancelled' WHERE event_id=?").run(event.event_id);
                    continue;
                }
                try{
                    const providerId=await sendEmail(OWNER_EMAIL,'New Get Control email opt-in',
                        'A verified contact opted into Get Control emails: '+contact.email,event.event_id);
                    db.prepare("UPDATE owner_notifications SET provider_id=?, status='accepted' WHERE event_id=?").run(providerId,event.event_id);
                } catch {
                    const attempts=event.attempts+1;
                    db.prepare('UPDATE owner_notifications SET attempts=?,next_attempt=?,status=? WHERE event_id=?')
                        .run(attempts,Date.now()+60_000*2**attempts,attempts>=5?'failed':'queued',event.event_id);
                }
            }
        }catch{
            console.error('Could not process Get Control email notifications.');
        }finally{
            processingNotifications=false;
        }
    }
    if(!demo&&OWNER_EMAIL) setInterval(()=>void flushOwnerNotifications(),60_000).unref();

    async function handle(req, res, path, json) {
        if (req.method === 'GET' && path === '/api/account') return json(res,200,status(accountFor(req)));
        if (req.method !== 'POST') return json(res,405,{error:'Use POST.'});
        if (req.headers.origin !== origin) return json(res,403,{error:'Open this page from Get Control.'});
        if (path === '/api/sign-out') {
            const token = sessionToken(req);
            if (token) db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token));
            res.setHeader('Set-Cookie',cookieName+'=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'+(demo?'':'; Secure'));
            return json(res,200,status(null));
        }
        if (path === '/api/email-preferences') {
            const account = accountFor(req);
            if (!account) return json(res,401,{error:'Sign in to update email preferences.'});
            db.prepare('UPDATE accounts SET opted_in_at=NULL WHERE id=?').run(account.id);
            return json(res,200,status(accountFor(req)));
        }
        let body;
        try {
            let text = '';
            for await (const chunk of req) {
                text += chunk;
                if (text.length>4096) return json(res,413,{error:'Request too large.'});
            }
            body = JSON.parse(text);
        } catch { return json(res,400,{error:'Invalid request.'}); }
        if (path === '/api/profile') {
            const account = accountFor(req);
            if (!account) return json(res,401,{error:'Sign in to update your name.'});
            const name = typeof body?.name === 'string' ? body.name.trim() : '';
            if (name.length > 60) return json(res,400,{error:'Use 60 characters or fewer.'});
            db.prepare('UPDATE accounts SET profile_name=? WHERE id=?').run(name || null,account.id);
            return json(res,200,status(accountFor(req)));
        }
        const email = typeof body?.email==='string' ? body.email.trim().toLowerCase() : '';
        if (email.length>254 || !emailPattern.test(email)) return json(res,400,{error:'Enter a valid email address.'});
        const now = Date.now();
        if (path === '/api/email-code') {
            const previous = db.prepare('SELECT sent_at FROM codes WHERE email=?').get(email);
            if (previous && now-previous.sent_at<60_000) return json(res,429,{error:'Wait one minute before requesting another code.'});
            const ip = req.socket.remoteAddress || 'unknown';
            const bucket = db.prepare(`INSERT INTO email_rate VALUES(?,?,1) ON CONFLICT(address) DO UPDATE SET
                requests=CASE WHEN window_start<? THEN 1 ELSE requests+1 END,
                window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING requests`).get(ip,now,now-600_000,now-600_000);
            if (bucket.requests>15) return json(res,429,{error:'Too many code requests. Try again in ten minutes.'});
            const code = String(randomInt(100000,1000000));
            const hash=hashCode(email,code);
            db.prepare('INSERT OR REPLACE INTO codes VALUES(?,?,?,?,?,?)').run(email,hash,now+600_000,0,now,Number(body.optIn===true));
            if (demo) return json(res,200,{demoCode:code});
            try {
                await sendEmail(email,'Your Get Control sign-in code','Your code is '+code+'. It expires in 10 minutes.');
            } catch {
                db.prepare('DELETE FROM codes WHERE email=? AND digest=?').run(email,hash);
                return json(res,502,{error:'The email could not be sent. Please try again.'});
            }
            return json(res,200,{});
        }
        const code = typeof body.code==='string' ? body.code : '';
        if (!/^\d{6}$/.test(code)) return json(res,400,{error:'Enter the six-digit code.'});
        const challenge = db.prepare('UPDATE codes SET attempts=attempts+1 WHERE email=? AND expires>? AND attempts<5 RETURNING digest,opt_in').get(email,now);
        if (!challenge || challenge.digest!==hashCode(email,code)) return json(res,400,{error:'This code is incorrect or expired. Request a new code if needed.'});
        const consumed = db.prepare('DELETE FROM codes WHERE email=? AND digest=?').run(email,challenge.digest);
        if (!consumed.changes) return json(res,400,{error:'Request a new code.'});
        db.exec('BEGIN IMMEDIATE');
        let account;
        try{
            const existing=db.prepare('SELECT opted_in_at FROM accounts WHERE email=?').get(email);
            db.prepare(`INSERT INTO accounts(id,email,opted_in_at,created_at) VALUES(?,?,?,?)
                ON CONFLICT(email) DO UPDATE SET opted_in_at=COALESCE(accounts.opted_in_at,excluded.opted_in_at)`).run(randomUUID(),email,challenge.opt_in?now:null,now);
            account=db.prepare('SELECT * FROM accounts WHERE email=?').get(email);
            if (!demo&&OWNER_EMAIL&&challenge.opt_in&&!existing?.opted_in_at) {
                db.prepare('INSERT INTO owner_notifications(event_id,account_id,opted_in_at,next_attempt) VALUES(?,?,?,?)')
                    .run(randomUUID(),account.id,now,now);
            }
            db.exec('COMMIT');
        }catch(error){
            db.exec('ROLLBACK');
            throw error;
        }
        void flushOwnerNotifications();
        const token = randomBytes(32).toString('hex');
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),account.id,now+30*day);
        res.setHeader('Set-Cookie',cookieName+'='+token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+30*86400+(demo?'':'; Secure'));
        return json(res,200,status(account));
    }
    return { accountFor, handle, payment, clearPayment, status };
}
