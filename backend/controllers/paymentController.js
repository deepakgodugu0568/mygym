const { randomUUID } = require('node:crypto');
const Payment = require('../models/Payment');
const Plan = require('../models/Plan');
const Membership = require('../models/Membership');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const createRazorpayClient = require('../config/razorpay');
const activateMembership = require('../services/membershipService');
const { priceToPaise, verifyRazorpaySignature } = require('../utils/razorpayUtils');

function orderResponse(payment, keyId) {
  return {
    keyId,
    orderId: payment.razorpayOrderId,
    amount: payment.amountPaise,
    currency: payment.currency,
    planName: payment.planName
  };
}

function gatewayErrorDetail(error) {
  return error.error?.description
    || error.error?.reason
    || error.description
    || error.message
    || 'Unknown Razorpay error';
}

exports.health = asyncHandler(async (_req, res) => {
  const { keyId, client } = createRazorpayClient();
  try {
    await client.payments.all({ count: 1 });
  } catch (error) {
    const description = gatewayErrorDetail(error);
    console.error('Razorpay credential health check failed:', description);
    throw new AppError('Razorpay credentials are not accepted by the gateway', 502);
  }
  res.json({
    success: true,
    message: 'Razorpay credentials are accepted',
    data: {
      mode: /^rzp_test_/i.test(keyId) ? 'test' : 'live',
      keyConfigured: true
    }
  });
});

exports.createOrder = asyncHandler(async (req, res) => {
  const { keyId, client } = createRazorpayClient();
  const plan = await Plan.findOne({ _id: req.body.plan, status: 'active' });
  if (!plan) throw new AppError('Active membership plan not found', 404);

  const now = new Date();
  await Membership.updateMany(
    { user: req.user._id, status: 'active', endDate: { $lte: now } },
    { $set: { status: 'expired' } }
  );
  if (await Membership.exists({ user: req.user._id, status: 'active', endDate: { $gt: now } })) {
    throw new AppError('An active membership already exists', 409);
  }

  const pendingPayment = await Payment.findOne({ user: req.user._id, status: 'created' });
  if (pendingPayment) {
    const orderAgeMs = Date.now() - pendingPayment.createdAt.getTime();
    if (orderAgeMs > 30 * 60 * 1000) {
      await Payment.deleteOne({ _id: pendingPayment._id, status: 'created' });
    }
  }
  const pendingPaymentAfterCleanup = await Payment.findOne({ user: req.user._id, status: 'created' });
  if (pendingPaymentAfterCleanup) {
    if (String(pendingPaymentAfterCleanup.plan) !== String(plan._id)) {
      await Payment.deleteOne({ _id: pendingPaymentAfterCleanup._id, status: 'created' });
    } else {
      return res.json({
        success: true,
        message: 'Continue your pending checkout',
        data: { order: orderResponse(pendingPaymentAfterCleanup, keyId) }
      });
    }
  }

  let amountPaise;
  try {
    amountPaise = priceToPaise(plan.price);
  } catch (error) {
    throw new AppError(error.message, 400);
  }

  let razorpayOrder;
  try {
    razorpayOrder = await client.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `gym_${randomUUID().replace(/-/g, '')}`,
      notes: { memberId: String(req.user._id), planId: String(plan._id) }
    });
  } catch (error) {
    const detail = gatewayErrorDetail(error);
    console.error('Razorpay order creation failed:', detail);
    const liveMode = /^rzp_live_/i.test(process.env.RAZORPAY_KEY_ID || '');
    throw new AppError(
      liveMode
        ? 'Razorpay live payments could not be started. Confirm that live mode is activated and the live API key pair is configured correctly.'
        : 'Could not create a payment order with Razorpay. Check your API keys and try again.',
      502
    );
  }
  if (razorpayOrder.amount !== amountPaise || razorpayOrder.currency !== 'INR') {
    throw new AppError('Razorpay returned an order that does not match the requested amount', 502);
  }

  let payment;
  try {
    payment = await Payment.create({
      user: req.user._id,
      plan: plan._id,
      planName: plan.name,
      durationDays: plan.duration,
      razorpayOrderId: razorpayOrder.id,
      amountPaise,
      currency: 'INR'
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const pending = await Payment.findOne({ user: req.user._id, status: 'created' });
    if (!pending) throw error;
    if (String(pending.plan) !== String(plan._id)) {
      await Payment.deleteOne({ _id: pending._id, status: 'created' });
      throw new AppError('The pending checkout changed. Please retry this plan selection.', 409);
    }
    return res.json({
      success: true,
      message: 'Continue your pending checkout',
      data: { order: orderResponse(pending, keyId) }
    });
  }

  res.status(201).json({
    success: true,
    message: 'Payment order created',
    data: { order: orderResponse(payment, keyId) }
  });
});

