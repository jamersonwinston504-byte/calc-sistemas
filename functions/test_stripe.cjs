const Stripe = require('stripe');
const stripe = new Stripe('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', { apiVersion: '2025-02-24.acacia' });

async function testStripe() {
  try {
    const price = await stripe.prices.retrieve('price_1TKSxKK24aOMyS6nRo1IuyTu');
    console.log('Price retrieved successfully:', price.id, price.unit_amount);
  } catch (err) {
    console.error('Error retrieving price:', err.message);
  }
}

testStripe();
