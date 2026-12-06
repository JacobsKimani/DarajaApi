const form = document.querySelector('#payment-form');
const submitButton = document.querySelector('#submit-button');
const statusPanel = document.querySelector('#payment-status');

function showStatus(state, message, receiptNumber) {
  statusPanel.hidden = false;
  statusPanel.dataset.state = state;
  statusPanel.replaceChildren();

  const messageNode = document.createElement('span');
  messageNode.textContent = message;
  statusPanel.append(messageNode);

  if (receiptNumber) {
    const receipt = document.createElement('strong');
    receipt.textContent = ` M-Pesa receipt: ${receiptNumber}`;
    statusPanel.append(receipt);
  }
}

async function readJson(response) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The server returned an invalid response.');
  }
  if (!response.ok) {
    throw new Error(payload.error || 'Could not create the payment request.');
  }
  return payload;
}

async function watchPayment(paymentId) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const response = await fetch(`/api/payments/${encodeURIComponent(paymentId)}`);
    const payment = await readJson(response);
    if (payment.status === 'paid') {
      showStatus('paid', 'Payment received successfully.', payment.receiptNumber);
      return;
    }
    if (payment.status === 'failed') {
      showStatus('failed', payment.resultDescription || 'The payment was not completed.');
      return;
    }
  }
  showStatus('pending', 'Still waiting for confirmation. Check your phone and approve the M-Pesa prompt.');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  showStatus('pending', 'Sending your payment request…');

  const formData = new FormData(form);
  const body = Object.fromEntries(formData.entries());
  body.amount = Number(body.amount);

  try {
    const response = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payment = await readJson(response);
    showStatus('pending', 'Prompt sent. Enter your M-Pesa PIN on your phone to approve the payment.');
    await watchPayment(payment.paymentId);
  } catch (error) {
    showStatus('error', error.message);
  } finally {
    submitButton.disabled = false;
  }
});
