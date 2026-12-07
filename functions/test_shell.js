const fs = require('fs');

async function test() {
  const users = await admin.firestore().collection('usuarios').where('email', '==', 'jamerson@uniccontabilidade.cnt.br').get();
  if (users.empty) { console.log('user not found'); return; }
  const u = users.docs[0];
  console.log('USER STATUS:', u.data().status);
  
  const subs = await admin.firestore().collection(`customers/${u.id}/subscriptions`).get();
  if (subs.empty) {
    console.log('NO SUBS');
  } else {
    subs.forEach(s => console.log('SUB:', s.data().status, s.data().items?.data[0]?.price?.id));
  }
}

test().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
