import { DatabaseSync } from 'node:sqlite';

const path=process.env.ACCOUNT_DB;
if (!path) throw new Error('Set ACCOUNT_DB to the account database path.');
const db=new DatabaseSync(path,{readOnly:true});
const contacts=db.prepare('SELECT email,opted_in_at FROM accounts WHERE opted_in_at IS NOT NULL ORDER BY opted_in_at').all();
console.log(JSON.stringify(contacts.map(contact=>({
    email:contact.email,
    optedInAt:new Date(contact.opted_in_at).toISOString()
})),null,2));
