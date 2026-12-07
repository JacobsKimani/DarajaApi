const form = document.querySelector('#payment-form');
const submitButton = document.querySelector('#submit-button');
const statusPanel = document.querySelector('#payment-status');

const pollingModal = document.querySelector('#polling-modal');
const pollingTitle = document.querySelector('#polling-title');
const pollingMessage = document.querySelector('#polling-message');
const pollingDetails = document.querySelector('#polling-details');
const pollingAmount = document.querySelector('#polling-amount');
const pollingPhone = document.querySelector('#polling-phone');
const pollingReference = document.querySelector('#polling-reference');
const pollingCheckButton = document.querySelector('#polling-check-button');
const pollingCancelButton = document.querySelector('#polling-cancel-button');

const resultModal = document.querySelector('#result-modal');
const resultCard = document.querySelector('#result-card');
const resultIcon = document.querySelector('#result-icon');
const resultEyebrow = document.querySelector('#result-eyebrow');
const resultTitle = document.querySelector('#result-title');
const resultMessage = document.querySelector('#result-message');
const resultDetails = document.querySelector('#result-details');
const resultAmount = document.querySelector('#result-amount');
const resultReference = document.querySelector('#result-reference');
const resultReceiptRow = document.querySelector('#result-receipt-row');
const resultReceipt = document.querySelector('#result-receipt');
const resultPrimaryButton = document.querySelector('#result-primary-button');

let activeController = null;
let activePaymentId = null;
let activeRequestMeta = null;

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

function formatKes(amount) {
  return `KES ${Number(amount).toLocaleString('en-KE')}`;
}

function openPollingModal({ title, message, meta, allowCheck = false }) {
  resultModal.hidden = true;
  pollingTitle.textContent = title;
  pollingMessage.textContent = message;
  pollingCheckButton.hidden = !allowCheck;
  pollingCheckButton.disabled = false;

  if (meta) {
    pollingAmount.textContent = formatKes(meta.amount);
    pollingPhone.textContent = meta.phoneNumber;
    pollingReference.textContent = meta.accountReference;
    pollingDetails.hidden = false;
  } else {
    pollingDetails.hidden = true;
  }

  pollingModal.hidden = false;
}

function closePollingModal() {
  pollingModal.hidden = true;
  pollingCheckButton.hidden = true;
}

function openResultModal({ state, title, eyebrow, message, meta, receiptNumber }) {
  closePollingModal();
  resultCard.dataset.state = state;
  resultIcon.textContent = state === 'paid' ? '✓' : '!';
  resultEyebrow.textContent = eyebrow;
  resultTitle.textContent = title;
  resultMessage.textContent = message;
  resultPrimaryButton.textContent = state === 'paid' ? 'Done' : 'Try again';

  if (meta) {
    resultAmount.textContent = formatKes(meta.amount);
    resultReference.textContent = meta.accountReference;
    resultDetails.hidden = false;
  } else {
    resultDetails.hidden = true;
  }

  if (receiptNumber) {
    resultReceipt.textContent = receiptNumber;
    resultReceiptRow.hidden = false;
  } else {
    resultReceiptRow.hidden = true;
  }

  resultModal.hidden = false;
  resultPrimaryButton.focus();
}

function closeResultModal() {
  const wasPaid = resultCard.dataset.state === 'paid';
  resultModal.hidden = true;
  if (wasPaid) {
    form.reset();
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

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('Polling cancelled', 'AbortError'));
      }, { once: true });
    }
  });
}

function handleSettledPayment(payment, meta) {
  if (payment.status === 'paid') {
    const message = 'Payment received successfully.';
    showStatus('paid', message, payment.receiptNumber);
    openResultModal({
      state: 'paid',
      eyebrow: 'TRANSACTION COMPLETE',
      title: 'Payment successful',
      message,
      meta,
      receiptNumber: payment.receiptNumber,
    });
    return true;
  }
  if (payment.status === 'failed') {
    const message = payment.resultDescription || payment.message || 'The payment was not completed.';
    showStatus('failed', message);
    openResultModal({
      state: 'failed',
      eyebrow: 'TRANSACTION FAILED',
      title: 'Payment not completed',
      message,
      meta,
    });
    return true;
  }
  return false;
}

async function watchPayment(paymentId, meta, signal) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await sleep(2_000, signal);
    const response = await fetch(`/api/payments/${encodeURIComponent(paymentId)}`, { signal });
    const payment = await readJson(response);
    if (handleSettledPayment(payment, meta)) {
      return;
    }
  }

  const timeoutMessage = 'No confirmation was received from M-Pesa within 2 minutes. Please check your phone or try again.';
  showStatus('pending', timeoutMessage);
  openResultModal({
    state: 'failed',
    eyebrow: 'CONFIRMATION TIMEOUT',
    title: 'Still awaiting confirmation',
    message: timeoutMessage,
    meta,
  });
}

pollingCheckButton.addEventListener('click', async () => {
  if (!activePaymentId) {
    return;
  }
  pollingCheckButton.disabled = true;
  pollingMessage.textContent = 'Querying Safaricom M-Pesa for transaction status…';
  try {
    const response = await fetch(`/api/payments/${encodeURIComponent(activePaymentId)}/query`, {
      method: 'POST',
    });
    const result = await readJson(response);
    if (handleSettledPayment(result, activeRequestMeta)) {
      activeController?.abort();
      return;
    }
    pollingMessage.textContent = result.message || 'Still awaiting customer PIN confirmation.';
  } catch (error) {
    pollingMessage.textContent = error.message;
  } finally {
    if (!pollingModal.hidden) {
      pollingCheckButton.disabled = false;
    }
  }
});

pollingCancelButton.addEventListener('click', () => {
  activeController?.abort();
  closePollingModal();
  showStatus('pending', 'Status polling paused. Approve the prompt on your phone or submit a new request.');
});

resultPrimaryButton.addEventListener('click', closeResultModal);

resultModal.addEventListener('click', (event) => {
  if (event.target === resultModal) {
    closeResultModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') {
    return;
  }
  if (!resultModal.hidden) {
    closeResultModal();
  } else if (!pollingModal.hidden) {
    pollingCancelButton.click();
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  activeController?.abort();
  activeController = new AbortController();
  activePaymentId = null;

  const formData = new FormData(form);
  const body = Object.fromEntries(formData.entries());
  body.amount = Number(body.amount);
  activeRequestMeta = {
    amount: body.amount,
    phoneNumber: body.phoneNumber,
    accountReference: body.accountReference,
  };

  submitButton.disabled = true;
  showStatus('pending', 'Sending your payment request…');
  openPollingModal({
    title: 'Sending payment request',
    message: 'Connecting to Safaricom M-Pesa…',
    meta: activeRequestMeta,
    allowCheck: false,
  });

  try {
    const response = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: activeController.signal,
    });
    const payment = await readJson(response);
    activePaymentId = payment.paymentId;

    const waitingMessage = 'Prompt sent. Enter your M-Pesa PIN on your phone to approve the payment.';
    showStatus('pending', waitingMessage);
    openPollingModal({
      title: 'Enter M-Pesa PIN',
      message: waitingMessage,
      meta: activeRequestMeta,
      allowCheck: true,
    });

    await watchPayment(payment.paymentId, activeRequestMeta, activeController.signal);
  } catch (error) {
    if (error.name === 'AbortError') {
      return;
    }
    showStatus('error', error.message);
    openResultModal({
      state: 'error',
      eyebrow: 'REQUEST FAILED',
      title: 'Could not send prompt',
      message: error.message,
      meta: activeRequestMeta,
    });
  } finally {
    submitButton.disabled = false;
  }
});
