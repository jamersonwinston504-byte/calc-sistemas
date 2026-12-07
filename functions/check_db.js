const admin = require('firebase-admin');
admin.initializeApp({ projectId: 'calc-ca4f8' });
const db = admin.firestore();

async function check() {
  try {
    const users = await db.collection('usuarios').where('email', '==', 'jamerson@uniccontabilidade.cnt.br').get();
    let user;
    if (users.empty) {
      console.log("Usuário não encontrado pelo email jamerson. Tentando contato@calcsistemas...");
      const users2 = await db.collection('usuarios').where('email', '==', 'contato@calcsistemas.com.br').get();
      if (users2.empty) {
          console.log("Não encontrado"); return;
      }
      user = users2.docs[0];
    } else {
      user = users.docs[0];
    }
    
    console.log("Usuario ID:", user.id);
    console.log("Usuario data:", user.data());

    const subs = await db.collection(`customers/${user.id}/subscriptions`).get();
    console.log(`\nSubscriptions in customers/${user.id}/subscriptions:`);
    if (subs.empty) {
      console.log("No subscriptions found in subcollection.");
    } else {
      subs.forEach(doc => {
        console.log(doc.id, doc.data());
      });
    }
  } catch (err) {
    console.error(err);
  }
}

check();
