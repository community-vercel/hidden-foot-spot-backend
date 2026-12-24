'use strict';

const autoScoutService = require('../services/autoScoutService');
const scoutCandidateModel = require('../models/scoutCandidateModel');
const locationModel = require('../models/locationModel');
const ApiError = require('../utils/ApiError');

const startScout = async (req, res) => {
  const { countryId, provinceId, cityId, requestedCount } = req.body;
  if (!countryId && !provinceId && !cityId) {
    throw ApiError.badRequest('Select at least a country');
  }
  const count = parseInt(requestedCount, 10) || 10;
  const job = await autoScoutService.startScouting({
    createdBy: req.user.id,
    countryId: countryId || null,
    provinceId: provinceId || null,
    cityId: cityId || null,
    requestedCount: count,
  });
  res.status(201).json({ success: true, data: job });
};

const getJobStatus = async (req, res) => {
  const job = await autoScoutService.findJobById(req.params.id);
  if (!job) throw ApiError.notFound('Scouting job not found');
  res.json({ success: true, data: job });
};

const listJobs = async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const result = await autoScoutService.listJobs({ page, limit });
  res.json({ success: true, data: result.jobs, meta: { pagination: { total: result.total, page, limit } } });
};

const listCandidates = async (req, res) => {
  const status = req.query.status || null;
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const result = await scoutCandidateModel.listByStatus({ status, page, limit });
  res.json({ success: true, data: result.candidates, meta: { pagination: { total: result.total, page, limit } } });
};

const getCandidate = async (req, res) => {
  const candidate = await scoutCandidateModel.findById(req.params.id);
  if (!candidate) throw ApiError.notFound('Candidate not found');
  res.json({ success: true, data: candidate });
};

const updateCandidate = async (req, res) => {
  const candidate = await scoutCandidateModel.findById(req.params.id);
  if (!candidate) throw ApiError.notFound('Candidate not found');
  const updated = await scoutCandidateModel.update(req.params.id, req.body);
  res.json({ success: true, data: updated });
};

const archiveCandidate = async (req, res) => {
  const { reason } = req.body;
  const candidate = await scoutCandidateModel.findById(req.params.id);
  if (!candidate) throw ApiError.notFound('Candidate not found');
  const updated = await scoutCandidateModel.update(req.params.id, {
    onboardingStatus: 'archived',
    archiveReason: reason || 'Archived by admin',
  });
  res.json({ success: true, data: updated });
};

const restoreCandidate = async (req, res) => {
  const candidate = await scoutCandidateModel.findById(req.params.id);
  if (!candidate) throw ApiError.notFound('Candidate not found');
  const updated = await scoutCandidateModel.update(req.params.id, {
    onboardingStatus: 'new',
    archiveReason: null,
  });
  res.json({ success: true, data: updated });
};

const importCandidates = async (req, res) => {
  const { candidateIds } = req.body;
  if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
    throw ApiError.badRequest('candidateIds array is required');
  }
  const imported = await autoScoutService.importCandidates(candidateIds);
  res.json({ success: true, data: imported });
};

// Location endpoints
const listCountries = async (req, res) => {
  const countries = await locationModel.listCountries();
  res.json({ success: true, data: countries });
};

const listProvinces = async (req, res) => {
  const provinces = await locationModel.listProvincesByCountry(req.params.countryId);
  res.json({ success: true, data: provinces });
};

const listCities = async (req, res) => {
  const cities = await locationModel.listCitiesByProvince(req.params.provinceId);
  res.json({ success: true, data: cities });
};

const listNeighborhoods = async (req, res) => {
  const neighborhoods = await locationModel.listNeighborhoodsByCity(req.params.cityId, {
    status: req.query.status,
  });
  res.json({ success: true, data: neighborhoods });
};

const suggestNeighborhood = async (req, res) => {
  const { cityId, nameOfficial, nameSearchEn } = req.body;
  if (!cityId || !nameOfficial) throw ApiError.badRequest('cityId and nameOfficial are required');
  const neighborhood = await scoutCandidateModel.suggestNeighborhood({ cityId, nameOfficial, nameSearchEn });
  res.status(201).json({ success: true, data: neighborhood });
};

module.exports = {
  startScout,
  getJobStatus,
  listJobs,
  listCandidates,
  getCandidate,
  updateCandidate,
  archiveCandidate,
  restoreCandidate,
  importCandidates,
  listCountries,
  listProvinces,
  listCities,
  listNeighborhoods,
  suggestNeighborhood,
};
