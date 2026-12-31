'use strict';

const broadcastModel = require('../models/broadcastModel');
const contentModel = require('../models/contentModel');
const notificationService = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { campaigns, total } = await broadcastModel.list({
    status: req.query.status || null,
    limit,
    offset,
  });
  return paginated(res, campaigns, buildPagination({ page, limit, total }));
});

const create = asyncHandler(async (req, res) => {
  const campaign = await broadcastModel.create({
    title: req.body.title,
    body: req.body.body,
    imageUrl: req.body.imageUrl || null,
    audience: req.body.audience || 'all',
    createdBy: req.user.id,
  });
  return created(res, campaign, 'Campaign saved as draft');
});

const update = asyncHandler(async (req, res) => {
  const existing = await broadcastModel.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Campaign not found');
  if (existing.status === 'sent') {
    throw ApiError.badRequest('A sent campaign cannot be changed');
  }

  const updated = await broadcastModel.update(existing.id, {
    title: req.body.title,
    body: req.body.body,
    image_url: req.body.imageUrl === undefined ? undefined : req.body.imageUrl || null,
    audience: req.body.audience,
  });
  return success(res, updated, 'Campaign updated');
});

const remove = asyncHandler(async (req, res) => {
  const existing = await broadcastModel.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Campaign not found');
  await broadcastModel.remove(existing.id);
  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'broadcast.deleted',
    entityType: 'broadcast',
    entityId: existing.id,
    metadata: { title: existing.title },
  });
  return success(res, null, 'Campaign deleted');
});

const send = asyncHandler(async (req, res) => {
  const campaign = await broadcastModel.findById(req.params.id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  if (campaign.status === 'sent') {
    throw ApiError.badRequest('This campaign was already broadcast');
  }
  if (!notificationService.isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Push notifications are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.',
    );
  }

  const result = await notificationService.sendToAudience(
    campaign.audience === 'all' ? null : campaign.audience,
    {
      title: campaign.title,
      body: campaign.body,
      imageUrl: campaign.image_url || undefined,
      data: {
        type: 'broadcast',
        campaignId: campaign.id,
        title: campaign.title,
        body: campaign.body,
      },
    },
  );

  const updated = await broadcastModel.markSent(campaign.id, {
    sentCount: result.sent,
    failedCount: result.failed,
    sentBy: req.user.id,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'broadcast.sent',
    entityType: 'broadcast',
    entityId: campaign.id,
    metadata: {
      title: campaign.title,
      audience: campaign.audience,
      devices: result.total,
      sent: result.sent,
      failed: result.failed,
    },
  });

  const message =
    result.total === 0
      ? 'Broadcast marked as sent, but no devices have push notifications registered'
      : `Broadcast sent to ${result.sent} device${result.sent === 1 ? '' : 's'}`;
  return success(res, updated, message);
});

module.exports = { list, create, update, remove, send };
