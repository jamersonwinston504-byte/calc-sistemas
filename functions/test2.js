const admin = require('firebase-admin');

async function test() {
  try {
    const users = await admin.firestore().collection('usuarios').where('email', '==', 'jamerson@uniccontabilidade.cnt.br').get();
    if (users.empty) { console.log('user not found'); return; }
    const u = users.docs[0];
    console.log('USER STATUS:', u.data().status);
    console.log('USER PLANO:', u.data().planoAtual);
    
    const subs = await admin.firestore().collection(`customers/${u.id}/subscriptions`).get();
    if (subs.empty) {
      console.log('NO SUBS');
    } else {
      subs.forEach(s => console.log('SUB:', s.data().status, s.data().items?.data[0]?.price?.id));
    }
  } catch (e) {
    console.error(e);
  }
}

test();