exports.pending = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ user: req.user._id, status: 'created' })
    .select('plan planName amountPaise currency createdAt')
    .lean();
  const pendingPayment = payment ? {
    planId: String(payment.plan),
    planName: payment.planName,
    amountPaise: payment.amountPaise,
    currency: payment.currency,
    createdAt: payment.createdAt
  } : null;
  res.json({ success: true, data: { pendingPayment } });
});

exports.testNetBanking = asyncHandler(async (req, res) => {
  const { keyId } = createRazorpayClient();
  if (!/^rzp_test_/i.test(keyId)) {
    throw new AppError('Test Net Banking is only available with Razorpay test keys', 400);
  }

  const paymentRecord = await Payment.findOne({
    razorpayOrderId: req.body.razorpay_order_id,
    user: req.user._id,
    status: 'created'
  });
  if (!paymentRecord) throw new AppError('Payment order not found', 404);

  if (req.body.outcome === 'failed') {
    await Payment.deleteOne({ _id: paymentRecord._id, status: 'created' });
    return res.json({
      success: true,
      message: 'Test Net Banking payment was not completed',
      data: { outcome: 'failed' }
    });
  }

  if (paymentRecord.status === 'paid') {
    throw new AppError('This payment has already been processed', 409);
  }

  const activeMembership = await Membership.exists({
    user: req.user._id,
    status: 'active',
    endDate: { $gt: new Date() }
  });
  if (activeMembership) throw new AppError('An active membership already exists', 409);

  const plan = await Plan.findById(paymentRecord.plan);
  if (!plan) throw new AppError('The purchased plan is no longer available', 409);

  paymentRecord.razorpayPaymentId = `test_netbanking_${randomUUID().replace(/-/g, '')}`;
  await paymentRecord.save();

  const membership = await activateMembership({
    user: req.user,
    plan,
    durationDays: paymentRecord.durationDays,
    payment: paymentRecord
  });
  paymentRecord.status = 'paid';
  paymentRecord.membership = membership._id;
  await paymentRecord.save();

  res.json({
    success: true,
    message: 'Test Net Banking payment successful',
    data: { outcome: 'success', membership }
  });
});

exports.verifyPayment = asyncHandler(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  const paymentRecord = await Payment.findOne({ razorpayOrderId: orderId, user: req.user._id });
  if (!paymentRecord) throw new AppError('Payment order not found', 404);

  const { client } = createRazorpayClient();
  if (!verifyRazorpaySignature(orderId, paymentId, signature, process.env.RAZORPAY_KEY_SECRET)) {
    throw new AppError('Razorpay payment signature is invalid', 400);
  }
  if (paymentRecord.razorpayPaymentId && paymentRecord.razorpayPaymentId !== paymentId) {
    throw new AppError('A different payment is already associated with this order', 409);
  }

  if (paymentRecord.status === 'paid') {
    const membership = await Membership.findById(paymentRecord.membership).populate('plan');
    if (!membership) throw new AppError('Paid membership record could not be found', 500);
    return res.json({ success: true, message: 'Payment already verified', data: { membership } });
  }

  let gatewayPayment;
  try {
    gatewayPayment = await client.payments.fetch(paymentId);
    if (gatewayPayment.order_id !== orderId
      || gatewayPayment.amount !== paymentRecord.amountPaise
      || gatewayPayment.currency !== paymentRecord.currency) {
      throw new AppError('Razorpay payment details do not match this order', 400);
    }
    if (gatewayPayment.status === 'authorized') {
      await client.payments.capture(paymentId, paymentRecord.amountPaise, paymentRecord.currency);
      gatewayPayment = await client.payments.fetch(paymentId);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Razorpay payment verification failed:', error.message);
    throw new AppError('Razorpay could not confirm this payment. Please try again.', 502);
  }
  if (gatewayPayment.status !== 'captured') {
    throw new AppError('Payment has not been captured. Complete or retry payment in Razorpay Checkout.', 409);
  }

  paymentRecord.razorpayPaymentId = paymentId;
  await paymentRecord.save();

  let membership = await Membership.findOne({ payment: paymentRecord._id }).populate('plan');
  if (!membership) {
    const activeMembership = await Membership.exists({
      user: req.user._id,
      status: 'active',
      endDate: { $gt: new Date() }
    });
    if (activeMembership) throw new AppError('An active membership already exists', 409);

    const plan = await Plan.findById(paymentRecord.plan);
    if (!plan) throw new AppError('The purchased plan is no longer available', 409);
    try {
      membership = await activateMembership({
        user: req.user,
        plan,
        durationDays: paymentRecord.durationDays,
        payment: paymentRecord
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      membership = await Membership.findOne({ payment: paymentRecord._id }).populate('plan');
      if (!membership) throw error;
    }
  }

  paymentRecord.status = 'paid';
  paymentRecord.membership = membership._id;
  await paymentRecord.save();
  res.json({ success: true, message: 'Payment verified and membership activated', data: { membership } });
});
