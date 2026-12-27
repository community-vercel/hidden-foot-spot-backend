'use strict';

const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { created } = require('../utils/response');
const { publicUrlFor } = require('../middlewares/upload');
const ApiError = require('../utils/ApiError');

const buildUploadedFiles = (req) => {
  if (!req.files || req.files.length === 0) {
    throw ApiError.badRequest('Upload at least one image using the "images" field');
  }

  return req.files.map((file) => {
    const relativeUrl = publicUrlFor(file);
    return {
      url: relativeUrl,
      absolute_url: `${env.publicBaseUrl}${relativeUrl}`,
      filename: file.filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  });
};

const uploadImages = asyncHandler(async (req, res) => {
  const files = buildUploadedFiles(req);
  return created(res, { files }, 'Images uploaded successfully');
});

module.exports = { uploadImages, buildUploadedFiles };
