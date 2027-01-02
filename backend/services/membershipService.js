const Membership = require('../models/Membership');
const AppError = require('../utils/appError');
const { generateReceipt } = require('../utils/receiptGenerator');

async function activateMembership({ user, plan, startDate = new Date(), durationDays = plan.duration, payment, allowPlanSwitch = false }) {
  const now = new Date();
  await Membership.updateMany(
    { user: user._id, status: 'active', endDate: { $lte: now } },
    { $set: { status: 'expired' } }
  );
  if (allowPlanSwitch) {
    await Membership.updateMany(
      { user: user._id, status: 'active', endDate: { $gt: now } },
      { $set: { status: 'expired' } }
    );
  }
  if (await Membership.exists({ user: user._id, status: 'active', endDate: { $gt: now } })) {
    throw new AppError('An active membership already exists', 409);
  }

  const membershipStart = new Date(startDate);
  if (membershipStart < new Date(now.toDateString())) {
    throw new AppError('Membership start date cannot be in the past', 400);
  }
  const membershipEnd = new Date(membershipStart);
  membershipEnd.setDate(membershipEnd.getDate() + durationDays);

  const membership = await Membership.create({
    user: user._id,
    plan: plan._id,
    startDate: membershipStart,
    endDate: membershipEnd,
    status: 'active',
    ...(payment ? { payment: payment._id } : {})
  });

  try {
    const receiptPayment = payment ? {
      gateway: 'Razorpay',
      orderId: payment.razorpayOrderId,
      paymentId: payment.razorpayPaymentId,
      amountPaise: payment.amountPaise,
      currency: payment.currency
    } : undefined;
    const receipt = await generateReceipt(membership, user, plan, receiptPayment);
    membership.receiptPath = receipt.receiptPath;
    membership.receiptData = receipt.receiptData;
    await membership.save();
  } catch (error) {
    await Membership.deleteOne({ _id: membership._id });
    throw error;
  }

  await membership.populate('plan');
  return membership;
}

module.exports = activateMembership;
